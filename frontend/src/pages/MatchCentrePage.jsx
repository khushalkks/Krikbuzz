import { Activity } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Button } from '../components/common/Button';
import { EmptyState } from '../components/common/EmptyState';
import { ErrorState } from '../components/common/ErrorState';
import { HeroSkeleton } from '../components/common/LoadingState';
import { AnalyticsTab } from '../components/match-centre/AnalyticsTab';
import { CommentaryTab } from '../components/match-centre/CommentaryTab';
import { OverviewTab } from '../components/match-centre/OverviewTab';
import { ScoreboardHeader } from '../components/match-centre/ScoreboardHeader';
import { ScorecardTab } from '../components/match-centre/ScorecardTab';
import { ROUTES } from '../constants/routes';
import { useAsyncData } from '../hooks/useAsyncData';
import { useLiveSocket } from '../hooks/useLiveSocket';
import { isBackendConfigured } from '../services/apiClient';
import {
  fetchMatchAiAnalysis,
  fetchMatchAiCommentary,
  fetchMatchAiInsights,
  fetchMatchAiSummary,
} from '../services/communityService';
import {
  applyLiveEventToMatchCentre,
  fetchFeaturedMatch,
  fetchMatchCentreData,
} from '../services/matchService';
import { triggerWicketNotification } from '../utils/notifications';

const MATCH_TABS = ['Overview', 'Scorecard', 'Commentary', 'Analytics'];
const OBJECT_ID_RE = /^[a-fA-F0-9]{24}$/;

export function MatchCentrePage() {
  const { matchId: routeMatchId } = useParams();
  const navigate = useNavigate();
  const backendEnabled = isBackendConfigured();
  const matchId = routeMatchId || (backendEnabled ? '' : 'ind-aus-t20-live');
  const needsLiveResolution =
    backendEnabled && (!matchId || matchId === 'ind-aus-t20-live');

  const [activeTab, setActiveTab] = useState('Overview');
  const [liveState, setLiveState] = useState({ matchId: null, data: null });
  const [aiByMatch, setAiByMatch] = useState({});

  const { data: fetchedData, isLoading, error, refetch } = useAsyncData(
    async ({ signal }) => {
      if (needsLiveResolution) {
        const featured = await fetchFeaturedMatch({ signal });
        if (!featured?.id) {
          return null;
        }
        navigate(`/match/${featured.id}`, { replace: true });
        return undefined;
      }
      return fetchMatchCentreData(matchId, { signal });
    },
    [matchId, needsLiveResolution]
  );

  const fetchedDataRef = useRef(fetchedData);
  useEffect(() => {
    fetchedDataRef.current = fetchedData;
  }, [fetchedData]);

  useEffect(() => {
    const isResolvableId =
      OBJECT_ID_RE.test(String(matchId)) || String(matchId) === 'demo';
    if (!isBackendConfigured() || !isResolvableId) {
      return undefined;
    }

    const controller = new AbortController();
    let active = true;

    Promise.allSettled([
      fetchMatchAiCommentary(matchId, { limit: 20, signal: controller.signal }),
      fetchMatchAiSummary(matchId, { signal: controller.signal }),
      fetchMatchAiAnalysis(matchId, { signal: controller.signal }),
      fetchMatchAiInsights(matchId, { signal: controller.signal }),
    ]).then(([commRes, sumRes, anaRes, insRes]) => {
      if (!active) return;
      setAiByMatch((prev) => ({
        ...prev,
        [matchId]: {
          commentary:
            commRes.status === 'fulfilled' ? commRes.value?.commentary || [] : [],
          summary:
            sumRes.status === 'fulfilled' ? sumRes.value?.summary || null : null,
          analysis:
            anaRes.status === 'fulfilled' ? anaRes.value?.analysis || null : null,
          insightsData:
            insRes.status === 'fulfilled' ? insRes.value || null : null,
          statusNote: null,
        },
      }));
    });

    return () => {
      active = false;
      controller.abort();
    };
  }, [matchId]);

  const handleLiveEvent = useCallback(
    (event) => {
      if (!event?.type) return;

      if (
        event.type === 'AI_COMMENTARY_CREATED' ||
        event.type === 'AI_COMMENTARY_UPDATED'
      ) {
        const p = event.payload || {};
        const targetId = String(event.matchId || matchId);
        const incomingSeq = Number(p.ballSequenceNumber || 0);

        setAiByMatch((prev) => {
          const cur = prev[targetId] || { commentary: [] };
          const list = Array.isArray(cur.commentary) ? [...cur.commentary] : [];
          const highestExistingSeq = list.reduce(
            (mx, c) => Math.max(mx, Number(c.ballSequenceNumber || 0)),
            0
          );

          const existingIdx = list.findIndex(
            (c) =>
              String(c.id || c._id) === String(p.commentaryId) ||
              (Number(c.ballSequenceNumber) === incomingSeq &&
                (c.commentaryStyle || c.style) === (p.style || 'PROFESSIONAL'))
          );

          // Prevent older AI commentary from overwriting newer sequence streams on CREATED
          if (
            event.type === 'AI_COMMENTARY_CREATED' &&
            existingIdx === -1 &&
            incomingSeq > 0 &&
            incomingSeq < highestExistingSeq
          ) {
            return prev;
          }

          const entry = {
            id: p.commentaryId,
            ballSequenceNumber: incomingSeq,
            commentary: p.commentary,
            commentaryStyle: p.style || 'PROFESSIONAL',
            provider: p.provider || 'google-gemini',
            model: p.model || '',
            isFallback: Boolean(p.isFallback),
            generatedAt: p.generatedAt || event.timestamp,
          };

          if (existingIdx >= 0) {
            list[existingIdx] = entry;
          } else {
            list.unshift(entry);
          }

          list.sort(
            (a, b) =>
              Number(b.ballSequenceNumber || 0) -
              Number(a.ballSequenceNumber || 0)
          );

          return {
            ...prev,
            [targetId]: {
              ...cur,
              commentary: list.slice(0, 24),
              statusNote: null,
            },
          };
        });
        return;
      }

      if (event.type === 'AI_COMMENTARY_FAILED') {
        const targetId = String(event.matchId || matchId);
        setAiByMatch((prev) => ({
          ...prev,
          [targetId]: {
            ...(prev[targetId] || {}),
            statusNote:
              event.payload?.commentary ||
              'Live AI commentary provider unavailable; deterministic fallback active.',
          },
        }));
        return;
      }

      if (
        (event.type === 'BALL_RECORDED' || event.type === 'ball') &&
        event.payload?.ball?.isWicket
      ) {
        const b = event.payload.ball;
        const sum = event.payload.summary;
        triggerWicketNotification({
          matchTitle: fetchedDataRef.current?.match?.shortTitle || 'Live Match',
          strikerName: b.striker?.shortName || b.striker?.fullName || 'Batter',
          bowlerName: b.bowler?.shortName || b.bowler?.fullName || 'Bowler',
          wicketType: b.wicketType,
          scoreText: sum ? `${sum.totalRuns}/${sum.wickets} (${sum.overs})` : '',
        });
      }

      setLiveState((prev) => {
        const base =
          prev.matchId === matchId && prev.data
            ? prev.data
            : fetchedDataRef.current;
        const next = applyLiveEventToMatchCentre(base, event);
        return next ? { matchId, data: next } : prev;
      });
    },
    [matchId]
  );

  const { status: socketStatus } = useLiveSocket({
    matchId,
    autoConnect: true,
    onEvent: handleLiveEvent,
  });

  const data =
    liveState.matchId === matchId && liveState.data
      ? liveState.data
      : fetchedData;
  const aiMatchData = aiByMatch[matchId] || {};

  if (isLoading) {
    return <HeroSkeleton />;
  }

  if (error) {
    return (
      <ErrorState
        title="Match Centre feed unavailable"
        message={error.message}
        onRetry={refetch}
      />
    );
  }

  if (!data) {
    return (
      <EmptyState
        icon={Activity}
        title="Match fixture not found"
        description={`No live match telemetry found for "${matchId}".`}
        action={
          <Button to={ROUTES.LIVE} variant="primary" size="md">
            Browse Live Matches
          </Button>
        }
      />
    );
  }

  const { match, details } = data;

  return (
    <div className="space-y-6">
      <ScoreboardHeader match={match} socketStatus={socketStatus} />

      <div
        role="tablist"
        aria-label="Match Centre sections"
        className="flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm"
      >
        {MATCH_TABS.map((tab) => {
          const active = activeTab === tab;
          return (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab)}
              className={`rounded-xl px-4 py-2 text-sm font-semibold transition-all ${
                active
                  ? 'bg-[#0284C7] text-white shadow-sm'
                  : 'text-[#475569] hover:bg-slate-100 hover:text-[#0F172A]'
              }`}
            >
              {tab}
            </button>
          );
        })}
      </div>

      {activeTab === 'Overview' && (
        <OverviewTab match={match} details={details} />
      )}
      {activeTab === 'Scorecard' && <ScorecardTab details={details} />}
      {activeTab === 'Commentary' && (
        <CommentaryTab
          commentary={details.commentary}
          aiCommentary={aiMatchData.commentary || []}
          aiStatusNote={aiMatchData.statusNote || null}
        />
      )}
      {activeTab === 'Analytics' && (
        <AnalyticsTab
          match={match}
          overAnalytics={details.overAnalytics}
          summary={aiMatchData.summary || null}
          analysis={aiMatchData.analysis || null}
          insightsData={aiMatchData.insightsData || null}
        />
      )}
    </div>
  );
}

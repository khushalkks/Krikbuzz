import { apiRequest, isBackendConfigured } from './apiClient';
import {
  MOCK_FEATURED_MATCH,
  MOCK_LIVE_MATCHES,
  MOCK_MATCH_DETAILS_BY_ID,
  MOCK_PREDICTION_HIGHLIGHT,
  MOCK_UPCOMING_MATCHES,
} from './mockData';
import { delayWithSignal } from './serviceUtils';

const SHORTNAME_TO_FLAG = {
  IND: 'IN',
  AUS: 'AU',
  ENG: 'GB',
  SA: 'ZA',
  PAK: 'PK',
  NZ: 'NZ',
  WI: 'WI',
  SL: 'LK',
  AFG: 'AF',
  BAN: 'BD',
  MUM: 'MI',
  CHE: 'CSK',
};

function mapTeamSummary(teamDoc = {}, innings = null, isBatting = false) {
  const shortName = teamDoc.shortName || 'TBC';
  return {
    id: teamDoc._id ? String(teamDoc._id) : teamDoc.id,
    code: shortName,
    name: teamDoc.name || shortName,
    flagCode: SHORTNAME_TO_FLAG[shortName] || shortName.slice(0, 2),
    color: teamDoc.primaryColor || '#0284C7',
    score: innings ? `${innings.totalRuns}/${innings.wickets}` : '0/0',
    overs: innings ? innings.overs : '0.0',
    isBatting,
  };
}

function findTeamInnings(inningsList = [], teamId) {
  const matches = inningsList.filter(
    (inn) =>
      String(inn.battingTeam?._id || inn.battingTeam) === String(teamId)
  );
  return matches[matches.length - 1] || null;
}

function formatCountdown(startTimeIso) {
  if (!startTimeIso) return 'Scheduled';
  const diffMs = new Date(startTimeIso).getTime() - Date.now();
  if (diffMs <= 0) return 'Starting soon';
  const totalMinutes = Math.floor(diffMs / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const mins = totalMinutes % 60;
  if (days > 0) return `${days}d ${String(hours).padStart(2, '0')}h`;
  return `${hours}h ${String(mins).padStart(2, '0')}m`;
}

function adaptBackendMatchToCard(matchDoc, inningsOverride = null) {
  const inningsList = inningsOverride || matchDoc.inningsSummary || [];
  const activeInnings =
    inningsList.find((inn) => inn.inningsStatus === 'IN_PROGRESS') ||
    inningsList[inningsList.length - 1] ||
    null;

  const teamAId = matchDoc.teamA?._id || matchDoc.teamA;
  const teamBId = matchDoc.teamB?._id || matchDoc.teamB;

  const teamAInnings = findTeamInnings(inningsList, teamAId);
  const teamBInnings = findTeamInnings(inningsList, teamBId);

  const activeBattingId = activeInnings
    ? String(activeInnings.battingTeam?._id || activeInnings.battingTeam)
    : null;

  const tossLabel = matchDoc.tossWinner?.name
    ? `${matchDoc.tossWinner.name} won the toss and elected to ${matchDoc.tossDecision === 'BOWL' ? 'bowl' : 'bat'}`
    : 'Toss details pending';

  const statusNote =
    matchDoc.resultDescription ||
    (activeInnings
      ? `${activeInnings.battingTeam?.shortName || 'Batting'}: ${activeInnings.totalRuns}/${activeInnings.wickets} (${activeInnings.overs} ov)`
      : matchDoc.status === 'UPCOMING'
        ? `Starts ${new Date(matchDoc.startTime).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}`
        : matchDoc.status);

  return {
    id: String(matchDoc._id),
    series: matchDoc.title,
    shortTitle: matchDoc.shortTitle,
    format: matchDoc.format,
    status: matchDoc.status,
    isDemo: Boolean(matchDoc.isDemo),
    venue: [matchDoc.venue, matchDoc.city].filter(Boolean).join(', '),
    toss: tossLabel,
    equation: statusNote,
    statusNote,
    currentOver: activeInnings ? activeInnings.overs : '0.0',
    runRate: activeInnings ? activeInnings.runRate : '0.00',
    requiredRunRate: null,
    target:
      inningsList.length >= 2 && inningsList[0]
        ? inningsList[0].totalRuns + 1
        : null,
    homeTeam: mapTeamSummary(
      matchDoc.teamA,
      teamAInnings,
      activeBattingId === String(teamAId)
    ),
    awayTeam: mapTeamSummary(
      matchDoc.teamB,
      teamBInnings,
      activeBattingId === String(teamBId)
    ),
    recentBalls: [],
  };
}

function adaptUpcomingMatch(matchDoc) {
  return {
    id: String(matchDoc._id),
    series: matchDoc.title,
    format: matchDoc.format,
    isDemo: Boolean(matchDoc.isDemo),
    startTimeLabel: new Date(matchDoc.startTime).toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }),
    countdown: formatCountdown(matchDoc.startTime),
    venue: [matchDoc.venue, matchDoc.city].filter(Boolean).join(', '),
    homeTeam: mapTeamSummary(matchDoc.teamA),
    awayTeam: mapTeamSummary(matchDoc.teamB),
  };
}

export async function fetchFeaturedMatch({ signal } = {}) {
  if (isBackendConfigured()) {
    const liveData = await apiRequest('/matches/live', { signal });
    const firstLive = liveData?.matches?.[0];
    if (firstLive) {
      return adaptBackendMatchToCard(firstLive);
    }
    const listData = await apiRequest('/matches?limit=1', { signal });
    const firstMatch = listData?.matches?.[0];
    return firstMatch ? adaptBackendMatchToCard(firstMatch) : null;
  }
  await delayWithSignal(160, signal);
  return structuredClone(MOCK_FEATURED_MATCH);
}

export async function fetchLiveMatches({ signal } = {}) {
  if (isBackendConfigured()) {
    const data = await apiRequest('/matches/live', { signal });
    return (data?.matches || []).map((m) => adaptBackendMatchToCard(m));
  }
  await delayWithSignal(180, signal);
  return structuredClone(MOCK_LIVE_MATCHES);
}

export async function fetchUpcomingMatches({ signal } = {}) {
  if (isBackendConfigured()) {
    const data = await apiRequest('/matches/upcoming', { signal });
    return (data?.matches || []).map(adaptUpcomingMatch);
  }
  await delayWithSignal(200, signal);
  return structuredClone(MOCK_UPCOMING_MATCHES);
}

export async function fetchPredictionHighlight({ signal } = {}) {
  if (isBackendConfigured()) {
    const liveData = await apiRequest('/matches/live', { signal });
    const liveMatches = liveData?.matches || [];
    if (liveMatches.length === 0) return null;

    const roundChecks = await Promise.all(
      liveMatches.slice(0, 6).map(async (matchDoc) => {
        const mId = String(matchDoc._id || matchDoc.id);
        const activeRes = await apiRequest(
          `/predictions/matches/${encodeURIComponent(mId)}/active`,
          { signal }
        ).catch(() => null);
        const rounds = activeRes?.rounds || [];
        const openRound = rounds.find((r) => r.status === 'OPEN') || null;
        return { matchDoc, mId, openRound, fallbackRound: rounds[0] || null };
      })
    );

    const best =
      roundChecks.find((c) => Boolean(c.openRound)) ||
      roundChecks.find((c) => Boolean(c.fallbackRound));
    const chosenRound = best?.openRound || best?.fallbackRound;
    if (!best || !chosenRound) return null;

    return {
      id: String(chosenRound._id || chosenRound.id),
      matchId: best.mId,
      matchLabel: `${best.matchDoc.shortTitle || best.matchDoc.title} • Over ${chosenRound.overNumber}`,
      question: chosenRound.question,
      rewardPool: '10 pts / Over',
      activePlayers: chosenRound.totalParticipants || 0,
      topAccuracy: `${chosenRound.status || 'OPEN'}`,
      options: (chosenRound.options || []).map((opt) => ({
        id: opt.value || opt.id,
        label: opt.label,
      })),
    };
  }
  await delayWithSignal(120, signal);
  return structuredClone(MOCK_PREDICTION_HIGHLIGHT);
}

function formatBallChipOutcome(ball) {
  if (ball.isWicket) return 'W';
  if (ball.extraType === 'WIDE') {
    return ball.extras > 1 ? `Wd+${ball.extras - 1}` : 'Wd';
  }
  if (ball.extraType === 'NO_BALL') {
    return ball.batterRuns > 0 ? `Nb+${ball.batterRuns}` : 'Nb';
  }
  if (ball.extraType === 'BYE') return `B${ball.extras}`;
  if (ball.extraType === 'LEG_BYE') return `Lb${ball.extras}`;
  if (ball.extraType === 'PENALTY') return `P${ball.extras}`;
  return String(ball.batterRuns ?? 0);
}

function buildOverAnalyticsSeries(matchDoc, inningsDocs = [], scorecardsById = {}) {
  const teamAId = String(matchDoc.teamA?._id || matchDoc.teamA || '');
  const overRows = new Map();

  for (const inn of inningsDocs) {
    const sc = scorecardsById[String(inn._id)];
    if (!sc?.overProgression?.length) continue;
    const isHomeBatting =
      String(inn.battingTeam?._id || inn.battingTeam || '') === teamAId;

    for (const ov of sc.overProgression) {
      if (!overRows.has(ov.overNumber)) {
        overRows.set(ov.overNumber, {
          over: ov.overLabel || `Ov ${ov.overNumber}`,
          home: null,
          away: null,
          homeTotal: null,
          awayTotal: null,
        });
      }
      const row = overRows.get(ov.overNumber);
      if (isHomeBatting) {
        row.home = ov.runs;
        row.homeTotal = ov.cumulativeRuns;
      } else {
        row.away = ov.runs;
        row.awayTotal = ov.cumulativeRuns;
      }
    }
  }

  return Array.from(overRows.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([, row]) => row);
}

export async function fetchMatchCentreData(matchId, { signal } = {}) {
  if (isBackendConfigured()) {
    try {
      let targetMatchId = matchId;
      if (!targetMatchId || targetMatchId === 'ind-aus-t20-live') {
        const featured = await fetchFeaturedMatch({ signal });
        if (!featured?.id) {
          return null;
        }
        targetMatchId = featured.id;
      }

      const data = await apiRequest(
        `/matches/${encodeURIComponent(targetMatchId)}/scorecard`,
        { signal }
      );
      if (!data?.match) return null;

      const inningsList = data.innings || [];
      const activeInnings =
        inningsList.find((inn) => inn.inningsStatus === 'IN_PROGRESS') ||
        inningsList[inningsList.length - 1] ||
        null;

      const scorecardEntries = await Promise.all(
        inningsList.map(async (inn) => {
          try {
            const res = await apiRequest(
              `/matches/${encodeURIComponent(targetMatchId)}/innings/${encodeURIComponent(inn._id)}/scorecard`,
              { signal }
            );
            return [String(inn._id), res?.scorecard || null];
          } catch {
            return [String(inn._id), null];
          }
        })
      );
      const scorecardsById = Object.fromEntries(scorecardEntries);

      let activeBalls = [];
      if (activeInnings) {
        try {
          const ballsRes = await apiRequest(
            `/matches/${encodeURIComponent(targetMatchId)}/innings/${encodeURIComponent(activeInnings._id)}/balls?limit=24&order=desc`,
            { signal }
          );
          activeBalls = ballsRes?.balls || [];
        } catch {
          activeBalls = [];
        }
      }

      const activeScorecard = activeInnings
        ? scorecardsById[String(activeInnings._id)] || null
        : null;

      const adaptedMatch = adaptBackendMatchToCard(data.match, inningsList);
      if (activeScorecard) {
        const creaseStriker = activeScorecard.currentCrease?.striker;
        const creaseNonStriker = activeScorecard.currentCrease?.nonStriker;
        const creaseBowler = activeScorecard.currentCrease?.bowler;

        adaptedMatch.striker = creaseStriker
          ? {
              name: creaseStriker.shortName || creaseStriker.name || 'Striker',
              runs: creaseStriker.runs ?? 0,
              balls: creaseStriker.balls ?? 0,
              fours: creaseStriker.fours ?? 0,
              sixes: creaseStriker.sixes ?? 0,
            }
          : null;
        adaptedMatch.nonStriker = creaseNonStriker
          ? {
              name:
                creaseNonStriker.shortName ||
                creaseNonStriker.name ||
                'Non-striker',
              runs: creaseNonStriker.runs ?? 0,
              balls: creaseNonStriker.balls ?? 0,
              fours: creaseNonStriker.fours ?? 0,
              sixes: creaseNonStriker.sixes ?? 0,
            }
          : null;
        adaptedMatch.bowler = creaseBowler
          ? {
              name: creaseBowler.shortName || creaseBowler.name || 'Bowler',
              overs: creaseBowler.overs || '0.0',
              maidens: creaseBowler.maidens ?? 0,
              runs: creaseBowler.runs ?? 0,
              wickets: creaseBowler.wickets ?? 0,
              economy: creaseBowler.economy ?? '0.00',
            }
          : null;
        adaptedMatch.partnership = activeScorecard.partnership || null;
        adaptedMatch.recentBalls = activeBalls
          .slice(0, 6)
          .reverse()
          .map(formatBallChipOutcome);
      }

      const inningsSummary = inningsList.map((inn) => ({
        id: String(inn._id),
        inningsNumber: inn.inningsNumber,
        battingTeamName: inn.battingTeam?.name || 'Batting Team',
        battingTeamShort: inn.battingTeam?.shortName || '',
        bowlingTeamName: inn.bowlingTeam?.name || 'Bowling Team',
        totalRuns: inn.totalRuns,
        wickets: inn.wickets,
        overs: inn.overs,
        runRate: inn.runRate,
        extras: inn.extras,
        inningsStatus: inn.inningsStatus,
      }));

      const strikerId = activeScorecard?.currentCrease?.striker?.playerId;
      const bowlerId = activeScorecard?.currentCrease?.bowler?.playerId;

      const battingCard = (activeScorecard?.batterStats || []).map((row) => ({
        playerId: row.playerId,
        name: row.name,
        status: row.dismissalText || (row.isOut ? 'out' : 'not out'),
        runs: row.runs,
        balls: row.balls,
        fours: row.fours,
        sixes: row.sixes,
        sr: row.strikeRate,
        isStriker: Boolean(strikerId && row.playerId === strikerId),
      }));

      const bowlingCard = (activeScorecard?.bowlingStats || []).map((row) => ({
        playerId: row.playerId,
        name: row.name,
        overs: row.overs,
        maidens: row.maidens,
        runs: row.runs,
        wickets: row.wickets,
        econ: row.economy,
        isCurrent: Boolean(bowlerId && row.playerId === bowlerId),
      }));

      const commentary = activeBalls.map((ball) => ({
        id: String(ball._id || ball.sequenceNumber),
        over: `${ball.overNumber}.${ball.deliveryNumber}`,
        outcome: formatBallChipOutcome(ball),
        bowler: ball.bowler?.shortName || ball.bowler?.fullName || 'Bowler',
        batter: ball.striker?.shortName || ball.striker?.fullName || 'Batter',
        text: ball.commentary || '',
      }));

      const overAnalytics = buildOverAnalyticsSeries(
        data.match,
        inningsList,
        scorecardsById
      );

      const battingTeamLabel =
        activeInnings?.battingTeam?.name || adaptedMatch.homeTeam.name;
      const bowlingTeamLabel =
        activeInnings?.bowlingTeam?.name || adaptedMatch.awayTeam.name;

      return {
        match: adaptedMatch,
        details: {
          battingTeamName: battingTeamLabel,
          bowlingTeamName: bowlingTeamLabel,
          inningsSummary,
          extrasBreakdown: activeScorecard?.extrasBreakdown || null,
          fallOfWickets: activeScorecard?.fallOfWickets || [],
          momentumSummary:
            activeScorecard && activeBalls.length > 0
              ? `${battingTeamLabel} ${activeScorecard.totalRuns}/${activeScorecard.wickets} in ${activeScorecard.overs} overs (CRR ${activeScorecard.runRate}).`
              : inningsSummary.length > 0
                ? `Persisted innings summaries synced (${inningsSummary.length} innings recorded).`
                : 'Match has not started yet.',
          pitchReport: `Venue: ${adaptedMatch.venue}`,
          weather: `${adaptedMatch.format} • ${adaptedMatch.status}`,
          umpires: 'Match officials pending',
          battingCard,
          bowlingCard,
          commentary,
          overAnalytics,
        },
      };
    } catch (err) {
      if (err?.status === 404) {
        return null;
      }
      throw err;
    }
  }

  await delayWithSignal(180, signal);

  const targetMockId = matchId || MOCK_FEATURED_MATCH.id;
  const match =
    MOCK_FEATURED_MATCH.id === targetMockId
      ? MOCK_FEATURED_MATCH
      : MOCK_LIVE_MATCHES.find((m) => m.id === targetMockId) || null;

  if (!match) {
    return null;
  }

  const details =
    MOCK_MATCH_DETAILS_BY_ID[match.id] ||
    MOCK_MATCH_DETAILS_BY_ID[MOCK_FEATURED_MATCH.id];

  return {
    match: structuredClone(match),
    details: structuredClone(details),
  };
}

function buildCreaseAndScorecardFields({
  matchDoc,
  inningsList,
  activeInnings,
  activeScorecard,
  activeBalls = [],
  scorecardsById = {},
}) {
  const adaptedMatch = adaptBackendMatchToCard(matchDoc, inningsList);
  if (activeScorecard) {
    const creaseStriker = activeScorecard.currentCrease?.striker;
    const creaseNonStriker = activeScorecard.currentCrease?.nonStriker;
    const creaseBowler = activeScorecard.currentCrease?.bowler;

    adaptedMatch.striker = creaseStriker
      ? {
          name: creaseStriker.shortName || creaseStriker.name || 'Striker',
          runs: creaseStriker.runs ?? 0,
          balls: creaseStriker.balls ?? 0,
          fours: creaseStriker.fours ?? 0,
          sixes: creaseStriker.sixes ?? 0,
        }
      : null;
    adaptedMatch.nonStriker = creaseNonStriker
      ? {
          name:
            creaseNonStriker.shortName ||
            creaseNonStriker.name ||
            'Non-striker',
          runs: creaseNonStriker.runs ?? 0,
          balls: creaseNonStriker.balls ?? 0,
          fours: creaseNonStriker.fours ?? 0,
          sixes: creaseNonStriker.sixes ?? 0,
        }
      : null;
    adaptedMatch.bowler = creaseBowler
      ? {
          name: creaseBowler.shortName || creaseBowler.name || 'Bowler',
          overs: creaseBowler.overs || '0.0',
          maidens: creaseBowler.maidens ?? 0,
          runs: creaseBowler.runs ?? 0,
          wickets: creaseBowler.wickets ?? 0,
          economy: creaseBowler.economy ?? '0.00',
        }
      : null;
    adaptedMatch.partnership = activeScorecard.partnership || null;
    adaptedMatch.recentBalls = activeBalls
      .slice(0, 6)
      .reverse()
      .map(formatBallChipOutcome);
  }

  const inningsSummary = inningsList.map((inn) => ({
    id: String(inn._id),
    inningsNumber: inn.inningsNumber,
    battingTeamId: inn.battingTeam?._id
      ? String(inn.battingTeam._id)
      : String(inn.battingTeam || ''),
    battingTeamName: inn.battingTeam?.name || 'Batting Team',
    battingTeamShort: inn.battingTeam?.shortName || '',
    bowlingTeamName: inn.bowlingTeam?.name || 'Bowling Team',
    totalRuns: inn.totalRuns,
    wickets: inn.wickets,
    overs: inn.overs,
    runRate: inn.runRate,
    extras: inn.extras,
    inningsStatus: inn.inningsStatus,
  }));

  const strikerId = activeScorecard?.currentCrease?.striker?.playerId;
  const bowlerId = activeScorecard?.currentCrease?.bowler?.playerId;

  const battingCard = (activeScorecard?.batterStats || []).map((row) => ({
    playerId: row.playerId,
    name: row.name,
    status: row.dismissalText || (row.isOut ? 'out' : 'not out'),
    runs: row.runs,
    balls: row.balls,
    fours: row.fours,
    sixes: row.sixes,
    sr: row.strikeRate,
    isStriker: Boolean(strikerId && row.playerId === strikerId),
  }));

  const bowlingCard = (activeScorecard?.bowlingStats || []).map((row) => ({
    playerId: row.playerId,
    name: row.name,
    overs: row.overs,
    maidens: row.maidens,
    runs: row.runs,
    wickets: row.wickets,
    econ: row.economy,
    isCurrent: Boolean(bowlerId && row.playerId === bowlerId),
  }));

  const commentary = activeBalls.map((ball) => ({
    id: String(ball._id || ball.sequenceNumber),
    over: `${ball.overNumber}.${ball.deliveryNumber}`,
    outcome: formatBallChipOutcome(ball),
    bowler: ball.bowler?.shortName || ball.bowler?.fullName || 'Bowler',
    batter: ball.striker?.shortName || ball.striker?.fullName || 'Batter',
    text: ball.commentary || '',
  }));

  const overAnalytics = buildOverAnalyticsSeries(
    matchDoc,
    inningsList,
    scorecardsById
  );

  const battingTeamLabel =
    activeInnings?.battingTeam?.name || adaptedMatch.homeTeam.name;
  const bowlingTeamLabel =
    activeInnings?.bowlingTeam?.name || adaptedMatch.awayTeam.name;

  return {
    match: adaptedMatch,
    details: {
      battingTeamName: battingTeamLabel,
      bowlingTeamName: bowlingTeamLabel,
      inningsSummary,
      extrasBreakdown: activeScorecard?.extrasBreakdown || null,
      fallOfWickets: activeScorecard?.fallOfWickets || [],
      momentumSummary:
        activeScorecard && activeBalls.length > 0
          ? `${battingTeamLabel} ${activeScorecard.totalRuns}/${activeScorecard.wickets} in ${activeScorecard.overs} overs (CRR ${activeScorecard.runRate}).`
          : inningsSummary.length > 0
            ? `Persisted innings summaries synced (${inningsSummary.length} innings recorded).`
            : 'Match has not started yet.',
      pitchReport: `Venue: ${adaptedMatch.venue}`,
      weather: `${adaptedMatch.format} • ${adaptedMatch.status}`,
      umpires: 'Match officials pending',
      battingCard,
      bowlingCard,
      commentary,
      overAnalytics,
    },
  };
}

function applyScorecardPayloadToCentre(prevData, { summary, scorecard, ball, undoneBallId }) {
  if (!prevData?.match || !prevData?.details) return prevData;

  const prevMatch = prevData.match;
  const prevDetails = prevData.details;
  const nextSummaryList = (prevDetails.inningsSummary || []).map((inn) =>
    String(inn.id) === String(summary?._id)
      ? {
          ...inn,
          totalRuns: summary.totalRuns,
          wickets: summary.wickets,
          overs: summary.overs,
          runRate: summary.runRate,
          extras: summary.extras,
          inningsStatus: summary.inningsStatus,
        }
      : inn
  );

  const battingId = String(
    summary?.battingTeam?._id || summary?.battingTeam || ''
  );

  const updateTeamScore = (team) => {
    if (!summary) return team;
    const isBatting =
      (battingId && team.id === battingId) ||
      (team.name &&
        summary.battingTeam?.name &&
        team.name === summary.battingTeam.name);
    if (!isBatting) {
      return { ...team, isBatting: false };
    }
    return {
      ...team,
      isBatting: true,
      score: `${summary.totalRuns}/${summary.wickets}`,
      overs: summary.overs,
    };
  };

  const nextMatch = {
    ...prevMatch,
    currentOver: scorecard?.overs ?? summary?.overs ?? prevMatch.currentOver,
    runRate: scorecard?.runRate ?? summary?.runRate ?? prevMatch.runRate,
    homeTeam: updateTeamScore(prevMatch.homeTeam),
    awayTeam: updateTeamScore(prevMatch.awayTeam),
    equation: summary
      ? `${prevDetails.battingTeamName || 'Batting'}: ${summary.totalRuns}/${summary.wickets} (${summary.overs} ov)`
      : prevMatch.equation,
  };

  if (scorecard) {
    const cs = scorecard.currentCrease?.striker;
    const cns = scorecard.currentCrease?.nonStriker;
    const cb = scorecard.currentCrease?.bowler;

    nextMatch.striker = cs
      ? {
          name: cs.shortName || cs.name || 'Striker',
          runs: cs.runs ?? 0,
          balls: cs.balls ?? 0,
          fours: cs.fours ?? 0,
          sixes: cs.sixes ?? 0,
        }
      : null;
    nextMatch.nonStriker = cns
      ? {
          name: cns.shortName || cns.name || 'Non-striker',
          runs: cns.runs ?? 0,
          balls: cns.balls ?? 0,
          fours: cns.fours ?? 0,
          sixes: cns.sixes ?? 0,
        }
      : null;
    nextMatch.bowler = cb
      ? {
          name: cb.shortName || cb.name || 'Bowler',
          overs: cb.overs || '0.0',
          maidens: cb.maidens ?? 0,
          runs: cb.runs ?? 0,
          wickets: cb.wickets ?? 0,
          economy: cb.economy ?? '0.00',
        }
      : null;
    nextMatch.partnership = scorecard.partnership || null;
  }

  let nextRecentBalls = prevMatch.recentBalls || [];
  let nextCommentary = prevDetails.commentary || [];

  if (ball) {
    const chip = formatBallChipOutcome(ball);
    nextRecentBalls = [...nextRecentBalls, chip].slice(-6);
    const ballKey = String(ball._id || ball.sequenceNumber);
    if (!nextCommentary.some((c) => c.id === ballKey)) {
      nextCommentary = [
        {
          id: ballKey,
          over: `${ball.overNumber}.${ball.deliveryNumber}`,
          outcome: chip,
          bowler: ball.bowler?.shortName || ball.bowler?.fullName || 'Bowler',
          batter: ball.striker?.shortName || ball.striker?.fullName || 'Batter',
          text: ball.commentary || '',
        },
        ...nextCommentary,
      ].slice(0, 50);
    }
  } else if (undoneBallId) {
    nextCommentary = nextCommentary.filter((c) => c.id !== String(undoneBallId));
    nextRecentBalls = nextCommentary
      .slice(0, 6)
      .reverse()
      .map((c) => c.outcome);
  }

  nextMatch.recentBalls = nextRecentBalls;

  const strikerId = scorecard?.currentCrease?.striker?.playerId;
  const bowlerId = scorecard?.currentCrease?.bowler?.playerId;

  const nextBattingCard = scorecard?.batterStats
    ? scorecard.batterStats.map((row) => ({
        playerId: row.playerId,
        name: row.name,
        status: row.dismissalText || (row.isOut ? 'out' : 'not out'),
        runs: row.runs,
        balls: row.balls,
        fours: row.fours,
        sixes: row.sixes,
        sr: row.strikeRate,
        isStriker: Boolean(strikerId && row.playerId === strikerId),
      }))
    : prevDetails.battingCard;

  const nextBowlingCard = scorecard?.bowlingStats
    ? scorecard.bowlingStats.map((row) => ({
        playerId: row.playerId,
        name: row.name,
        overs: row.overs,
        maidens: row.maidens,
        runs: row.runs,
        wickets: row.wickets,
        econ: row.economy,
        isCurrent: Boolean(bowlerId && row.playerId === bowlerId),
      }))
    : prevDetails.bowlingCard;

  let nextOverAnalytics = prevDetails.overAnalytics || [];
  if (scorecard?.overProgression?.length) {
    const isHomeBatting = nextMatch.homeTeam.isBatting;
    const rowsByLabel = new Map(
      nextOverAnalytics.map((r) => [r.over, { ...r }])
    );
    for (const ov of scorecard.overProgression) {
      const label = ov.overLabel || `Ov ${ov.overNumber}`;
      const existing = rowsByLabel.get(label) || {
        over: label,
        home: null,
        away: null,
        homeTotal: null,
        awayTotal: null,
      };
      if (isHomeBatting) {
        existing.home = ov.runs;
        existing.homeTotal = ov.cumulativeRuns;
      } else {
        existing.away = ov.runs;
        existing.awayTotal = ov.cumulativeRuns;
      }
      rowsByLabel.set(label, existing);
    }
    nextOverAnalytics = Array.from(rowsByLabel.values());
  }

  return {
    match: nextMatch,
    details: {
      ...prevDetails,
      inningsSummary: nextSummaryList,
      extrasBreakdown:
        scorecard?.extrasBreakdown ?? prevDetails.extrasBreakdown,
      fallOfWickets: scorecard?.fallOfWickets ?? prevDetails.fallOfWickets,
      battingCard: nextBattingCard,
      bowlingCard: nextBowlingCard,
      commentary: nextCommentary,
      overAnalytics: nextOverAnalytics,
      momentumSummary: scorecard
        ? `${prevDetails.battingTeamName || 'Batting'} ${scorecard.totalRuns}/${scorecard.wickets} in ${scorecard.overs} overs (CRR ${scorecard.runRate}).`
        : prevDetails.momentumSummary,
    },
  };
}

/**
 * Applies an authoritative backend WebSocket event onto Match Centre state
 * without duplicating cricket scoring calculations in the frontend.
 */
export function applyLiveEventToMatchCentre(prevData, event) {
  if (!event || typeof event !== 'object') return prevData;

  if (event.type === 'MATCH_SNAPSHOT' && event.payload?.match) {
    const {
      match: matchDoc,
      innings = [],
      activeInningsId,
      activeScorecard = null,
      recentBalls = [],
    } = event.payload;
    const activeInnings =
      innings.find((inn) => String(inn._id) === String(activeInningsId)) ||
      innings.find((inn) => inn.inningsStatus === 'IN_PROGRESS') ||
      innings[innings.length - 1] ||
      null;
    const scorecardsById =
      activeInnings && activeScorecard
        ? { [String(activeInnings._id)]: activeScorecard }
        : {};
    return buildCreaseAndScorecardFields({
      matchDoc,
      inningsList: innings,
      activeInnings,
      activeScorecard,
      activeBalls: recentBalls,
      scorecardsById,
    });
  }

  if (!prevData) return prevData;

  if (event.type === 'BALL_RECORDED') {
    return applyScorecardPayloadToCentre(prevData, {
      summary: event.payload?.summary,
      scorecard: event.payload?.scorecard,
      ball: event.payload?.ball,
    });
  }

  if (event.type === 'BALL_UNDONE' || event.type === 'BALL_CORRECTED') {
    return applyScorecardPayloadToCentre(prevData, {
      summary: event.payload?.summary,
      scorecard: event.payload?.scorecard,
      undoneBallId: event.payload?.undoneBallId,
    });
  }

  if (
    event.type === 'SCORE_UPDATED' ||
    event.type === 'INNINGS_STARTED' ||
    event.type === 'INNINGS_COMPLETED'
  ) {
    const inn = event.payload?.innings;
    if (!inn) return prevData;
    return applyScorecardPayloadToCentre(prevData, { summary: inn });
  }

  if (event.type === 'MATCH_STATUS_CHANGED') {
    const status = event.payload?.status || prevData.match.status;
    return {
      ...prevData,
      match: {
        ...prevData.match,
        status,
        equation:
          event.payload?.resultDescription || prevData.match.equation,
        statusNote:
          event.payload?.resultDescription || prevData.match.statusNote,
      },
    };
  }

  return prevData;
}

/**
 * Applies a WebSocket match event onto a compact match card (Home Hero & Live Hub).
 */
export function applyLiveEventToMatchCard(matchCard, event) {
  if (!matchCard || !event || String(matchCard.id) !== String(event.matchId)) {
    return matchCard;
  }

  if (event.type === 'MATCH_SNAPSHOT' && event.payload?.match) {
    return adaptBackendMatchToCard(
      event.payload.match,
      event.payload.innings || []
    );
  }

  const summary =
    event.payload?.summary || event.payload?.innings || null;
  const scorecard = event.payload?.scorecard || null;

  if (
    (event.type === 'BALL_RECORDED' ||
      event.type === 'BALL_UNDONE' ||
      event.type === 'BALL_CORRECTED' ||
      event.type === 'SCORE_UPDATED' ||
      event.type === 'INNINGS_STARTED' ||
      event.type === 'INNINGS_COMPLETED') &&
    summary
  ) {
    const battingId = String(
      summary.battingTeam?._id || summary.battingTeam || ''
    );
    const updateTeam = (team) => {
      const isBatting =
        (battingId && team.id === battingId) ||
        (team.name &&
          summary.battingTeam?.name &&
          team.name === summary.battingTeam.name);
      if (!isBatting) return { ...team, isBatting: false };
      return {
        ...team,
        isBatting: true,
        score: `${summary.totalRuns}/${summary.wickets}`,
        overs: scorecard?.overs || summary.overs,
      };
    };

    return {
      ...matchCard,
      currentOver: scorecard?.overs || summary.overs || matchCard.currentOver,
      runRate: scorecard?.runRate || summary.runRate || matchCard.runRate,
      homeTeam: updateTeam(matchCard.homeTeam),
      awayTeam: updateTeam(matchCard.awayTeam),
      statusNote: `${summary.battingTeam?.shortName || 'Batting'}: ${summary.totalRuns}/${summary.wickets} (${scorecard?.overs || summary.overs} ov)`,
      equation: `${summary.battingTeam?.shortName || 'Batting'}: ${summary.totalRuns}/${summary.wickets} (${scorecard?.overs || summary.overs} ov)`,
    };
  }

  if (event.type === 'MATCH_STATUS_CHANGED') {
    return {
      ...matchCard,
      status: event.payload?.status || matchCard.status,
      statusNote: event.payload?.resultDescription || matchCard.statusNote,
      equation: event.payload?.resultDescription || matchCard.equation,
    };
  }

  return matchCard;
}

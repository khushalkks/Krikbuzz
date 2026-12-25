import { env } from '../../config/env.js';
import { HTTP_STATUS } from '../../constants/httpStatus.js';
import { ApiError } from '../../utils/ApiError.js';
import { assertValidObjectId } from '../../utils/objectId.js';
import { AI_PROMPT_VERSION } from './ai.constants.js';
import { aiCacheService } from './ai.cache.service.js';
import { buildMatchContext } from './ai.context.builder.js';
import {
  buildFallbackSummary,
  extractAuthoritativeInsights,
} from './ai.fallback.service.js';
import { geminiProvider } from './ai.gemini.provider.js';
import { AISummaryRecord } from './ai.model.js';
import {
  buildInsightsPrompt,
  buildSummaryPrompt,
  sanitizeUntrustedText,
} from './ai.prompt.builder.js';

export async function generateMatchSummary({
  matchId,
  summaryType = 'CURRENT',
  forceRegenerate = false,
  provider = geminiProvider,
} = {}) {
  const context = await buildMatchContext(matchId);
  const resolvedMatchId = context.matchId;

  if (!forceRegenerate) {
    const existing = await AISummaryRecord.findOne({
      match: resolvedMatchId,
      summaryType,
      contextSequenceNumber: context.sequenceNumber,
      promptVersion: AI_PROMPT_VERSION,
    });
    if (existing) {
      return {
        summary: existing,
        cached: true,
      };
    }
  }

  const base = buildFallbackSummary({ context, summaryType });
  let finalPayload = base;

  if (
    env.aiEnabled &&
    env.aiAnalysisEnabled &&
    context.isDataSufficient &&
    Boolean(provider?.getStats?.()?.configured ?? true)
  ) {
    try {
      const prompt = buildSummaryPrompt({ context, summaryType });
      const aiRes = await provider.generateJson({
        ...prompt,
        maxTokens: 320,
      });
      if (aiRes?.data?.headline && aiRes?.data?.summary) {
        finalPayload = {
          ...base,
          headline: sanitizeUntrustedText(aiRes.data.headline),
          summary: sanitizeUntrustedText(aiRes.data.summary),
          keyHighlights: Array.isArray(aiRes.data.keyHighlights)
            ? aiRes.data.keyHighlights
                .slice(0, 6)
                .map((h) => sanitizeUntrustedText(h))
            : base.keyHighlights,
          provider: aiRes.provider,
          model: aiRes.model,
          isFallback: false,
          generatedAt: new Date(),
        };
      }
    } catch {
      finalPayload = base;
    }
  }

  try {
    const existing = await AISummaryRecord.findOne({
      match: resolvedMatchId,
      summaryType,
      contextSequenceNumber: context.sequenceNumber,
      promptVersion: AI_PROMPT_VERSION,
    });

    let saved;
    if (existing) {
      Object.assign(existing, {
        headline: finalPayload.headline,
        summary: finalPayload.summary,
        keyHighlights: finalPayload.keyHighlights,
        topBatters: finalPayload.topBatters,
        topBowlers: finalPayload.topBowlers,
        turningPoints: finalPayload.turningPoints,
        provider: finalPayload.provider,
        model: finalPayload.model,
        isFallback: finalPayload.isFallback,
        generatedAt: new Date(),
      });
      saved = await existing.save();
    } else {
      saved = await AISummaryRecord.create({
        match: resolvedMatchId,
        summaryType,
        contextSequenceNumber: context.sequenceNumber,
        promptVersion: AI_PROMPT_VERSION,
        headline: finalPayload.headline,
        summary: finalPayload.summary,
        keyHighlights: finalPayload.keyHighlights,
        topBatters: finalPayload.topBatters,
        topBowlers: finalPayload.topBowlers,
        turningPoints: finalPayload.turningPoints,
        provider: finalPayload.provider,
        model: finalPayload.model,
        isFallback: finalPayload.isFallback,
        generatedAt: new Date(),
      });
    }

    return {
      summary: saved,
      cached: false,
    };
  } catch (err) {
    if (err?.code === 11000) {
      const concurrent = await AISummaryRecord.findOne({
        match: resolvedMatchId,
        summaryType,
        contextSequenceNumber: context.sequenceNumber,
        promptVersion: AI_PROMPT_VERSION,
      });
      if (concurrent) return { summary: concurrent, cached: true };
    }
    throw err;
  }
}

export async function getMatchSummary({ matchId, summaryType = 'CURRENT' } = {}) {
  return generateMatchSummary({ matchId, summaryType, forceRegenerate: false });
}

export async function getMatchInsights({
  matchId,
  provider = geminiProvider,
} = {}) {
  const context = await buildMatchContext(matchId);
  const resolvedMatchId = context.matchId;
  const cacheKey = aiCacheService.buildKey({
    scope: 'insights',
    matchId: resolvedMatchId,
    inningsId: context.innings?.id || 'none',
    sequenceNumber: context.sequenceNumber,
  });

  const { value, cacheHit } = await aiCacheService.getOrCompute(
    cacheKey,
    async () => {
      const authoritativeSignals = extractAuthoritativeInsights(context);
      let enrichedSignals = authoritativeSignals;
      let usedProvider = 'deterministic-analytics';
      let isFallback = false;

      if (
        authoritativeSignals.length > 0 &&
        env.aiEnabled &&
        env.aiAnalysisEnabled &&
        Boolean(provider?.getStats?.()?.configured ?? true)
      ) {
        try {
          const prompt = buildInsightsPrompt({
            context,
            detectedSignals: authoritativeSignals,
          });
          const aiRes = await provider.generateJson({
            ...prompt,
            maxTokens: 320,
          });
          if (Array.isArray(aiRes.data) && aiRes.data.length > 0) {
            enrichedSignals = authoritativeSignals.map((sig, idx) => ({
              ...sig,
              title: sanitizeUntrustedText(aiRes.data[idx]?.title || sig.title),
              description: sanitizeUntrustedText(
                aiRes.data[idx]?.description || sig.description
              ),
            }));
            usedProvider = aiRes.provider;
          }
        } catch {
          isFallback = true;
        }
      }

      return {
        matchId: context.matchId,
        contextSequenceNumber: context.sequenceNumber,
        insufficientData: !context.isDataSufficient,
        insights: enrichedSignals,
        winProbabilityModelAvailable: false,
        tacticalDisclaimer:
          'Qualitative tactical observations derived strictly from persisted deliveries. No uncalibrated numerical win probability is generated.',
        provider: usedProvider,
        isFallback,
        generatedAt: new Date().toISOString(),
      };
    },
    { matchId: resolvedMatchId }
  );

  return { ...value, cacheHit };
}

export async function getMatchAnalysis(matchId) {
  const context = await buildMatchContext(matchId);
  const resolvedMatchId = context.matchId;
  const cacheKey = aiCacheService.buildKey({
    scope: 'analysis',
    matchId: resolvedMatchId,
    inningsId: context.innings?.id || 'none',
    sequenceNumber: context.sequenceNumber,
  });

  const { value, cacheHit } = await aiCacheService.getOrCompute(
    cacheKey,
    async () => {
      const battingAnalysis = (context.batters || []).map((b) => ({
        playerId: b.playerId,
        name: b.name,
        runs: b.runs,
        ballsFaced: b.balls,
        strikeRate: b.strikeRate,
        fours: b.fours,
        sixes: b.sixes,
        boundaryPercentage: b.boundaryPercentage,
        dismissal: b.dismissal || (b.isOut ? 'Out' : 'Not out'),
        isOut: b.isOut,
        recentPattern: b.recentPattern,
      }));

      const bowlingAnalysis = (context.bowlers || []).map((bw) => ({
        playerId: bw.playerId,
        name: bw.name,
        overs: bw.overs,
        legalBalls: bw.legalBalls,
        runsConceded: bw.runsConceded,
        wickets: bw.wickets,
        economy: bw.economy,
        maidens: bw.maidens,
        dotBallPercentage: bw.dotBallPercentage,
        boundariesConceded: bw.boundariesConceded,
      }));

      const teamComparison = (context.allInnings || []).map((inn) => ({
        inningsNumber: inn.number,
        battingTeam: inn.battingTeam,
        battingShortName: inn.battingShortName,
        runs: inn.runs,
        wickets: inn.wickets,
        overs: inn.overs,
        runRate: inn.runRate,
        extras: inn.extras,
        phases: inn.phases,
      }));

      return {
        matchId: context.matchId,
        title: context.title,
        format: context.format,
        status: context.status,
        contextSequenceNumber: context.sequenceNumber,
        insufficientData: !context.isDataSufficient,
        innings: context.innings,
        partnership: context.partnership,
        battingAnalysis,
        bowlingAnalysis,
        teamComparison,
        phases: context.phases,
        overProgression: context.overProgression,
        winProbabilityModelAvailable: false,
        qualitativeOutlook: !context.isDataSufficient
          ? 'Insufficient ball-by-ball data to assess tactical outlook yet.'
          : context.innings?.target !== null &&
              context.innings?.target !== undefined
            ? `${context.innings.battingShortName} requires ${context.innings.runsNeeded} runs at ${context.innings.requiredRunRate ?? 'N/A'} RPO against ${context.innings.bowlingShortName} (${context.innings.wickets} wickets down).`
            : `${context.innings.battingShortName} sits at ${context.innings.runs}/${context.innings.wickets} (${context.innings.overs} ov, CRR ${context.innings.runRate}).`,
        generatedAt: new Date().toISOString(),
      };
    },
    { matchId: resolvedMatchId }
  );

  return { ...value, cacheHit };
}

export async function getPlayerMatchAnalysis({ matchId, playerId }) {
  assertValidObjectId(playerId, 'playerId');
  const analysis = await getMatchAnalysis(matchId);
  const pid = String(playerId);

  const batting =
    analysis.battingAnalysis.find((b) => String(b.playerId) === pid) || null;
  const bowling =
    analysis.bowlingAnalysis.find((bw) => String(bw.playerId) === pid) || null;

  if (!batting && !bowling) {
    throw new ApiError(
      'Player has no recorded innings participation in this match yet',
      HTTP_STATUS.NOT_FOUND
    );
  }

  return {
    matchId: analysis.matchId,
    playerId: pid,
    contextSequenceNumber: analysis.contextSequenceNumber,
    batting,
    bowling,
    insufficientData: analysis.insufficientData,
  };
}

export async function getTeamMatchAnalysis({ matchId, teamId }) {
  assertValidObjectId(teamId, 'teamId');
  const context = await buildMatchContext(matchId);
  const tid = String(teamId);

  const isParticipating =
    context.teams.teamA.id === tid || context.teams.teamB.id === tid;
  if (!isParticipating) {
    throw new ApiError(
      'Specified team is not participating in this match',
      HTTP_STATUS.NOT_FOUND
    );
  }

  const battingInnings = context.allInnings.filter(
    (inn) => inn.battingTeamId === tid
  );
  const bowlingInnings = context.allInnings.filter(
    (inn) => inn.bowlingTeamId === tid
  );

  return {
    matchId: context.matchId,
    teamId: tid,
    contextSequenceNumber: context.sequenceNumber,
    insufficientData: battingInnings.length === 0 && bowlingInnings.length === 0,
    battingInnings,
    bowlingInnings,
  };
}

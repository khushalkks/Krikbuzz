import { HTTP_STATUS } from '../../constants/httpStatus.js';
import { Ball } from '../../models/Ball.js';
import {
  Innings,
  calculateRunRate,
  formatOversFromLegalBalls,
} from '../../models/Innings.js';
import { Match } from '../../models/Match.js';
import { Player } from '../../models/Player.js';
import { calculateInningsScorecard } from '../../services/scoringEngine.js';
import { ApiError } from '../../utils/ApiError.js';
import { resolveMatchObjectId } from '../../utils/matchResolver.js';
import { AI_LIMITS } from './ai.constants.js';

function getFormatMaxOvers(format) {
  if (format === 'T20') return 20;
  if (format === 'ODI') return 50;
  return null;
}

function computePhaseBreakdown(balls = [], format = 'T20') {
  const powerplayEnd = format === 'ODI' ? 9 : 5; // 0-indexed overs: 0..5 (T20 1-6)
  const middleEnd = format === 'ODI' ? 39 : 14; // 0-indexed: 6..14 (T20 7-15)

  const phases = {
    powerplay: { label: format === 'ODI' ? 'Overs 1-10' : 'Overs 1-6', runs: 0, wickets: 0, legalBalls: 0, runRate: '0.00' },
    middle: { label: format === 'ODI' ? 'Overs 11-40' : 'Overs 7-15', runs: 0, wickets: 0, legalBalls: 0, runRate: '0.00' },
    death: { label: format === 'ODI' ? 'Overs 41-50' : 'Overs 16-20', runs: 0, wickets: 0, legalBalls: 0, runRate: '0.00' },
  };

  for (const b of balls) {
    if (b.isUndone) continue;
    const ov = Number(b.overNumber) || 0;
    const bucket =
      ov <= powerplayEnd
        ? phases.powerplay
        : ov <= middleEnd
          ? phases.middle
          : phases.death;

    bucket.runs += Number(b.totalRuns) || 0;
    if (b.isLegalDelivery) bucket.legalBalls += 1;
    if (b.isWicket && b.wicketType !== 'RETIRED_HURT') {
      bucket.wickets += 1;
    }
  }

  for (const p of Object.values(phases)) {
    p.runRate = calculateRunRate(p.runs, p.legalBalls);
    p.overs = formatOversFromLegalBalls(p.legalBalls);
  }

  return phases;
}

function computeDotAndBoundaryStats(balls = [], batters = [], bowlers = []) {
  const ballsByBatter = new Map();
  const ballsByBowler = new Map();

  for (const b of balls) {
    if (b.isUndone) continue;
    const bId = String(b.striker?._id || b.striker || '');
    const bwId = String(b.bowler?._id || b.bowler || '');

    if (bId && b.extraType !== 'WIDE' && b.extraType !== 'PENALTY') {
      const entry = ballsByBatter.get(bId) || { dots: 0, recent: [] };
      if ((Number(b.batterRuns) || 0) === 0) entry.dots += 1;
      entry.recent.push(b.isWicket ? 'W' : String(b.batterRuns ?? 0));
      ballsByBatter.set(bId, entry);
    }

    if (bwId) {
      const entry = ballsByBowler.get(bwId) || {
        dots: 0,
        foursConceded: 0,
        sixesConceded: 0,
        totalDeliveries: 0,
        overRuns: new Map(),
      };
      entry.totalDeliveries += 1;
      if ((Number(b.totalRuns) || 0) === 0 && b.isLegalDelivery) {
        entry.dots += 1;
      }
      if (Number(b.batterRuns) === 4) entry.foursConceded += 1;
      if (Number(b.batterRuns) === 6) entry.sixesConceded += 1;

      const ovKey = Number(b.overNumber) || 0;
      const ovStat = entry.overRuns.get(ovKey) || { runs: 0, legalBalls: 0 };
      ovStat.runs += Number(b.totalRuns) || 0;
      if (b.isLegalDelivery) ovStat.legalBalls += 1;
      entry.overRuns.set(ovKey, ovStat);

      ballsByBowler.set(bwId, entry);
    }
  }

  const enrichedBatters = batters.map((bat) => {
    const ext = ballsByBatter.get(String(bat.playerId)) || { dots: 0, recent: [] };
    const boundaryRuns = (Number(bat.fours) || 0) * 4 + (Number(bat.sixes) || 0) * 6;
    const boundaryPercentage =
      bat.runs > 0 ? Number(((boundaryRuns / bat.runs) * 100).toFixed(1)) : 0;
    return {
      ...bat,
      dotBalls: ext.dots,
      boundaryPercentage,
      recentPattern: ext.recent.slice(-6),
    };
  });

  const enrichedBowlers = bowlers.map((bowl) => {
    const ext = ballsByBowler.get(String(bowl.playerId)) || {
      dots: 0,
      foursConceded: 0,
      sixesConceded: 0,
      totalDeliveries: 0,
      overRuns: new Map(),
    };
    let maidens = 0;
    for (const ovStat of ext.overRuns.values()) {
      if (ovStat.legalBalls === 6 && ovStat.runs === 0) {
        maidens += 1;
      }
    }
    const dotBallPercentage =
      bowl.legalBalls > 0
        ? Number(((ext.dots / bowl.legalBalls) * 100).toFixed(1))
        : 0;
    const boundariesConceded = ext.foursConceded + ext.sixesConceded;
    return {
      ...bowl,
      maidens,
      dotBalls: ext.dots,
      dotBallPercentage,
      boundariesConceded,
    };
  });

  return { enrichedBatters, enrichedBowlers };
}

/**
 * Authoritative MatchContextBuilder reading strictly from MongoDB & Phase 4 scoring engine.
 */
export async function buildMatchContext(matchId) {
  const resolvedId = await resolveMatchObjectId(matchId, 'matchId');

  const match = await Match.findById(resolvedId)
    .populate('teamA', 'name shortName country primaryColor')
    .populate('teamB', 'name shortName country primaryColor')
    .populate('tossWinner', 'name shortName')
    .populate('winner', 'name shortName')
    .populate('tournament', 'name shortName season');

  if (!match) {
    throw new ApiError('Match not found', HTTP_STATUS.NOT_FOUND);
  }

  const inningsDocs = await Innings.find({ match: resolvedId })
    .populate('battingTeam', 'name shortName')
    .populate('bowlingTeam', 'name shortName')
    .sort({ inningsNumber: 1 });

  const activeInnings =
    inningsDocs.find((inn) => inn.inningsStatus === 'IN_PROGRESS') ||
    inningsDocs[inningsDocs.length - 1] ||
    null;

  // Bounded historical scan for authoritative active innings & summary innings
  const inningsSummaries = [];
  let activeScorecard = null;
  let activeBalls = [];
  let activePhases = null;
  let enrichedBatters = [];
  let enrichedBowlers = [];

  for (const inn of inningsDocs) {
    const balls = await Ball.find({
      match: resolvedId,
      innings: inn._id,
      isUndone: { $ne: true },
    })
      .sort({ sequenceNumber: 1 })
      .limit(600);

    const playerIds = new Set();
    for (const b of balls) {
      if (b.striker) playerIds.add(String(b.striker));
      if (b.nonStriker) playerIds.add(String(b.nonStriker));
      if (b.bowler) playerIds.add(String(b.bowler));
      if (b.dismissedPlayer) playerIds.add(String(b.dismissedPlayer));
      if (b.fielder) playerIds.add(String(b.fielder));
    }
    if (inn.currentStriker) playerIds.add(String(inn.currentStriker));
    if (inn.currentNonStriker) playerIds.add(String(inn.currentNonStriker));
    if (inn.currentBowler) playerIds.add(String(inn.currentBowler));

    const playersList = playerIds.size
      ? await Player.find({ _id: { $in: Array.from(playerIds) } }).select(
          'fullName shortName role team battingStyle bowlingStyle'
        )
      : [];
    const playersById = {};
    for (const p of playersList) {
      playersById[String(p._id)] = p;
    }

    const sc = calculateInningsScorecard({
      innings: inn,
      balls,
      playersById,
    });

    const { enrichedBatters: eBat, enrichedBowlers: eBowl } =
      computeDotAndBoundaryStats(balls, sc.battingStats, sc.bowlingStats);

    const battingName =
      inn.battingTeam?.name || inn.battingTeam?.shortName || 'Batting Team';
    const bowlingName =
      inn.bowlingTeam?.name || inn.bowlingTeam?.shortName || 'Bowling Team';

    inningsSummaries.push({
      id: String(inn._id),
      number: inn.inningsNumber,
      battingTeamId: String(inn.battingTeam?._id || inn.battingTeam || ''),
      battingTeam: battingName,
      battingShortName: inn.battingTeam?.shortName || battingName,
      bowlingTeamId: String(inn.bowlingTeam?._id || inn.bowlingTeam || ''),
      bowlingTeam: bowlingName,
      bowlingShortName: inn.bowlingTeam?.shortName || bowlingName,
      runs: inn.totalRuns ?? sc.totalRuns,
      wickets: inn.wickets ?? sc.wickets,
      legalBalls: inn.legalBalls ?? sc.legalBalls,
      overs: formatOversFromLegalBalls(inn.legalBalls ?? sc.legalBalls),
      runRate: calculateRunRate(
        inn.totalRuns ?? sc.totalRuns,
        inn.legalBalls ?? sc.legalBalls
      ),
      extras: inn.extras ?? sc.extras,
      extrasBreakdown: sc.extrasBreakdown,
      inningsStatus: inn.inningsStatus,
      battingStats: eBat,
      bowlingStats: eBowl,
      fallOfWickets: sc.fallOfWickets,
      partnership: sc.partnership,
      overProgression: sc.overProgression,
      phases: computePhaseBreakdown(balls, match.format),
    });

    if (activeInnings && String(inn._id) === String(activeInnings._id)) {
      activeScorecard = sc;
      activeBalls = balls;
      activePhases = computePhaseBreakdown(balls, match.format);
      enrichedBatters = eBat;
      enrichedBowlers = eBowl;
    }
  }

  const activeSummary =
    inningsSummaries.find(
      (i) => activeInnings && i.id === String(activeInnings._id)
    ) || null;

  // Target calculation for limited-overs chase
  let target = null;
  let runsNeeded = null;
  let ballsRemaining = null;
  let requiredRunRate = null;

  if (activeSummary && activeSummary.number === 2 && inningsSummaries.length >= 2) {
    const firstInnings = inningsSummaries[0];
    target = Number(firstInnings.runs) + 1;
    runsNeeded = Math.max(0, target - Number(activeSummary.runs));
    const maxOvers = getFormatMaxOvers(match.format);
    if (maxOvers) {
      ballsRemaining = Math.max(0, maxOvers * 6 - Number(activeSummary.legalBalls));
      requiredRunRate =
        ballsRemaining > 0 && runsNeeded > 0
          ? Number(((runsNeeded / ballsRemaining) * 6).toFixed(2))
          : 0;
    }
  }

  // Latest ball-by-ball deliveries capped to MAX_RECENT_BALLS
  const recentBallDocs = await Ball.find({
    match: resolvedId,
    isUndone: { $ne: true },
  })
    .populate('striker', 'fullName shortName')
    .populate('nonStriker', 'fullName shortName')
    .populate('bowler', 'fullName shortName')
    .populate('dismissedPlayer', 'fullName shortName')
    .sort({ sequenceNumber: -1 })
    .limit(AI_LIMITS.MAX_RECENT_BALLS);

  const recentBalls = [...recentBallDocs].reverse().map((b) => ({
    ballId: String(b._id),
    inningsId: String(b.innings),
    sequenceNumber: b.sequenceNumber,
    overNumber: b.overNumber,
    deliveryNumber: b.deliveryNumber,
    overLabel: `${b.overNumber}.${b.deliveryNumber}`,
    striker: b.striker?.shortName || b.striker?.fullName || 'Batter',
    nonStriker: b.nonStriker?.shortName || b.nonStriker?.fullName || 'Partner',
    bowler: b.bowler?.shortName || b.bowler?.fullName || 'Bowler',
    batterRuns: b.batterRuns || 0,
    extras: b.extras || 0,
    totalRuns: b.totalRuns || 0,
    extraType: b.extraType || 'NONE',
    isLegalDelivery: Boolean(b.isLegalDelivery),
    isWicket: Boolean(b.isWicket),
    wicketType: b.wicketType || null,
    dismissedPlayer: b.dismissedPlayer?.shortName || b.dismissedPlayer?.fullName || null,
    commentary: b.commentary || '',
  }));

  const maxBallSeq =
    recentBalls.length > 0 ? recentBalls[recentBalls.length - 1].sequenceNumber : 0;
  const sequenceNumber = Math.max(
    Number(match.nextSequenceNumber) || 0,
    Number(activeInnings?.lastSequenceNumber) || 0,
    maxBallSeq
  );

  return {
    matchId: String(match._id),
    title: match.title,
    shortTitle: match.shortTitle,
    format: match.format,
    status: match.status,
    venue: [match.venue, match.city, match.country].filter(Boolean).join(', '),
    tournament: match.tournament
      ? {
          id: String(match.tournament._id || match.tournament),
          name: match.tournament.name,
          shortName: match.tournament.shortName,
          season: match.tournament.season,
        }
      : null,
    teams: {
      teamA: {
        id: String(match.teamA?._id || match.teamA),
        name: match.teamA?.name || 'Team A',
        shortName: match.teamA?.shortName || 'TMA',
      },
      teamB: {
        id: String(match.teamB?._id || match.teamB),
        name: match.teamB?.name || 'Team B',
        shortName: match.teamB?.shortName || 'TMB',
      },
    },
    toss: match.tossWinner
      ? `${match.tossWinner.name || match.tossWinner.shortName} chose to ${match.tossDecision === 'BOWL' ? 'bowl' : 'bat'}`
      : 'Toss pending',
    winner: match.winner?.name || match.winner?.shortName || null,
    resultDescription: match.resultDescription || '',
    sequenceNumber,
    innings: activeSummary
      ? {
          id: activeSummary.id,
          number: activeSummary.number,
          battingTeam: activeSummary.battingTeam,
          battingShortName: activeSummary.battingShortName,
          bowlingTeam: activeSummary.bowlingTeam,
          bowlingShortName: activeSummary.bowlingShortName,
          runs: activeSummary.runs,
          wickets: activeSummary.wickets,
          legalBalls: activeSummary.legalBalls,
          overs: activeSummary.overs,
          runRate: activeSummary.runRate,
          extras: activeSummary.extras,
          extrasBreakdown: activeSummary.extrasBreakdown,
          inningsStatus: activeSummary.inningsStatus,
          target,
          runsNeeded,
          ballsRemaining,
          requiredRunRate,
        }
      : null,
    allInnings: inningsSummaries,
    currentCrease: activeScorecard?.currentCrease || null,
    batters: enrichedBatters,
    bowlers: enrichedBowlers,
    partnership: activeScorecard?.partnership || { runs: 0, balls: 0 },
    fallOfWickets: activeScorecard?.fallOfWickets || [],
    overProgression: activeSummary?.overProgression || [],
    phases: activePhases,
    recentBalls,
    isDataSufficient: Boolean(activeSummary && (recentBalls.length > 0 || activeSummary.legalBalls > 0)),
  };
}

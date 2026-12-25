import {
  FORMAT_MAX_OVERS,
  WS_SERVER_EVENT_TYPES,
} from '../constants/appConstants.js';
import { scheduleBallCommentaryJob } from '../jobs/aiCommentary.job.js';
import { aiCacheService } from '../modules/ai/ai.cache.service.js';
import { generateMatchSummary } from '../modules/ai/ai.analysis.service.js';
import { Ball } from '../models/Ball.js';
import { ChatRoom } from '../models/ChatRoom.js';
import { Innings, calculateRunRate, formatOversFromLegalBalls } from '../models/Innings.js';
import { Match } from '../models/Match.js';
import { Player } from '../models/Player.js';
import { PredictionRound } from '../models/PredictionRound.js';
import { Team } from '../models/Team.js';
import { enqueueOutboxEvent } from '../utils/outboxHelper.js';
import { notifyOutboxCommitted } from '../websocket/outboxPublisher.js';
import { invalidateLeaderboardsAfterSettlement } from './leaderboardService.js';
import {
  ensurePredictionRoundInTransaction,
  handleDeliveryPredictionLifecycle,
  isPredictionStoreAvailable,
} from './predictionService.js';
import {
  buildDefaultCommentary,
  calculateInningsScorecard,
  toNumericOvers,
  validateAndComputeDelivery,
} from './scoringEngine.js';

const DEMO_SOURCE = 'demo';
const DEMO_EXTERNAL_ID = 'demo';

const DEMO_ROSTER = Object.freeze({
  teamA: {
    name: 'India',
    shortName: 'IND',
    country: 'India',
    primaryColor: '#0284C7',
    homeGround: 'Wankhede Stadium, Mumbai',
    players: [
      { fullName: 'Rohit Sharma', shortName: 'R. Sharma', role: 'BATTER', battingStyle: 'Right-hand bat' },
      { fullName: 'Yashasvi Jaiswal', shortName: 'Y. Jaiswal', role: 'BATTER', battingStyle: 'Left-hand bat' },
      { fullName: 'Virat Kohli', shortName: 'V. Kohli', role: 'BATTER', battingStyle: 'Right-hand bat' },
      { fullName: 'Suryakumar Yadav', shortName: 'S. Yadav', role: 'BATTER', battingStyle: 'Right-hand bat' },
      { fullName: 'Rishabh Pant', shortName: 'R. Pant', role: 'WICKET_KEEPER', battingStyle: 'Left-hand bat' },
      { fullName: 'Hardik Pandya', shortName: 'H. Pandya', role: 'ALL_ROUNDER', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast-medium' },
      { fullName: 'Ravindra Jadeja', shortName: 'R. Jadeja', role: 'ALL_ROUNDER', battingStyle: 'Left-hand bat', bowlingStyle: 'Slow left-arm orthodox' },
      { fullName: 'Axar Patel', shortName: 'A. Patel', role: 'ALL_ROUNDER', battingStyle: 'Left-hand bat', bowlingStyle: 'Slow left-arm orthodox' },
      { fullName: 'Kuldeep Yadav', shortName: 'K. Yadav', role: 'BOWLER', bowlingStyle: 'Left-arm wrist spin' },
      { fullName: 'Arshdeep Singh', shortName: 'A. Singh', role: 'BOWLER', bowlingStyle: 'Left-arm medium-fast' },
      { fullName: 'Jasprit Bumrah', shortName: 'J. Bumrah', role: 'BOWLER', bowlingStyle: 'Right-arm fast' },
    ],
  },
  teamB: {
    name: 'Australia',
    shortName: 'AUS',
    country: 'Australia',
    primaryColor: '#D97706',
    homeGround: 'Melbourne Cricket Ground',
    players: [
      { fullName: 'Travis Head', shortName: 'T. Head', role: 'BATTER', battingStyle: 'Left-hand bat' },
      { fullName: 'Mitchell Marsh', shortName: 'M. Marsh', role: 'ALL_ROUNDER', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium-fast' },
      { fullName: 'Steven Smith', shortName: 'S. Smith', role: 'BATTER', battingStyle: 'Right-hand bat' },
      { fullName: 'Glenn Maxwell', shortName: 'G. Maxwell', role: 'ALL_ROUNDER', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm offbreak' },
      { fullName: 'Josh Inglis', shortName: 'J. Inglis', role: 'WICKET_KEEPER', battingStyle: 'Right-hand bat' },
      { fullName: 'Marcus Stoinis', shortName: 'M. Stoinis', role: 'ALL_ROUNDER', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium-fast' },
      { fullName: 'Tim David', shortName: 'T. David', role: 'BATTER', battingStyle: 'Right-hand bat' },
      { fullName: 'Pat Cummins', shortName: 'P. Cummins', role: 'BOWLER', bowlingStyle: 'Right-arm fast' },
      { fullName: 'Mitchell Starc', shortName: 'M. Starc', role: 'BOWLER', bowlingStyle: 'Left-arm fast' },
      { fullName: 'Adam Zampa', shortName: 'A. Zampa', role: 'BOWLER', bowlingStyle: 'Legbreak googly' },
      { fullName: 'Josh Hazlewood', shortName: 'J. Hazlewood', role: 'BOWLER', bowlingStyle: 'Right-arm fast-medium' },
    ],
  },
});

const OUTCOME_POOL = Object.freeze([
  { extraType: 'NONE', batterRuns: 0, extras: 0, isWicket: false },
  { extraType: 'NONE', batterRuns: 0, extras: 0, isWicket: false },
  { extraType: 'NONE', batterRuns: 1, extras: 0, isWicket: false },
  { extraType: 'NONE', batterRuns: 1, extras: 0, isWicket: false },
  { extraType: 'NONE', batterRuns: 1, extras: 0, isWicket: false },
  { extraType: 'NONE', batterRuns: 2, extras: 0, isWicket: false },
  { extraType: 'NONE', batterRuns: 4, extras: 0, isWicket: false },
  { extraType: 'NONE', batterRuns: 6, extras: 0, isWicket: false },
  { extraType: 'WIDE', batterRuns: 0, extras: 1, isWicket: false },
  { extraType: 'NO_BALL', batterRuns: 1, extras: 1, isWicket: false },
  { extraType: 'NONE', batterRuns: 0, extras: 0, isWicket: true, wicketType: 'CAUGHT' },
  { extraType: 'NONE', batterRuns: 0, extras: 0, isWicket: true, wicketType: 'BOWLED' },
]);

async function upsertTeamAndRoster(spec) {
  let team = await Team.findOne({
    $or: [{ shortName: spec.shortName }, { name: spec.name }],
  });
  if (!team) {
    team = await Team.create({
      name: spec.name,
      shortName: spec.shortName,
      country: spec.country,
      primaryColor: spec.primaryColor,
      homeGround: spec.homeGround,
    });
  }

  const players = [];
  for (const pSpec of spec.players) {
    let player = await Player.findOne({
      team: team._id,
      fullName: pSpec.fullName,
    }).collation({ locale: 'en', strength: 2 });

    if (!player) {
      player = await Player.create({
        fullName: pSpec.fullName,
        shortName: pSpec.shortName,
        team: team._id,
        role: pSpec.role,
        battingStyle: pSpec.battingStyle || '',
        bowlingStyle: pSpec.bowlingStyle || '',
        nationality: spec.country,
      });
    }
    players.push(player);
  }

  return { team, players };
}

function formatInningsPayload(innings) {
  const obj = typeof innings.toObject === 'function' ? innings.toObject() : { ...innings };
  return {
    ...obj,
    overs: formatOversFromLegalBalls(obj.legalBalls || 0),
    oversDecimal: toNumericOvers(obj.legalBalls || 0),
    runRate: calculateRunRate(obj.totalRuns || 0, obj.legalBalls || 0),
  };
}

let ensurePromise = null;

export async function ensureDemoMatch() {
  if (ensurePromise) return ensurePromise;

  ensurePromise = (async () => {
    const existing = await Match.findOne({
      externalSource: DEMO_SOURCE,
      externalId: DEMO_EXTERNAL_ID,
    });

    const [{ team: teamA, players: playersA }, { team: teamB, players: playersB }] =
      await Promise.all([
        upsertTeamAndRoster(DEMO_ROSTER.teamA),
        upsertTeamAndRoster(DEMO_ROSTER.teamB),
      ]);

    let match = existing;
    if (!match) {
      try {
        match = await Match.create({
          title: 'India vs Australia — Always-Live Studio Simulator',
          shortTitle: 'IND vs AUS Live Sim',
          format: 'T20',
          teamA: teamA._id,
          teamB: teamB._id,
          venue: 'Wankhede Stadium',
          city: 'Mumbai',
          country: 'India',
          startTime: new Date(),
          status: 'LIVE',
          tossWinner: teamA._id,
          tossDecision: 'BAT',
          currentInnings: 1,
          isDemo: true,
          externalSource: DEMO_SOURCE,
          externalId: DEMO_EXTERNAL_ID,
        });
      } catch (err) {
        if (err?.code === 11000) {
          match = await Match.findOne({
            externalSource: DEMO_SOURCE,
            externalId: DEMO_EXTERNAL_ID,
          });
        } else {
          throw err;
        }
      }
    } else if (match.status !== 'LIVE') {
      match.status = 'LIVE';
      match.winner = null;
      match.resultDescription = 'Always-live ball-by-ball simulation in progress';
      await match.save();
    }

    let activeInnings = await Innings.findOne({
      match: match._id,
      inningsStatus: 'IN_PROGRESS',
    });

    if (!activeInnings) {
      const existingInningsCount = await Innings.countDocuments({ match: match._id });
      if (existingInningsCount === 0) {
        activeInnings = await Innings.create({
          match: match._id,
          inningsNumber: 1,
          battingTeam: teamA._id,
          bowlingTeam: teamB._id,
          currentStriker: playersA[0]._id,
          currentNonStriker: playersA[1]._id,
          currentBowler: playersB[playersB.length - 1]._id,
          inningsStatus: 'IN_PROGRESS',
        });
      } else {
        activeInnings = await Innings.findOne({ match: match._id }).sort({
          inningsNumber: -1,
        });
        if (activeInnings && activeInnings.inningsStatus !== 'IN_PROGRESS') {
          activeInnings.inningsStatus = 'IN_PROGRESS';
          await activeInnings.save();
        }
      }
    }

    if (activeInnings && isPredictionStoreAvailable()) {
      const lb = activeInnings.legalBalls || 0;
      const targetOver = lb % 6 === 0 ? Math.floor(lb / 6) + 1 : Math.floor(lb / 6) + 2;
      await ensurePredictionRoundInTransaction({
        match,
        innings: activeInnings,
        targetOverNumber: targetOver,
      }).catch(() => {});
    }

    const existingRoom = await ChatRoom.findOne({
      type: 'MATCH_ROOM',
      match: match._id,
    });
    if (!existingRoom) {
      try {
        await ChatRoom.create({
          name: 'IND vs AUS Live Sim Fan Room',
          slug: `match-${String(match._id)}`,
          type: 'MATCH_ROOM',
          match: match._id,
          description: 'Always-live match simulator fan chat.',
          isActive: true,
          isReadOnly: false,
        });
      } catch (err) {
        if (err?.code !== 11000) throw err;
      }
    }

    return match;
  })();

  try {
    return await ensurePromise;
  } finally {
    ensurePromise = null;
  }
}

let simInFlight = null;

function pickNextCreaseActors({
  innings,
  battingRoster,
  bowlingRoster,
  activeBalls,
}) {
  const outIds = new Set(
    activeBalls
      .filter((b) => b.isWicket && b.dismissedPlayer && b.wicketType !== 'RETIRED_HURT')
      .map((b) => String(b.dismissedPlayer))
  );

  let striker =
    battingRoster.find((p) => String(p._id) === String(innings.currentStriker) && !outIds.has(String(p._id))) ||
    battingRoster.find((p) => !outIds.has(String(p._id))) ||
    battingRoster[0];

  let nonStriker =
    battingRoster.find(
      (p) =>
        String(p._id) === String(innings.currentNonStriker) &&
        String(p._id) !== String(striker._id) &&
        !outIds.has(String(p._id))
    ) ||
    battingRoster.find(
      (p) => String(p._id) !== String(striker._id) && !outIds.has(String(p._id))
    ) ||
    battingRoster.find((p) => String(p._id) !== String(striker._id)) ||
    battingRoster[1];

  const bowlers = bowlingRoster.filter(
    (p) => p.role === 'BOWLER' || p.role === 'ALL_ROUNDER'
  );
  const bowlerPool = bowlers.length > 0 ? bowlers : bowlingRoster;
  const overIdx = Math.floor((innings.legalBalls || 0) / 6);
  const bowler = bowlerPool[overIdx % bowlerPool.length] || bowlingRoster[0];

  return { striker, nonStriker, bowler };
}

/**
 * Generates and persists one ball in the always-live `demo` match,
 * transitioning between Innings 1 -> Innings 2 -> looping cleanly forever
 * while preserving strictly monotonic `Match.nextSequenceNumber`.
 */
export async function simulateNextDemoBall({ customDelivery = null } = {}) {
  if (simInFlight) {
    return simInFlight;
  }

  simInFlight = (async () => {
    const match = await ensureDemoMatch();
    const maxOvers = FORMAT_MAX_OVERS[match.format] || 20;
    const maxLegalBalls = maxOvers * 6;

    const [{ players: teamAPlayers }, { players: teamBPlayers }] =
      await Promise.all([
        upsertTeamAndRoster(DEMO_ROSTER.teamA),
        upsertTeamAndRoster(DEMO_ROSTER.teamB),
      ]);

    let innings = await Innings.findOne({
      match: match._id,
      inningsStatus: 'IN_PROGRESS',
    }).sort({ inningsNumber: -1 });

    // If both innings completed previously or no active innings exists, reset loop cleanly
    if (!innings) {
      await Ball.deleteMany({ match: match._id });
      await PredictionRound.deleteMany({ match: match._id });
      await Innings.deleteMany({ match: match._id });

      match.status = 'LIVE';
      match.currentInnings = 1;
      match.winner = null;
      match.resultDescription = 'Always-live T20 simulation cycle started';
      await match.save();

      innings = await Innings.create({
        match: match._id,
        inningsNumber: 1,
        battingTeam: match.teamA,
        bowlingTeam: match.teamB,
        currentStriker: teamAPlayers[0]._id,
        currentNonStriker: teamAPlayers[1]._id,
        currentBowler: teamBPlayers[teamBPlayers.length - 1]._id,
        inningsStatus: 'IN_PROGRESS',
      });
    }

    const isTeamABatting = String(innings.battingTeam) === String(match.teamA);
    const battingRoster = isTeamABatting ? teamAPlayers : teamBPlayers;
    const bowlingRoster = isTeamABatting ? teamBPlayers : teamAPlayers;

    const existingBalls = await Ball.find({
      innings: innings._id,
      isUndone: { $ne: true },
    }).sort({ sequenceNumber: 1 });

    const { striker, nonStriker, bowler } = pickNextCreaseActors({
      innings,
      battingRoster,
      bowlingRoster,
      activeBalls: existingBalls,
    });

    const chosen =
      customDelivery ||
      OUTCOME_POOL[Math.floor(Math.random() * OUTCOME_POOL.length)];

    const outIds = new Set(
      existingBalls
        .filter((b) => b.isWicket && b.dismissedPlayer && b.wicketType !== 'RETIRED_HURT')
        .map((b) => String(b.dismissedPlayer))
    );

    const remainingBatters = battingRoster.filter(
      (p) =>
        !outIds.has(String(p._id)) &&
        String(p._id) !== String(striker._id) &&
        String(p._id) !== String(nonStriker._id)
    );

    const isWicket = Boolean(chosen.isWicket) && innings.wickets < 9 && remainingBatters.length > 0;
    const deliveryInput = {
      striker: String(striker._id),
      nonStriker: String(nonStriker._id),
      bowler: String(bowler._id),
      batterRuns: isWicket ? 0 : chosen.batterRuns ?? 0,
      extras: chosen.extras ?? 0,
      extraType: isWicket ? 'NONE' : chosen.extraType || 'NONE',
      isWicket,
      wicketType: isWicket ? chosen.wicketType || 'CAUGHT' : null,
      dismissedPlayer: isWicket ? String(striker._id) : null,
      fielder: isWicket ? String(bowlingRoster[0]._id) : null,
      nextStriker: isWicket ? String(remainingBatters[0]._id) : null,
      nextNonStriker: isWicket ? String(nonStriker._id) : null,
    };

    const playersById = {};
    for (const p of [...battingRoster, ...bowlingRoster]) {
      playersById[String(p._id)] = p;
    }

    const evaluation = validateAndComputeDelivery(
      deliveryInput,
      innings.legalBalls || 0
    );

    const updatedMatch = await Match.findOneAndUpdate(
      { _id: match._id },
      { $inc: { nextSequenceNumber: 1 } },
      { new: true }
    );
    const sequenceNumber = updatedMatch.nextSequenceNumber;
    const latestInningsBall = await Ball.findOne({ innings: innings._id }).sort({
      inningsBallNumber: -1,
    });
    const inningsBallNumber = (latestInningsBall?.inningsBallNumber || 0) + 1;

    const commentaryText = buildDefaultCommentary(
      {
        ...evaluation,
        striker: striker._id,
        bowler: bowler._id,
        fielder: deliveryInput.fielder,
      },
      playersById
    );

    const createdBall = await Ball.create({
      match: match._id,
      innings: innings._id,
      sequenceNumber,
      inningsBallNumber,
      overNumber: evaluation.overNumber,
      deliveryNumber: evaluation.deliveryNumber,
      striker: striker._id,
      nonStriker: nonStriker._id,
      bowler: bowler._id,
      batterRuns: evaluation.batterRuns,
      extras: evaluation.extras,
      totalRuns: evaluation.totalRuns,
      extraType: evaluation.extraType,
      isLegalDelivery: evaluation.isLegalDelivery,
      isWicket: evaluation.isWicket,
      wicketType: evaluation.wicketType,
      dismissedPlayer: evaluation.dismissedPlayer,
      fielder: evaluation.fielder,
      commentary: commentaryText,
      nextStriker: evaluation.nextStriker,
      nextNonStriker: evaluation.nextNonStriker,
      externalSource: DEMO_SOURCE,
      externalId: `demo-ball-${sequenceNumber}`,
      idempotencyKey: `demo:ball:${sequenceNumber}`,
    });

    const activeBalls = [...existingBalls, createdBall];
    const scorecard = calculateInningsScorecard({
      innings,
      balls: activeBalls,
      playersById,
    });

    innings.totalRuns = scorecard.totalRuns;
    innings.wickets = scorecard.wickets;
    innings.legalBalls = scorecard.legalBalls;
    innings.extras = scorecard.extras;
    innings.extrasBreakdown = scorecard.extrasBreakdown;
    innings.partnershipRuns = scorecard.partnership?.runs || 0;
    innings.partnershipBalls = scorecard.partnership?.balls || 0;
    innings.fallOfWickets = (scorecard.fallOfWickets || []).map((fow) => ({
      wicketNumber: fow.wicketNumber,
      score: fow.score,
      over: fow.over,
      legalBalls: fow.legalBalls,
      dismissedPlayer: fow.dismissedPlayer,
      dismissalType: fow.dismissalType,
      ball: fow.ball,
    }));
    innings.currentStriker = scorecard.currentCrease?.striker?.playerId || null;
    innings.currentNonStriker = scorecard.currentCrease?.nonStriker?.playerId || null;
    innings.currentBowler = scorecard.currentCrease?.bowler?.playerId || bowler._id;
    innings.lastSequenceNumber = sequenceNumber;

    // Check if innings reached completion (10 wickets, max overs, or chase target reached)
    let firstInningsTotal = null;
    if (innings.inningsNumber === 2) {
      const inn1 = await Innings.findOne({ match: match._id, inningsNumber: 1 });
      firstInningsTotal = inn1 ? inn1.totalRuns : null;
    }
    const targetChased =
      firstInningsTotal !== null && innings.totalRuns > firstInningsTotal;
    const inningsEnded =
      innings.wickets >= 10 ||
      innings.legalBalls >= maxLegalBalls ||
      targetChased;

    if (inningsEnded) {
      innings.inningsStatus = 'COMPLETED';
    }
    await innings.save();

    const ballPlain =
      typeof createdBall.toObject === 'function'
        ? createdBall.toObject()
        : { ...createdBall };
    const compact = (p) =>
      p ? { _id: String(p._id), fullName: p.fullName, shortName: p.shortName } : null;

    await enqueueOutboxEvent({
      matchId: match._id,
      sequenceNumber,
      eventType: WS_SERVER_EVENT_TYPES.BALL_RECORDED,
      payload: {
        inningsId: String(innings._id),
        ball: {
          ...ballPlain,
          seq: sequenceNumber,
          striker: compact(striker),
          nonStriker: compact(nonStriker),
          bowler: compact(bowler),
        },
        summary: formatInningsPayload(innings),
        scorecard,
      },
    });

    await handleDeliveryPredictionLifecycle({
      match: updatedMatch,
      innings,
      ballOverIndex: evaluation.overNumber,
      overCompleted: evaluation.overCompleted,
    }).catch(() => {});

    invalidateLeaderboardsAfterSettlement({ matchId: match._id });
    aiCacheService.invalidateMatch(match._id);

    if (inningsEnded) {
      generateMatchSummary({
        matchId: String(match._id),
        summaryType: 'INNINGS_BREAK',
      }).catch(() => {});

      if (innings.inningsNumber === 1) {
        const nextMatchState = await Match.findOneAndUpdate(
          { _id: match._id },
          { $inc: { nextSequenceNumber: 1 }, $set: { currentInnings: 2 } },
          { new: true }
        );
        const inn2 = await Innings.create({
          match: match._id,
          inningsNumber: 2,
          battingTeam: match.teamB,
          bowlingTeam: match.teamA,
          currentStriker: teamBPlayers[0]._id,
          currentNonStriker: teamBPlayers[1]._id,
          currentBowler: teamAPlayers[teamAPlayers.length - 1]._id,
          inningsStatus: 'IN_PROGRESS',
        });
        await enqueueOutboxEvent({
          matchId: match._id,
          sequenceNumber: nextMatchState.nextSequenceNumber,
          eventType: WS_SERVER_EVENT_TYPES.INNINGS_STARTED,
          payload: { innings: formatInningsPayload(inn2) },
        });
      } else {
        // Loop forever: clean old cycle balls/innings while retaining Match.nextSequenceNumber
        await Ball.deleteMany({ match: match._id });
        await PredictionRound.deleteMany({ match: match._id });
        await Innings.deleteMany({ match: match._id });
        match.currentInnings = 1;
        match.resultDescription = 'Previous simulated T20 finished — new match cycle started';
        await match.save();
        await Innings.create({
          match: match._id,
          inningsNumber: 1,
          battingTeam: match.teamA,
          bowlingTeam: match.teamB,
          currentStriker: teamAPlayers[0]._id,
          currentNonStriker: teamAPlayers[1]._id,
          currentBowler: teamBPlayers[teamBPlayers.length - 1]._id,
          inningsStatus: 'IN_PROGRESS',
        });
      }
    }

    notifyOutboxCommitted();
    scheduleBallCommentaryJob({
      matchId: match._id,
      inningsId: innings._id,
      ballId: createdBall._id,
      sequenceNumber,
    });

    return {
      matchId: 'demo',
      resolvedMatchId: String(match._id),
      seq: sequenceNumber,
      ball: createdBall,
      innings: formatInningsPayload(innings),
      scorecard,
    };
  })();

  try {
    return await simInFlight;
  } finally {
    simInFlight = null;
  }
}

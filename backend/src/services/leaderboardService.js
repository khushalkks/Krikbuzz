import mongoose from 'mongoose';
import { LEADERBOARD_CONFIG } from '../constants/appConstants.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { Match } from '../models/Match.js';
import { Prediction } from '../models/Prediction.js';
import { Tournament } from '../models/Tournament.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { leaderboardCache } from '../utils/leaderboardCache.js';
import { resolveMatchObjectId } from '../utils/matchResolver.js';
import { assertValidObjectId } from '../utils/objectId.js';
import {
  getUserAchievementsProfile,
} from './achievementService.js';

function logLeaderboard(event, details = {}) {
  if (process.env.NODE_ENV === 'test') return;
  console.info(
    JSON.stringify({
      scope: 'leaderboard',
      event,
      timestamp: new Date().toISOString(),
      ...details,
    })
  );
}

/**
 * Computes UTC week bounds (Monday 00:00:00.000Z -> next Monday 00:00:00.000Z).
 */
export function getUtcWeekWindow(weekOffset = 0, referenceDate = new Date()) {
  const utcDay = referenceDate.getUTCDay(); // 0=Sun, 1=Mon, ...
  const diffToMonday = utcDay === 0 ? 6 : utcDay - 1;
  const startOfCurrentWeek = Date.UTC(
    referenceDate.getUTCFullYear(),
    referenceDate.getUTCMonth(),
    referenceDate.getUTCDate() - diffToMonday,
    0,
    0,
    0,
    0
  );
  const offsetMs = Number(weekOffset || 0) * 7 * 24 * 60 * 60 * 1000;
  const startMs = startOfCurrentWeek - offsetMs;
  const endMs = startMs + 7 * 24 * 60 * 60 * 1000;
  return {
    start: new Date(startMs),
    end: new Date(endMs),
  };
}

/**
 * Computes UTC calendar month bounds (1st 00:00:00.000Z -> next month 1st 00:00:00.000Z).
 */
export function getUtcMonthWindow(monthOffset = 0, referenceDate = new Date()) {
  const year = referenceDate.getUTCFullYear();
  const month = referenceDate.getUTCMonth() - Number(monthOffset || 0);
  const start = new Date(Date.UTC(year, month, 1, 0, 0, 0, 0));
  const end = new Date(Date.UTC(year, month + 1, 1, 0, 0, 0, 0));
  return { start, end };
}

export function calculateAccuracyPercentage(correctPredictions, settledPredictions) {
  const settled = Number(settledPredictions) || 0;
  const correct = Number(correctPredictions) || 0;
  if (settled <= 0) return 0;
  return Number(((correct / settled) * 100).toFixed(2));
}

function getEarlierPointsMs(entry) {
  if (!entry.earlierPointsAt) return Number.MAX_SAFE_INTEGER;
  const t = new Date(entry.earlierPointsAt).getTime();
  return Number.isNaN(t) ? Number.MAX_SAFE_INTEGER : t;
}

/**
 * Deterministic competition ranking (1, 2, 2, 4):
 * 1. Higher total points
 * 2. Higher accuracy percentage
 * 3. Higher correct predictions
 * 4. Earlier achievement timestamp of the points total
 */
export function assignCompetitionRanks(entries = []) {
  const normalized = entries.map((e) => {
    const settled = Number(e.settledPredictions) || 0;
    const correct = Number(e.correctPredictions) || 0;
    const points = Number(e.points) || 0;
    const accuracyPercentage =
      e.accuracyPercentage !== undefined
        ? Number(e.accuracyPercentage)
        : calculateAccuracyPercentage(correct, settled);

    return {
      ...e,
      points,
      correctPredictions: correct,
      settledPredictions: settled,
      accuracyPercentage,
      earlierMs: getEarlierPointsMs(e),
    };
  });

  normalized.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.accuracyPercentage !== a.accuracyPercentage) {
      return b.accuracyPercentage - a.accuracyPercentage;
    }
    if (b.correctPredictions !== a.correctPredictions) {
      return b.correctPredictions - a.correctPredictions;
    }
    if (a.earlierMs !== b.earlierMs) return a.earlierMs - b.earlierMs;
    return String(a.userId).localeCompare(String(b.userId));
  });

  let currentRank = 1;
  return normalized.map((entry, idx) => {
    if (idx > 0) {
      const prev = normalized[idx - 1];
      const identicalMetrics =
        prev.points === entry.points &&
        prev.accuracyPercentage === entry.accuracyPercentage &&
        prev.correctPredictions === entry.correctPredictions &&
        prev.earlierMs === entry.earlierMs;

      if (!identicalMetrics) {
        currentRank = idx + 1;
      }
    }

    const { earlierMs: _omitted, ...publicRest } = entry;
    return {
      rank: currentRank,
      ...publicRest,
    };
  });
}

function formatSafeUserEntry(userDoc, overrideMetrics = null) {
  const obj =
    typeof userDoc.toObject === 'function' ? userDoc.toObject() : { ...userDoc };
  const userId = String(obj._id || obj.userId);
  const settledPredictions = overrideMetrics
    ? overrideMetrics.settledPredictions
    : Number(obj.settledPredictions) || 0;
  const correctPredictions = overrideMetrics
    ? overrideMetrics.correctPredictions
    : Number(obj.correctPredictions) || 0;
  const points = overrideMetrics
    ? overrideMetrics.points
    : Number(obj.points) || 0;

  return {
    userId,
    username: obj.username || '',
    displayName: obj.name || obj.username || 'Predictor',
    avatar: obj.avatar || '',
    favoriteTeam: obj.favoriteTeam || '',
    points,
    totalPredictions: overrideMetrics
      ? overrideMetrics.totalPredictions
      : Number(obj.totalPredictions) || 0,
    correctPredictions,
    settledPredictions,
    accuracyPercentage: calculateAccuracyPercentage(
      correctPredictions,
      settledPredictions
    ),
    currentStreak: Number(obj.predictionStreak) || 0,
    longestStreak: Number(obj.longestPredictionStreak) || 0,
    achievementsCount: Number(obj.achievementsCount) || 0,
    earlierPointsAt: overrideMetrics
      ? overrideMetrics.earlierPointsAt
      : obj.lastPointsEarnedAt || null,
  };
}

function buildPaginatedLeaderboardPayload({
  rankedEntries,
  page = 1,
  limit = LEADERBOARD_CONFIG.DEFAULT_LIMIT,
  currentUserId = null,
  meta = {},
}) {
  const total = rankedEntries.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const skip = (page - 1) * limit;
  const entries = rankedEntries.slice(skip, skip + limit);
  const podium = rankedEntries.slice(0, 3);
  const myEntry = currentUserId
    ? rankedEntries.find((e) => e.userId === String(currentUserId)) || null
    : null;

  return {
    entries,
    podium,
    myEntry,
    pagination: {
      page,
      limit,
      total,
      totalPages,
      hasNextPage: page < totalPages,
      hasPrevPage: page > 1,
    },
    ...meta,
  };
}

function isLiveMongoConnected() {
  return Boolean(
    mongoose.connection.client && mongoose.connection.readyState === 1
  );
}

/**
 * Computes full global rankings using MongoDB aggregation when connected,
 * or safe projected queries in isolated test harnesses.
 */
async function computeGlobalRankedEntries() {
  if (isLiveMongoConnected() && typeof User.aggregate === 'function') {
    const docs = await User.aggregate([
      {
        $project: {
          name: 1,
          username: 1,
          avatar: 1,
          favoriteTeam: 1,
          points: { $ifNull: ['$points', 0] },
          totalPredictions: { $ifNull: ['$totalPredictions', 0] },
          correctPredictions: { $ifNull: ['$correctPredictions', 0] },
          settledPredictions: { $ifNull: ['$settledPredictions', 0] },
          predictionStreak: { $ifNull: ['$predictionStreak', 0] },
          longestPredictionStreak: { $ifNull: ['$longestPredictionStreak', 0] },
          achievementsCount: { $ifNull: ['$achievementsCount', 0] },
          lastPointsEarnedAt: 1,
        },
      },
    ]);
    return assignCompetitionRanks(docs.map((d) => formatSafeUserEntry(d)));
  }

  const users = await User.find({}).select(
    'name username avatar favoriteTeam points totalPredictions correctPredictions settledPredictions predictionStreak longestPredictionStreak achievementsCount lastPointsEarnedAt'
  );
  return assignCompetitionRanks(users.map((u) => formatSafeUserEntry(u)));
}

/**
 * Aggregates finalized non-void predictions (`WON`, `LOST`) for period / match / tournament scopes.
 */
async function computeScopedPredictionRankedEntries({
  matchIds = null,
  matchId = null,
  settledStart = null,
  settledEnd = null,
} = {}) {
  let rows = [];

  if (isLiveMongoConnected() && typeof Prediction.aggregate === 'function') {
    const matchFilter = {
      status: { $in: ['WON', 'LOST'] },
    };
    if (matchId) {
      matchFilter.match = new mongoose.Types.ObjectId(String(matchId));
    } else if (Array.isArray(matchIds)) {
      if (matchIds.length === 0) return [];
      matchFilter.match = {
        $in: matchIds.map((id) => new mongoose.Types.ObjectId(String(id))),
      };
    }
    if (settledStart && settledEnd) {
      matchFilter.settledAt = { $gte: settledStart, $lt: settledEnd };
    }

    rows = await Prediction.aggregate([
      { $match: matchFilter },
      {
        $group: {
          _id: '$user',
          points: { $sum: '$pointsAwarded' },
          settledPredictions: { $sum: 1 },
          correctPredictions: {
            $sum: { $cond: [{ $eq: ['$status', 'WON'] }, 1, 0] },
          },
          lastWonAt: {
            $max: { $cond: [{ $eq: ['$status', 'WON'] }, '$settledAt', null] },
          },
          firstSettledAt: { $min: '$settledAt' },
        },
      },
    ]);
  } else {
    const query = { status: { $in: ['WON', 'LOST'] } };
    if (matchId) query.match = matchId;
    else if (Array.isArray(matchIds)) {
      if (matchIds.length === 0) return [];
      query.match = { $in: matchIds };
    }

    const preds = await Prediction.find(query);
    const byUser = new Map();

    for (const pred of preds) {
      if (settledStart && settledEnd) {
        const st = pred.settledAt ? new Date(pred.settledAt).getTime() : 0;
        if (st < settledStart.getTime() || st >= settledEnd.getTime()) {
          continue;
        }
      }

      const uid = String(pred.user?._id || pred.user);
      if (!byUser.has(uid)) {
        byUser.set(uid, {
          _id: uid,
          points: 0,
          settledPredictions: 0,
          correctPredictions: 0,
          lastWonAt: null,
          firstSettledAt: pred.settledAt || pred.createdAt,
        });
      }
      const bucket = byUser.get(uid);
      bucket.points += Number(pred.pointsAwarded) || 0;
      bucket.settledPredictions += 1;
      if (pred.status === 'WON') {
        bucket.correctPredictions += 1;
        const wonTs = new Date(pred.settledAt || pred.createdAt).getTime();
        if (!bucket.lastWonAt || wonTs > new Date(bucket.lastWonAt).getTime()) {
          bucket.lastWonAt = pred.settledAt || pred.createdAt;
        }
      }
    }
    rows = Array.from(byUser.values());
  }

  if (rows.length === 0) return [];

  const userIds = rows.map((r) => String(r._id));
  const users = await User.find({ _id: { $in: userIds } }).select(
    'name username avatar favoriteTeam predictionStreak longestPredictionStreak achievementsCount'
  );
  const usersById = new Map(users.map((u) => [String(u._id), u]));

  const entries = rows
    .map((row) => {
      const userDoc = usersById.get(String(row._id));
      if (!userDoc) return null;
      return formatSafeUserEntry(userDoc, {
        points: row.points,
        totalPredictions: row.settledPredictions,
        correctPredictions: row.correctPredictions,
        settledPredictions: row.settledPredictions,
        earlierPointsAt: row.lastWonAt || row.firstSettledAt || null,
      });
    })
    .filter(Boolean);

  return assignCompetitionRanks(entries);
}

export async function getGlobalLeaderboard({
  page = 1,
  limit = LEADERBOARD_CONFIG.DEFAULT_LIMIT,
  currentUserId = null,
} = {}) {
  const cacheKey = 'global:all';
  let ranked = leaderboardCache.get(cacheKey);
  if (!ranked) {
    ranked = await computeGlobalRankedEntries();
    leaderboardCache.set(cacheKey, ranked);
    logLeaderboard('cache_populate', { category: 'global', count: ranked.length });
  }

  return buildPaginatedLeaderboardPayload({
    rankedEntries: ranked,
    page,
    limit,
    currentUserId,
    meta: { category: 'GLOBAL' },
  });
}

export async function getWeeklyLeaderboard({
  page = 1,
  limit = LEADERBOARD_CONFIG.DEFAULT_LIMIT,
  weekOffset = 0,
  currentUserId = null,
} = {}) {
  const window = getUtcWeekWindow(weekOffset);
  const cacheKey = `weekly:${window.start.toISOString()}`;
  let ranked = leaderboardCache.get(cacheKey);
  if (!ranked) {
    ranked = await computeScopedPredictionRankedEntries({
      settledStart: window.start,
      settledEnd: window.end,
    });
    leaderboardCache.set(cacheKey, ranked);
    logLeaderboard('cache_populate', { category: 'weekly', count: ranked.length });
  }

  return buildPaginatedLeaderboardPayload({
    rankedEntries: ranked,
    page,
    limit,
    currentUserId,
    meta: {
      category: 'WEEKLY',
      windowStart: window.start.toISOString(),
      windowEnd: window.end.toISOString(),
      weekOffset,
    },
  });
}

export async function getMonthlyLeaderboard({
  page = 1,
  limit = LEADERBOARD_CONFIG.DEFAULT_LIMIT,
  monthOffset = 0,
  currentUserId = null,
} = {}) {
  const window = getUtcMonthWindow(monthOffset);
  const cacheKey = `monthly:${window.start.toISOString()}`;
  let ranked = leaderboardCache.get(cacheKey);
  if (!ranked) {
    ranked = await computeScopedPredictionRankedEntries({
      settledStart: window.start,
      settledEnd: window.end,
    });
    leaderboardCache.set(cacheKey, ranked);
    logLeaderboard('cache_populate', { category: 'monthly', count: ranked.length });
  }

  return buildPaginatedLeaderboardPayload({
    rankedEntries: ranked,
    page,
    limit,
    currentUserId,
    meta: {
      category: 'MONTHLY',
      windowStart: window.start.toISOString(),
      windowEnd: window.end.toISOString(),
      monthOffset,
    },
  });
}

export async function getTournamentLeaderboard(
  tournamentId,
  {
    page = 1,
    limit = LEADERBOARD_CONFIG.DEFAULT_LIMIT,
    currentUserId = null,
  } = {}
) {
  assertValidObjectId(tournamentId, 'tournamentId');
  const tournament = await Tournament.findById(tournamentId).populate(
    'teams',
    'name shortName'
  );
  if (!tournament) {
    throw new ApiError('Tournament not found', HTTP_STATUS.NOT_FOUND);
  }

  const cacheKey = `tournament:${tournamentId}`;
  let ranked = leaderboardCache.get(cacheKey);
  if (!ranked) {
    const tournamentMatches = await Match.find({ tournament: tournamentId }).select(
      '_id'
    );
    const matchIds = tournamentMatches.map((m) => String(m._id));
    ranked = await computeScopedPredictionRankedEntries({ matchIds });
    leaderboardCache.set(cacheKey, ranked);
  }

  return buildPaginatedLeaderboardPayload({
    rankedEntries: ranked,
    page,
    limit,
    currentUserId,
    meta: {
      category: 'TOURNAMENT',
      tournament,
    },
  });
}

export async function getMatchLeaderboard(
  matchId,
  {
    page = 1,
    limit = LEADERBOARD_CONFIG.DEFAULT_LIMIT,
    currentUserId = null,
  } = {}
) {
  const resolvedMatchId = await resolveMatchObjectId(matchId, 'matchId');
  const match = await Match.findById(resolvedMatchId)
    .populate('teamA', 'name shortName')
    .populate('teamB', 'name shortName');
  if (!match) {
    throw new ApiError('Match not found', HTTP_STATUS.NOT_FOUND);
  }

  const cacheKey = `match:${resolvedMatchId}`;
  let ranked = leaderboardCache.get(cacheKey);
  if (!ranked) {
    ranked = await computeScopedPredictionRankedEntries({ matchId: resolvedMatchId });
    leaderboardCache.set(cacheKey, ranked);
  }

  return buildPaginatedLeaderboardPayload({
    rankedEntries: ranked,
    page,
    limit,
    currentUserId,
    meta: {
      category: 'MATCH',
      match,
    },
  });
}

export async function getUserAllRanks(userId) {
  const [globalBoard, weeklyBoard, monthlyBoard] = await Promise.all([
    getGlobalLeaderboard({ page: 1, limit: 1, currentUserId: userId }),
    getWeeklyLeaderboard({ page: 1, limit: 1, currentUserId: userId }),
    getMonthlyLeaderboard({ page: 1, limit: 1, currentUserId: userId }),
  ]);

  return {
    globalRank: globalBoard.myEntry?.rank ?? null,
    weeklyRank: weeklyBoard.myEntry?.rank ?? null,
    monthlyRank: monthlyBoard.myEntry?.rank ?? null,
    weeklyPoints: weeklyBoard.myEntry?.points ?? 0,
    monthlyPoints: monthlyBoard.myEntry?.points ?? 0,
  };
}

export async function getUserLeaderboardProfile(userId) {
  assertValidObjectId(userId, 'userId');
  const user = await User.findById(userId).select(
    'name username avatar favoriteTeam points totalPredictions correctPredictions settledPredictions predictionStreak longestPredictionStreak achievementsCount lastPointsEarnedAt'
  );
  if (!user) {
    throw new ApiError('User not found', HTTP_STATUS.NOT_FOUND);
  }

  const [ranks, achievementData, recentPredictions] = await Promise.all([
    getUserAllRanks(userId),
    getUserAchievementsProfile(userId),
    Prediction.find({ user: userId })
      .populate(
        'round',
        'overNumber question status actualRuns actualBucket targetTeamName'
      )
      .populate('match', 'title shortTitle format status')
      .sort({ createdAt: -1 })
      .limit(15),
  ]);

  const entry = formatSafeUserEntry(user);
  const incorrectPredictions = Math.max(
    0,
    entry.settledPredictions - entry.correctPredictions
  );

  return {
    user: {
      ...entry,
      incorrectPredictions,
      ...ranks,
    },
    achievements: achievementData,
    recentPerformance: recentPredictions,
  };
}

export function invalidateLeaderboardsAfterSettlement({
  matchId = null,
  tournamentId = null,
} = {}) {
  leaderboardCache.invalidateByPrefix('global:');
  leaderboardCache.invalidateByPrefix('weekly:');
  leaderboardCache.invalidateByPrefix('monthly:');
  if (matchId) {
    leaderboardCache.invalidateByPrefix(`match:${String(matchId)}`);
  } else {
    leaderboardCache.invalidateByPrefix('match:');
  }
  if (tournamentId) {
    leaderboardCache.invalidateByPrefix(`tournament:${String(tournamentId)}`);
  } else {
    leaderboardCache.invalidateByPrefix('tournament:');
  }
}

export { computeGlobalRankedEntries };

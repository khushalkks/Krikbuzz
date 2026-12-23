import {
  INITIAL_ACHIEVEMENTS,
  WS_SERVER_EVENT_TYPES,
} from '../constants/appConstants.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { Achievement } from '../models/Achievement.js';
import { Match } from '../models/Match.js';
import { Prediction } from '../models/Prediction.js';
import { User } from '../models/User.js';
import { UserAchievement } from '../models/UserAchievement.js';
import { ApiError } from '../utils/ApiError.js';
import { assertValidObjectId } from '../utils/objectId.js';
import { enqueueOutboxEvent } from '../utils/outboxHelper.js';

export async function ensureDefaultAchievements(session = null) {
  const existing = await Achievement.find({});
  const existingByCode = new Set(existing.map((a) => String(a.code)));
  const missing = INITIAL_ACHIEVEMENTS.filter(
    (item) => !existingByCode.has(item.code)
  );

  if (missing.length > 0) {
    for (const def of missing) {
      try {
        await Achievement.create(
          [
            {
              ...def,
              isActive: true,
            },
          ],
          session ? { session } : undefined
        );
      } catch (err) {
        if (err?.code !== 11000) throw err;
      }
    }
  }

  return Achievement.find({ isActive: true }).sort({ createdAt: 1 });
}

export async function getAchievementCatalogue() {
  return ensureDefaultAchievements();
}

export async function createAdminAchievement(payload) {
  const dup = await Achievement.findOne({ code: payload.code.toUpperCase() });
  if (dup) {
    throw new ApiError(
      `Achievement with code ${payload.code} already exists`,
      HTTP_STATUS.CONFLICT
    );
  }
  return Achievement.create({
    ...payload,
    code: payload.code.toUpperCase(),
  });
}

export async function updateAdminAchievement(achievementId, payload) {
  assertValidObjectId(achievementId, 'achievementId');
  const ach = await Achievement.findById(achievementId);
  if (!ach) {
    throw new ApiError('Achievement not found', HTTP_STATUS.NOT_FOUND);
  }
  for (const key of [
    'title',
    'description',
    'category',
    'icon',
    'rarity',
    'conditionConfig',
    'isActive',
  ]) {
    if (payload[key] !== undefined) {
      ach[key] = payload[key];
    }
  }
  await ach.save();
  return ach;
}

export async function getUserAchievementsProfile(userId) {
  assertValidObjectId(userId, 'userId');
  const catalogue = await ensureDefaultAchievements();

  const unlockedDocs = await UserAchievement.find({ user: userId })
    .populate('achievement')
    .sort({ unlockedAt: -1 });

  const unlockedMap = new Map();
  for (const entry of unlockedDocs) {
    const ach = entry.achievement;
    const achId = ach?._id ? String(ach._id) : String(entry.achievement);
    unlockedMap.set(achId, entry);
  }

  const achievements = catalogue.map((ach) => {
    const unlockedEntry = unlockedMap.get(String(ach._id));
    const obj = typeof ach.toObject === 'function' ? ach.toObject() : { ...ach };
    return {
      id: String(obj._id),
      code: obj.code,
      title: obj.title,
      description: obj.description,
      category: obj.category,
      icon: obj.icon,
      rarity: obj.rarity,
      conditionConfig: obj.conditionConfig,
      unlocked: Boolean(unlockedEntry),
      unlockedAt: unlockedEntry?.unlockedAt || null,
      metadata: unlockedEntry?.metadata || null,
    };
  });

  return {
    unlockedCount: unlockedMap.size,
    totalCount: achievements.length,
    achievements,
  };
}

function checkAchievementCondition(ach, context) {
  const cfg = ach.conditionConfig || {};
  const metric = cfg.metric;
  const threshold = Number(cfg.threshold);

  switch (metric) {
    case 'settledPredictions':
      return (context.settledPredictions || 0) >= threshold;
    case 'correctPredictions':
      return (context.correctPredictions || 0) >= threshold;
    case 'accuracyPercentage': {
      const minSettled = Number(cfg.minSettled) || 0;
      return (
        (context.settledPredictions || 0) >= minSettled &&
        (context.accuracyPercentage || 0) >= threshold
      );
    }
    case 'longestPredictionStreak':
      return (
        Math.max(
          context.longestPredictionStreak || 0,
          context.predictionStreak || 0
        ) >= threshold
      );
    case 'globalRank':
      return (
        context.globalRank !== null &&
        context.globalRank !== undefined &&
        (context.settledPredictions || 0) > 0 &&
        context.globalRank <= threshold
      );
    case 'tournamentRank':
      return (
        context.tournamentCompleted === true &&
        context.tournamentRank !== null &&
        context.tournamentRank !== undefined &&
        context.tournamentRank <= threshold
      );
    default:
      return false;
  }
}

/**
 * Evaluates achievement eligibility for affected users cleanly and idempotently.
 * Unlocks each achievement once and stores permanent unlock history in UserAchievement.
 */
export async function evaluateAchievementsForUsers({
  userIds = [],
  globalRanksByUserId = new Map(),
  tournamentRanksByUserId = new Map(),
  tournamentCompleted = false,
  tournamentId = null,
  matchId = null,
  session = null,
} = {}) {
  const uniqueIds = Array.from(new Set(userIds.map(String).filter(Boolean)));
  if (!uniqueIds.length) return [];

  const catalogue = await ensureDefaultAchievements(session);
  const newlyUnlocked = [];

  for (const userId of uniqueIds) {
    const userQuery = User.findById(userId);
    if (session && typeof userQuery.session === 'function') {
      userQuery.session(session);
    }
    const user = await userQuery;
    if (!user) continue;

    // Fallback check from finalized predictions if cached counters lag
    let settledPredictions = Number(user.settledPredictions) || 0;
    let correctPredictions = Number(user.correctPredictions) || 0;
    if (settledPredictions === 0) {
      const predsQuery = Prediction.find({
        user: userId,
        status: { $in: ['WON', 'LOST'] },
      });
      if (session && typeof predsQuery.session === 'function') {
        predsQuery.session(session);
      }
      const finalized = await predsQuery;
      settledPredictions = finalized.length;
      correctPredictions = finalized.filter((p) => p.status === 'WON').length;
    }

    const accuracyPercentage =
      settledPredictions > 0
        ? Number(((correctPredictions / settledPredictions) * 100).toFixed(2))
        : 0;

    const context = {
      settledPredictions,
      correctPredictions,
      accuracyPercentage,
      longestPredictionStreak: Number(user.longestPredictionStreak) || 0,
      predictionStreak: Number(user.predictionStreak) || 0,
      globalRank: globalRanksByUserId.get(userId) ?? null,
      tournamentRank: tournamentRanksByUserId.get(userId) ?? null,
      tournamentCompleted,
    };

    const existingQuery = UserAchievement.find({ user: userId });
    if (session && typeof existingQuery.session === 'function') {
      existingQuery.session(session);
    }
    const existingEntries = await existingQuery;
    const unlockedAchIds = new Set(
      existingEntries.map((e) => String(e.achievement))
    );

    let unlockedAdded = 0;

    for (const ach of catalogue) {
      if (unlockedAchIds.has(String(ach._id))) continue;
      if (!checkAchievementCondition(ach, context)) continue;

      const unlockedAt = new Date();
      try {
        const [created] = await UserAchievement.create(
          [
            {
              user: userId,
              achievement: ach._id,
              unlockedAt,
              metadata: {
                code: ach.code,
                ...(matchId ? { matchId: String(matchId) } : {}),
                ...(tournamentId ? { tournamentId: String(tournamentId) } : {}),
              },
            },
          ],
          session ? { session } : undefined
        );
        unlockedAdded += 1;
        const unlockedEvent = {
          id: String(created._id),
          userId,
          username: user.username || user.name || 'Predictor',
          achievementId: String(ach._id),
          code: ach.code,
          title: ach.title,
          description: ach.description,
          rarity: ach.rarity,
          icon: ach.icon,
          unlockedAt: unlockedAt.toISOString(),
        };
        newlyUnlocked.push(unlockedEvent);

        if (matchId) {
          const updatedMatch = await Match.findOneAndUpdate(
            { _id: matchId },
            { $inc: { nextSequenceNumber: 1 } },
            { new: true, ...(session ? { session } : {}) }
          );
          if (updatedMatch) {
            await enqueueOutboxEvent({
              matchId,
              sequenceNumber: updatedMatch.nextSequenceNumber,
              eventType: WS_SERVER_EVENT_TYPES.ACHIEVEMENT_UNLOCKED,
              payload: unlockedEvent,
              session,
            });
          }
        }
      } catch (err) {
        if (err?.code !== 11000) throw err;
      }
    }

    const totalUnlocked = unlockedAchIds.size + unlockedAdded;
    if (user.achievementsCount !== totalUnlocked) {
      user.achievementsCount = totalUnlocked;
      await user.save(session ? { session } : undefined);
    }
  }

  return newlyUnlocked;
}

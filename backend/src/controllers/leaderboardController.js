import { HTTP_STATUS } from '../constants/httpStatus.js';
import {
  createAdminAchievement,
  getAchievementCatalogue,
  getUserAchievementsProfile,
  updateAdminAchievement,
} from '../services/achievementService.js';
import {
  getGlobalLeaderboard,
  getMatchLeaderboard,
  getMonthlyLeaderboard,
  getTournamentLeaderboard,
  getUserAllRanks,
  getUserLeaderboardProfile,
  getWeeklyLeaderboard,
} from '../services/leaderboardService.js';
import { getUserPredictionHistory } from '../services/predictionService.js';
import {
  createTournament,
  getTournamentById,
  listTournaments,
  updateTournament,
} from '../services/tournamentService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getGlobalLeaderboardHandler = asyncHandler(async (req, res) => {
  const query = req.validatedQuery || req.query;
  const result = await getGlobalLeaderboard({
    page: Number(query.page) || 1,
    limit: Number(query.limit) || 100,
    currentUserId: req.user?.id || null,
  });
  res.status(HTTP_STATUS.OK).json({ success: true, ...result });
});

export const getWeeklyLeaderboardHandler = asyncHandler(async (req, res) => {
  const query = req.validatedQuery || req.query;
  const result = await getWeeklyLeaderboard({
    page: Number(query.page) || 1,
    limit: Number(query.limit) || 100,
    weekOffset: Number(query.weekOffset) || 0,
    currentUserId: req.user?.id || null,
  });
  res.status(HTTP_STATUS.OK).json({ success: true, ...result });
});

export const getMonthlyLeaderboardHandler = asyncHandler(async (req, res) => {
  const query = req.validatedQuery || req.query;
  const result = await getMonthlyLeaderboard({
    page: Number(query.page) || 1,
    limit: Number(query.limit) || 100,
    monthOffset: Number(query.monthOffset) || 0,
    currentUserId: req.user?.id || null,
  });
  res.status(HTTP_STATUS.OK).json({ success: true, ...result });
});

export const getTournamentLeaderboardHandler = asyncHandler(
  async (req, res) => {
    const query = req.validatedQuery || req.query;
    const result = await getTournamentLeaderboard(req.params.tournamentId, {
      page: Number(query.page) || 1,
      limit: Number(query.limit) || 100,
      currentUserId: req.user?.id || null,
    });
    res.status(HTTP_STATUS.OK).json({ success: true, ...result });
  }
);

export const getMatchLeaderboardHandler = asyncHandler(async (req, res) => {
  const query = req.validatedQuery || req.query;
  const result = await getMatchLeaderboard(req.params.matchId, {
    page: Number(query.page) || 1,
    limit: Number(query.limit) || 100,
    currentUserId: req.user?.id || null,
  });
  res.status(HTTP_STATUS.OK).json({ success: true, ...result });
});

export const getUserLeaderboardProfileHandler = asyncHandler(
  async (req, res) => {
    const profile = await getUserLeaderboardProfile(req.params.userId);
    res.status(HTTP_STATUS.OK).json({ success: true, ...profile });
  }
);

export const getMyLeaderboardProfileHandler = asyncHandler(async (req, res) => {
  const profile = await getUserLeaderboardProfile(req.user.id);
  res.status(HTTP_STATUS.OK).json({ success: true, ...profile });
});

export const getMyAchievementsHandler = asyncHandler(async (req, res) => {
  const data = await getUserAchievementsProfile(req.user.id);
  res.status(HTTP_STATUS.OK).json({ success: true, ...data });
});

export const getMyLeaderboardHistoryHandler = asyncHandler(async (req, res) => {
  const query = req.validatedQuery || req.query;
  const data = await getUserPredictionHistory(req.user.id, {
    page: Number(query.page) || 1,
    limit: Number(query.limit) || 20,
  });
  res.status(HTTP_STATUS.OK).json({ success: true, ...data });
});

export const getMyLeaderboardRanksHandler = asyncHandler(async (req, res) => {
  const ranks = await getUserAllRanks(req.user.id);
  res.status(HTTP_STATUS.OK).json({ success: true, ranks });
});

export const getAchievementsCatalogueHandler = asyncHandler(
  async (_req, res) => {
    const achievements = await getAchievementCatalogue();
    res.status(HTTP_STATUS.OK).json({ success: true, achievements });
  }
);

export const getTournamentsHandler = asyncHandler(async (req, res) => {
  const tournaments = await listTournaments({ status: req.query.status });
  res.status(HTTP_STATUS.OK).json({ success: true, tournaments });
});

export const getTournamentHandler = asyncHandler(async (req, res) => {
  const tournament = await getTournamentById(req.params.tournamentId);
  res.status(HTTP_STATUS.OK).json({ success: true, tournament });
});

export const postAdminTournamentHandler = asyncHandler(async (req, res) => {
  const tournament = await createTournament(req.body);
  res.status(HTTP_STATUS.CREATED).json({ success: true, tournament });
});

export const patchAdminTournamentHandler = asyncHandler(async (req, res) => {
  const tournament = await updateTournament(req.params.tournamentId, req.body);
  res.status(HTTP_STATUS.OK).json({ success: true, tournament });
});

export const postAdminAchievementHandler = asyncHandler(async (req, res) => {
  const achievement = await createAdminAchievement(req.body);
  res.status(HTTP_STATUS.CREATED).json({ success: true, achievement });
});

export const patchAdminAchievementHandler = asyncHandler(async (req, res) => {
  const achievement = await updateAdminAchievement(
    req.params.achievementId,
    req.body
  );
  res.status(HTTP_STATUS.OK).json({ success: true, achievement });
});

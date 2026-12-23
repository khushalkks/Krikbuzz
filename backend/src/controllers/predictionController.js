import { HTTP_STATUS } from '../constants/httpStatus.js';
import {
  cancelAdminPredictionRound,
  createAdminPredictionRound,
  getActiveRoundsForMatch,
  getPredictionRoundDetails,
  getUserPredictionForRound,
  getUserPredictionHistory,
  getUserPredictionStats,
  lockAdminPredictionRound,
  submitOrUpdatePrediction,
} from '../services/predictionService.js';
import { settleRoundById } from '../services/predictionSettlementService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getActiveMatchRoundsHandler = asyncHandler(async (req, res) => {
  const result = await getActiveRoundsForMatch(req.params.matchId);
  res.status(HTTP_STATUS.OK).json({
    success: true,
    match: result.match,
    rounds: result.rounds,
  });
});

export const getPredictionRoundHandler = asyncHandler(async (req, res) => {
  const round = await getPredictionRoundDetails(req.params.roundId);
  res.status(HTTP_STATUS.OK).json({
    success: true,
    round,
  });
});

export const getMyRoundPredictionHandler = asyncHandler(async (req, res) => {
  const result = await getUserPredictionForRound(
    req.params.roundId,
    req.user.id
  );
  res.status(HTTP_STATUS.OK).json({
    success: true,
    round: result.round,
    prediction: result.prediction,
  });
});

export const postSubmitPredictionHandler = asyncHandler(async (req, res) => {
  const result = await submitOrUpdatePrediction({
    roundId: req.params.roundId,
    userId: req.user.id,
    selectedBucket: req.body.selectedBucket,
    isEdit: false,
  });
  res.status(HTTP_STATUS.CREATED).json({
    success: true,
    message: 'Prediction submitted successfully',
    prediction: result.prediction,
    round: result.round,
  });
});

export const putUpdatePredictionHandler = asyncHandler(async (req, res) => {
  const result = await submitOrUpdatePrediction({
    roundId: req.params.roundId,
    userId: req.user.id,
    selectedBucket: req.body.selectedBucket,
    isEdit: true,
  });
  res.status(HTTP_STATUS.OK).json({
    success: true,
    message: result.isUpdate
      ? 'Prediction updated successfully'
      : 'Prediction submitted successfully',
    prediction: result.prediction,
    round: result.round,
  });
});

export const getMyPredictionHistoryHandler = asyncHandler(async (req, res) => {
  const result = await getUserPredictionHistory(
    req.user.id,
    req.validatedQuery || req.query
  );
  res.status(HTTP_STATUS.OK).json({
    success: true,
    predictions: result.predictions,
    pagination: result.pagination,
  });
});

export const getMyPredictionStatsHandler = asyncHandler(async (req, res) => {
  const stats = await getUserPredictionStats(req.user.id);
  res.status(HTTP_STATUS.OK).json({
    success: true,
    stats,
  });
});

export const postAdminCreateRoundHandler = asyncHandler(async (req, res) => {
  const round = await createAdminPredictionRound(req.body);
  res.status(HTTP_STATUS.CREATED).json({
    success: true,
    round,
  });
});

export const postAdminLockRoundHandler = asyncHandler(async (req, res) => {
  const round = await lockAdminPredictionRound(req.params.roundId);
  res.status(HTTP_STATUS.OK).json({
    success: true,
    round,
  });
});

export const postAdminSettleRoundHandler = asyncHandler(async (req, res) => {
  const result = await settleRoundById(req.params.roundId, {
    reason: req.body?.reason || 'Controlled administrative settlement',
  });
  res.status(HTTP_STATUS.OK).json({
    success: true,
    skipped: result.skipped,
    round: result.round,
    settlement: result.settlement,
  });
});

export const postAdminCancelRoundHandler = asyncHandler(async (req, res) => {
  const round = await cancelAdminPredictionRound(
    req.params.roundId,
    req.body?.reason
  );
  res.status(HTTP_STATUS.OK).json({
    success: true,
    round,
  });
});

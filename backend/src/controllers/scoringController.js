import { HTTP_STATUS } from '../constants/httpStatus.js';
import {
  getInningsScorecard,
  getInningsSummary,
  listInningsBalls,
  submitDelivery,
  undoLastDelivery,
} from '../services/scoringService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const postInningsBall = asyncHandler(async (req, res) => {
  const idempotencyKey =
    req.get('Idempotency-Key') || req.get('x-idempotency-key') || undefined;

  const result = await submitDelivery({
    matchId: req.params.matchId,
    inningsId: req.params.inningsId,
    payload: req.body,
    user: req.user,
    idempotencyKey,
  });

  res
    .status(result.deduplicated ? HTTP_STATUS.OK : HTTP_STATUS.CREATED)
    .json({
      success: true,
      deduplicated: result.deduplicated,
      ball: result.ball,
      summary: result.summary,
      scorecard: result.scorecard,
    });
});

export const postUndoLastBall = asyncHandler(async (req, res) => {
  const result = await undoLastDelivery({
    matchId: req.params.matchId,
    inningsId: req.params.inningsId,
    reason: req.body?.reason || 'Scorer undo last delivery',
    user: req.user,
  });

  res.status(HTTP_STATUS.OK).json({
    success: true,
    undoneBall: result.undoneBall,
    audit: result.audit,
    summary: result.summary,
    scorecard: result.scorecard,
  });
});

export const getInningsBallsHandler = asyncHandler(async (req, res) => {
  const result = await listInningsBalls({
    matchId: req.params.matchId,
    inningsId: req.params.inningsId,
    query: req.validatedQuery || req.query,
  });

  res.status(HTTP_STATUS.OK).json({
    success: true,
    balls: result.balls,
    pagination: result.pagination,
  });
});

export const getInningsScorecardHandler = asyncHandler(async (req, res) => {
  const result = await getInningsScorecard({
    matchId: req.params.matchId,
    inningsId: req.params.inningsId,
  });

  res.status(HTTP_STATUS.OK).json({
    success: true,
    match: result.match,
    innings: result.innings,
    scorecard: result.scorecard,
  });
});

export const getInningsSummaryHandler = asyncHandler(async (req, res) => {
  const result = await getInningsSummary({
    matchId: req.params.matchId,
    inningsId: req.params.inningsId,
  });

  res.status(HTTP_STATUS.OK).json({
    success: true,
    match: result.match,
    summary: result.summary,
  });
});

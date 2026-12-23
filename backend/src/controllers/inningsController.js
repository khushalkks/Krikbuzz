import { HTTP_STATUS } from '../constants/httpStatus.js';
import {
  createInnings,
  listInningsByMatch,
  updateInnings,
} from '../services/inningsService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getMatchInnings = asyncHandler(async (req, res) => {
  const innings = await listInningsByMatch(req.params.matchId);
  res.status(HTTP_STATUS.OK).json({
    success: true,
    count: innings.length,
    innings,
  });
});

export const createAdminInnings = asyncHandler(async (req, res) => {
  const innings = await createInnings(req.params.matchId, req.body);
  res.status(HTTP_STATUS.CREATED).json({
    success: true,
    message: 'Innings created successfully',
    innings,
  });
});

export const updateAdminInnings = asyncHandler(async (req, res) => {
  const innings = await updateInnings(req.params.inningsId, req.body);
  res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Innings updated successfully',
    innings,
  });
});

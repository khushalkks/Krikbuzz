import { HTTP_STATUS } from '../constants/httpStatus.js';
import {
  createPlayer,
  deletePlayer,
  getPlayerById,
  updatePlayer,
} from '../services/playerService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getPlayer = asyncHandler(async (req, res) => {
  const player = await getPlayerById(req.params.playerId);
  res.status(HTTP_STATUS.OK).json({
    success: true,
    player,
  });
});

export const createAdminPlayer = asyncHandler(async (req, res) => {
  const player = await createPlayer(req.body);
  res.status(HTTP_STATUS.CREATED).json({
    success: true,
    message: 'Player created successfully',
    player,
  });
});

export const updateAdminPlayer = asyncHandler(async (req, res) => {
  const player = await updatePlayer(req.params.playerId, req.body);
  res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Player updated successfully',
    player,
  });
});

export const deleteAdminPlayer = asyncHandler(async (req, res) => {
  const result = await deletePlayer(req.params.playerId);
  res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Player deleted successfully',
    ...result,
  });
});

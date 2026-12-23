import { HTTP_STATUS } from '../constants/httpStatus.js';
import { getUserProfile, updateUserProfile } from '../services/userService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getMyProfile = asyncHandler(async (req, res) => {
  const user = await getUserProfile(req.user.id);
  res.status(HTTP_STATUS.OK).json({
    success: true,
    user,
  });
});

export const updateMyProfile = asyncHandler(async (req, res) => {
  const user = await updateUserProfile(req.user.id, req.body);
  res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Profile updated successfully',
    user,
  });
});

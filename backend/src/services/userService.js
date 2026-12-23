import { HTTP_STATUS } from '../constants/httpStatus.js';
import { User, toSafeUser } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';

const PERMITTED_PROFILE_FIELDS = ['name', 'username', 'avatar', 'favoriteTeam'];

export async function getUserProfile(userId) {
  const user = await User.findById(userId);
  if (!user) {
    throw new ApiError('User not found', HTTP_STATUS.NOT_FOUND);
  }
  return toSafeUser(user);
}

export async function updateUserProfile(userId, payload) {
  const user = await User.findById(userId);
  if (!user) {
    throw new ApiError('User not found', HTTP_STATUS.NOT_FOUND);
  }

  if (payload.username && payload.username !== user.username) {
    const existing = await User.findOne({
      _id: { $ne: userId },
      username: payload.username.toLowerCase(),
    });
    if (existing) {
      throw new ApiError(
        'This username is already taken',
        HTTP_STATUS.CONFLICT
      );
    }
  }

  // Strictly pick only permitted fields (never allow role, points, or predictionStreak updates)
  for (const field of PERMITTED_PROFILE_FIELDS) {
    if (payload[field] !== undefined) {
      user[field] = payload[field];
    }
  }

  await user.save();
  return toSafeUser(user);
}

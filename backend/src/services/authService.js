import { USER_ROLES } from '../constants/appConstants.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { User, toSafeUser } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { signAuthToken } from '../utils/jwt.js';

function buildDefaultUsername(name, email) {
  const baseSource = (email.split('@')[0] || name || 'fan')
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '');
  const prefix = baseSource.slice(0, 18) || 'krikbuzzfan';
  const suffix = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}_${suffix}`;
}

export async function registerUser({
  name,
  username,
  email,
  password,
  favoriteTeam,
}) {
  const existing = await User.findOne({ email });
  if (existing) {
    throw new ApiError(
      'An account with this email already exists',
      HTTP_STATUS.CONFLICT
    );
  }

  let resolvedUsername = username || buildDefaultUsername(name, email);
  if (username) {
    const usernameTaken = await User.findOne({ username });
    if (usernameTaken) {
      throw new ApiError(
        'This username is already taken',
        HTTP_STATUS.CONFLICT
      );
    }
  } else {
    while (await User.findOne({ username: resolvedUsername })) {
      resolvedUsername = buildDefaultUsername(name, email);
    }
  }

  // Strictly whitelist fields and enforce USER role (never trust client role/points)
  const user = await User.create({
    name,
    username: resolvedUsername,
    email,
    password,
    role: USER_ROLES.USER,
    favoriteTeam: favoriteTeam || 'India (IND)',
    points: 0,
    predictionStreak: 0,
  });

  const token = signAuthToken({ userId: user._id, role: user.role });

  return {
    token,
    user: toSafeUser(user),
  };
}

export async function loginUser({ email, password }) {
  const user = await User.findOne({ email }).select('+password');

  if (!user) {
    throw new ApiError('Invalid email or password', HTTP_STATUS.UNAUTHORIZED);
  }

  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    throw new ApiError('Invalid email or password', HTTP_STATUS.UNAUTHORIZED);
  }

  const token = signAuthToken({ userId: user._id, role: user.role });

  return {
    token,
    user: toSafeUser(user),
  };
}

export async function getAuthenticatedUser(userId) {
  const user = await User.findById(userId);
  if (!user) {
    throw new ApiError('Authentication user not found', HTTP_STATUS.UNAUTHORIZED);
  }
  return toSafeUser(user);
}

export function logoutStatelessUser() {
  return {
    success: true,
    message:
      'Signed out. Stateless JWT tokens are not server-revoked; the client must discard its stored token.',
  };
}

import { HTTP_STATUS } from '../constants/httpStatus.js';
import {
  getAuthenticatedUser,
  loginUser,
  logoutStatelessUser,
  registerUser,
} from '../services/authService.js';
import { issueWsTicket } from '../services/wsTicketService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const register = asyncHandler(async (req, res) => {
  const result = await registerUser(req.body);
  res.status(HTTP_STATUS.CREATED).json({
    success: true,
    status: 'authenticated',
    message: 'Account created successfully',
    token: result.token,
    user: result.user,
  });
});

export const login = asyncHandler(async (req, res) => {
  const result = await loginUser(req.body);
  res.status(HTTP_STATUS.OK).json({
    success: true,
    status: 'authenticated',
    message: 'Signed in successfully',
    token: result.token,
    user: result.user,
  });
});

export const getMe = asyncHandler(async (req, res) => {
  const user = await getAuthenticatedUser(req.user.id);
  res.status(HTTP_STATUS.OK).json({
    success: true,
    user,
  });
});

export function logout(_req, res) {
  const result = logoutStatelessUser();
  res.status(HTTP_STATUS.OK).json(result);
}

export function adminStatusCheck(req, res) {
  res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Admin access verified',
    admin: {
      id: req.user.id,
      email: req.user.email,
      role: req.user.role,
    },
  });
}

export const createWsTicket = asyncHandler(async (req, res) => {
  const ticketData = await issueWsTicket(req.user);
  res.status(HTTP_STATUS.CREATED).json({
    success: true,
    ...ticketData,
  });
});

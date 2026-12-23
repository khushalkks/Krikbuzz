import { Router } from 'express';
import {
  deleteChatMessageHandler,
  deleteMessageReactionHandler,
  getChatRoomHandler,
  getMyChatStatusHandler,
  getRoomMessagesHandler,
  getRoomPollsHandler,
  listChatRoomsHandler,
  patchChatMessageHandler,
  postChatMessageHandler,
  postMessageReactionHandler,
  postPollVoteHandler,
  postReportMessageHandler,
} from '../controllers/chatController.js';
import {
  authenticateUser,
  optionalAuthenticateUser,
} from '../middleware/authMiddleware.js';
import { chatWriteRateLimiter } from '../middleware/rateLimiter.js';
import { validateRequest } from '../middleware/validateRequest.js';
import {
  createChatMessageSchema,
  editChatMessageSchema,
  messageHistoryQuerySchema,
  pollVoteSchema,
  reactionBodySchema,
  reportMessageSchema,
} from '../validators/chatValidators.js';

const router = Router();

// Public discussion read endpoints
router.get('/rooms', listChatRoomsHandler);
router.get('/rooms/:roomId', getChatRoomHandler);
router.get(
  '/rooms/:roomId/messages',
  validateRequest(messageHistoryQuerySchema, 'query'),
  getRoomMessagesHandler
);
router.get(
  '/rooms/:roomId/polls',
  optionalAuthenticateUser,
  getRoomPollsHandler
);

// Authenticated fan interaction endpoints
router.get('/me/status', authenticateUser, getMyChatStatusHandler);

router.post(
  '/rooms/:roomId/messages',
  authenticateUser,
  chatWriteRateLimiter,
  validateRequest(createChatMessageSchema),
  postChatMessageHandler
);

router.patch(
  '/messages/:messageId',
  authenticateUser,
  validateRequest(editChatMessageSchema),
  patchChatMessageHandler
);

router.delete('/messages/:messageId', authenticateUser, deleteChatMessageHandler);

router.post(
  '/messages/:messageId/reactions',
  authenticateUser,
  validateRequest(reactionBodySchema),
  postMessageReactionHandler
);

router.delete(
  '/messages/:messageId/reactions/:reactionType',
  authenticateUser,
  deleteMessageReactionHandler
);

router.post(
  '/messages/:messageId/report',
  authenticateUser,
  validateRequest(reportMessageSchema),
  postReportMessageHandler
);

router.post(
  '/polls/:pollId/vote',
  authenticateUser,
  validateRequest(pollVoteSchema),
  postPollVoteHandler
);

export default router;

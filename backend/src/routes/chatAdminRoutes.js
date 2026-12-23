import { Router } from 'express';
import { USER_ROLES } from '../constants/appConstants.js';
import {
  deleteAdminMessageHandler,
  getFlaggedMessagesHandler,
  getModerationAuditLogsHandler,
  getPendingReportsHandler,
  postAdminCreatePollHandler,
  postAdminCreateRoomHandler,
  postDismissReportHandler,
  postHideMessageHandler,
  postMuteUserHandler,
  postRestoreMessageHandler,
  postSuspendUserHandler,
  postUnmuteUserHandler,
} from '../controllers/chatController.js';
import { authorizeRoles } from '../middleware/authMiddleware.js';
import { validateRequest } from '../middleware/validateRequest.js';
import {
  createChatPollSchema,
  createChatRoomSchema,
  moderationReasonSchema,
  muteUserSchema,
  suspendUserSchema,
} from '../validators/chatValidators.js';

const router = Router();

// Both ADMIN and MODERATOR may operate chat moderation endpoints
router.use(authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.MODERATOR));

router.get('/reports', getPendingReportsHandler);
router.get('/flagged', getFlaggedMessagesHandler);
router.get('/audit-logs', getModerationAuditLogsHandler);

router.post(
  '/rooms',
  validateRequest(createChatRoomSchema),
  postAdminCreateRoomHandler
);
router.post(
  '/polls',
  validateRequest(createChatPollSchema),
  postAdminCreatePollHandler
);

router.post(
  '/messages/:messageId/hide',
  validateRequest(moderationReasonSchema),
  postHideMessageHandler
);
router.post(
  '/messages/:messageId/restore',
  validateRequest(moderationReasonSchema),
  postRestoreMessageHandler
);
router.delete('/messages/:messageId', deleteAdminMessageHandler);

router.post(
  '/reports/:reportId/dismiss',
  validateRequest(moderationReasonSchema),
  postDismissReportHandler
);

router.post(
  '/users/:userId/mute',
  validateRequest(muteUserSchema),
  postMuteUserHandler
);
router.post(
  '/users/:userId/unmute',
  validateRequest(moderationReasonSchema),
  postUnmuteUserHandler
);
router.post(
  '/users/:userId/suspend',
  validateRequest(suspendUserSchema),
  postSuspendUserHandler
);

export default router;

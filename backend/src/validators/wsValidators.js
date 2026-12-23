import { z } from 'zod';

const objectIdString = z
  .string()
  .trim()
  .regex(/^[a-fA-F0-9]{24}$/, 'matchId must be a valid MongoDB ObjectId');

export const wsSubscribeMessageSchema = z.object({
  type: z.literal('SUBSCRIBE_MATCH'),
  matchId: objectIdString,
  lastSequenceNumber: z.number().int().min(0).optional(),
});

export const wsUnsubscribeMessageSchema = z.object({
  type: z.literal('UNSUBSCRIBE_MATCH'),
  matchId: objectIdString,
});

export const wsPingMessageSchema = z.object({
  type: z.literal('PING'),
});

export const wsClientMessageSchema = z.discriminatedUnion('type', [
  wsSubscribeMessageSchema,
  wsUnsubscribeMessageSchema,
  wsPingMessageSchema,
]);

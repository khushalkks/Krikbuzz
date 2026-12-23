import mongoose from 'mongoose';
import {
  OUTBOX_STATUSES,
  WS_SERVER_EVENT_TYPES,
} from '../constants/appConstants.js';

const outboxEventSchema = new mongoose.Schema(
  {
    eventId: {
      type: String,
      required: [true, 'eventId is required'],
      unique: true,
      trim: true,
      index: true,
    },
    matchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Match',
      default: null,
      index: true,
    },
    roomId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ChatRoom',
      default: null,
      index: true,
    },
    sequenceNumber: {
      type: Number,
      required: [true, 'sequenceNumber is required'],
      min: [1, 'sequenceNumber must be at least 1'],
    },
    eventType: {
      type: String,
      enum: {
        values: Object.values(WS_SERVER_EVENT_TYPES),
        message: 'Unsupported outbox eventType',
      },
      required: [true, 'eventType is required'],
    },
    payload: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
      default: {},
    },
    status: {
      type: String,
      enum: {
        values: OUTBOX_STATUSES,
        message: 'status must be PENDING or PUBLISHED',
      },
      default: 'PENDING',
      index: true,
    },
    createdAt: {
      type: Date,
      default: Date.now,
      required: true,
    },
    publishedAt: {
      type: Date,
      default: null,
    },
    retryCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    lastError: {
      type: String,
      trim: true,
      default: '',
    },
  },
  {
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

outboxEventSchema.index(
  { matchId: 1, sequenceNumber: 1 },
  {
    unique: true,
    partialFilterExpression: { matchId: { $type: 'objectId' } },
  }
);
outboxEventSchema.index(
  { roomId: 1, sequenceNumber: 1 },
  {
    unique: true,
    partialFilterExpression: { roomId: { $type: 'objectId' } },
  }
);
outboxEventSchema.index({ status: 1, matchId: 1, roomId: 1, sequenceNumber: 1 });

export const OutboxEvent =
  mongoose.models.OutboxEvent ||
  mongoose.model('OutboxEvent', outboxEventSchema);

import mongoose from 'mongoose';
import {
  CHAT_MESSAGE_STATUSES,
  CHAT_MESSAGE_TYPES,
  MODERATION_CATEGORIES,
  MODERATION_DECISIONS,
} from '../constants/appConstants.js';

const chatMessageSchema = new mongoose.Schema(
  {
    room: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ChatRoom',
      required: [true, 'Room reference is required'],
      index: true,
    },
    match: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Match',
      default: null,
      index: true,
    },
    tournament: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Tournament',
      default: null,
    },
    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Sender reference is required'],
      index: true,
    },
    content: {
      type: String,
      required: [true, 'Message content is required'],
      trim: true,
      maxlength: 500,
    },
    messageType: {
      type: String,
      enum: CHAT_MESSAGE_TYPES,
      default: 'TEXT',
    },
    parentMessage: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ChatMessage',
      default: null,
    },
    mentions: {
      type: [
        {
          _id: false,
          userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
          username: { type: String, trim: true },
        },
      ],
      default: [],
    },
    status: {
      type: String,
      enum: CHAT_MESSAGE_STATUSES,
      default: 'ACTIVE',
      index: true,
    },
    moderationStatus: {
      decision: {
        type: String,
        enum: MODERATION_DECISIONS,
        default: 'ALLOW',
      },
      category: {
        type: String,
        enum: MODERATION_CATEGORIES,
        default: 'SAFE',
      },
      severity: {
        type: String,
        enum: ['LOW', 'MEDIUM', 'HIGH'],
        default: 'LOW',
      },
      confidence: { type: Number, default: 1, min: 0, max: 1 },
      reason: { type: String, trim: true, default: '' },
      source: { type: String, default: 'DETERMINISTIC' },
    },
    reactionsSummary: {
      LIKE: { type: Number, default: 0, min: 0 },
      LOVE: { type: Number, default: 0, min: 0 },
      LAUGH: { type: Number, default: 0, min: 0 },
      FIRE: { type: Number, default: 0, min: 0 },
      SAD: { type: Number, default: 0, min: 0 },
      WOW: { type: Number, default: 0, min: 0 },
    },
    sequenceNumber: {
      type: Number,
      default: 0,
      min: 0,
    },
    editedAt: {
      type: Date,
      default: null,
    },
    deletedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

chatMessageSchema.index({ room: 1, _id: -1 });
chatMessageSchema.index({ room: 1, status: 1, createdAt: -1 });
chatMessageSchema.index({ sender: 1, createdAt: -1 });
chatMessageSchema.index({ room: 1, messageType: 1, createdAt: -1 });

export const ChatMessage =
  mongoose.models.ChatMessage ||
  mongoose.model('ChatMessage', chatMessageSchema);

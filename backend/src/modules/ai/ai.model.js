import mongoose from 'mongoose';
import {
  AI_COMMENTARY_STATUSES,
  AI_COMMENTARY_STYLES,
  AI_PROMPT_VERSION,
  AI_SUMMARY_TYPES,
} from './ai.constants.js';

const aiCommentarySchema = new mongoose.Schema(
  {
    match: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Match',
      required: true,
      index: true,
    },
    innings: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Innings',
      required: true,
      index: true,
    },
    ball: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Ball',
      required: true,
    },
    ballSequenceNumber: {
      type: Number,
      required: true,
      min: 1,
    },
    idempotencyKey: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    commentary: {
      type: String,
      trim: true,
      default: '',
      maxlength: 1000,
    },
    commentaryStyle: {
      type: String,
      enum: AI_COMMENTARY_STYLES,
      default: 'PROFESSIONAL',
    },
    priority: {
      type: String,
      enum: ['HIGH', 'MEDIUM', 'LOW'],
      default: 'MEDIUM',
    },
    provider: {
      type: String,
      trim: true,
      default: 'deterministic-fallback',
    },
    model: {
      type: String,
      trim: true,
      default: 'template-v1',
    },
    promptVersion: {
      type: String,
      trim: true,
      default: AI_PROMPT_VERSION,
    },
    status: {
      type: String,
      enum: AI_COMMENTARY_STATUSES,
      default: 'PENDING',
      index: true,
    },
    isFallback: {
      type: Boolean,
      default: false,
    },
    failureReason: {
      type: String,
      trim: true,
      default: '',
    },
    generatedAt: {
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

aiCommentarySchema.index({ match: 1, ballSequenceNumber: -1 });
aiCommentarySchema.index({
  match: 1,
  ball: 1,
  commentaryStyle: 1,
  promptVersion: 1,
});

const conversationMessageSchema = new mongoose.Schema(
  {
    role: {
      type: String,
      enum: ['USER', 'ASSISTANT'],
      required: true,
    },
    content: {
      type: String,
      required: true,
      trim: true,
      maxlength: 4000,
    },
    timestamp: {
      type: Date,
      default: Date.now,
    },
    contextSequenceNumber: {
      type: Number,
      default: 0,
    },
    sourceReferences: {
      type: [String],
      default: [],
    },
    provider: {
      type: String,
      default: '',
    },
    model: {
      type: String,
      default: '',
    },
    status: {
      type: String,
      enum: ['COMPLETED', 'FALLBACK', 'REJECTED', 'FAILED'],
      default: 'COMPLETED',
    },
    isFallback: {
      type: Boolean,
      default: false,
    },
  },
  { _id: true }
);

const aiConversationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    matchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Match',
      required: true,
      index: true,
    },
    title: {
      type: String,
      trim: true,
      default: 'Match Intelligence Session',
      maxlength: 140,
    },
    messages: {
      type: [conversationMessageSchema],
      default: [],
    },
    lastActivityAt: {
      type: Date,
      default: Date.now,
      index: true,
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

aiConversationSchema.index({ userId: 1, matchId: 1, lastActivityAt: -1 });

const aiSummaryRecordSchema = new mongoose.Schema(
  {
    match: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Match',
      required: true,
    },
    summaryType: {
      type: String,
      enum: AI_SUMMARY_TYPES,
      default: 'CURRENT',
    },
    contextSequenceNumber: {
      type: Number,
      required: true,
      min: 0,
    },
    promptVersion: {
      type: String,
      default: AI_PROMPT_VERSION,
    },
    headline: {
      type: String,
      trim: true,
      required: true,
    },
    summary: {
      type: String,
      trim: true,
      required: true,
    },
    keyHighlights: {
      type: [String],
      default: [],
    },
    topBatters: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },
    topBowlers: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },
    turningPoints: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },
    provider: {
      type: String,
      default: 'deterministic-fallback',
    },
    model: {
      type: String,
      default: 'template-v1',
    },
    isFallback: {
      type: Boolean,
      default: false,
    },
    generatedAt: {
      type: Date,
      default: Date.now,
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

aiSummaryRecordSchema.index(
  { match: 1, summaryType: 1, contextSequenceNumber: 1, promptVersion: 1 },
  { unique: true }
);

export const AICommentary =
  mongoose.models.AICommentary ||
  mongoose.model('AICommentary', aiCommentarySchema);

export const AIConversation =
  mongoose.models.AIConversation ||
  mongoose.model('AIConversation', aiConversationSchema);

export const AISummaryRecord =
  mongoose.models.AISummaryRecord ||
  mongoose.model('AISummaryRecord', aiSummaryRecordSchema);

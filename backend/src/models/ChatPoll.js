import mongoose from 'mongoose';
import { POLL_STATUSES } from '../constants/appConstants.js';

const pollOptionSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, trim: true },
    label: { type: String, required: true, trim: true, maxlength: 100 },
    voteCount: { type: Number, default: 0, min: 0 },
  },
  { _id: false }
);

const chatPollSchema = new mongoose.Schema(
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
    question: {
      type: String,
      required: [true, 'Poll question is required'],
      trim: true,
      maxlength: 200,
    },
    options: {
      type: [pollOptionSchema],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length >= 2 && arr.length <= 6,
        message: 'Poll must have between 2 and 6 options',
      },
    },
    allowVoteChange: {
      type: Boolean,
      default: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    startsAt: {
      type: Date,
      default: Date.now,
      required: true,
    },
    endsAt: {
      type: Date,
      required: true,
    },
    status: {
      type: String,
      enum: POLL_STATUSES,
      default: 'ACTIVE',
      index: true,
    },
    totalVotes: {
      type: Number,
      default: 0,
      min: 0,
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

chatPollSchema.index({ room: 1, status: 1, endsAt: -1 });

export const ChatPoll =
  mongoose.models.ChatPoll || mongoose.model('ChatPoll', chatPollSchema);

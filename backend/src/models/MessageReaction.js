import mongoose from 'mongoose';
import { CHAT_REACTION_TYPES } from '../constants/appConstants.js';

const messageReactionSchema = new mongoose.Schema(
  {
    message: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ChatMessage',
      required: [true, 'Message reference is required'],
      index: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User reference is required'],
      index: true,
    },
    reactionType: {
      type: String,
      enum: {
        values: CHAT_REACTION_TYPES,
        message: 'Invalid reactionType',
      },
      required: true,
    },
    createdAt: {
      type: Date,
      default: Date.now,
      required: true,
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

messageReactionSchema.index(
  { message: 1, user: 1, reactionType: 1 },
  { unique: true }
);

export const MessageReaction =
  mongoose.models.MessageReaction ||
  mongoose.model('MessageReaction', messageReactionSchema);

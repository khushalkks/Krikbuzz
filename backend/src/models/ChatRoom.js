import mongoose from 'mongoose';
import { CHAT_ROOM_TYPES } from '../constants/appConstants.js';

const chatRoomSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Room name is required'],
      trim: true,
      maxlength: 120,
    },
    slug: {
      type: String,
      required: [true, 'Room slug is required'],
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    type: {
      type: String,
      enum: {
        values: CHAT_ROOM_TYPES,
        message: 'Invalid chat room type',
      },
      required: true,
      index: true,
    },
    match: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Match',
      default: null,
    },
    tournament: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Tournament',
      default: null,
    },
    description: {
      type: String,
      trim: true,
      default: '',
      maxlength: 300,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    isReadOnly: {
      type: Boolean,
      default: false,
    },
    nextSequenceNumber: {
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

chatRoomSchema.index(
  { match: 1 },
  {
    unique: true,
    partialFilterExpression: {
      type: 'MATCH_ROOM',
      match: { $type: 'objectId' },
    },
  }
);
chatRoomSchema.index(
  { tournament: 1 },
  {
    unique: true,
    partialFilterExpression: {
      type: 'TOURNAMENT_ROOM',
      tournament: { $type: 'objectId' },
    },
  }
);

export const ChatRoom =
  mongoose.models.ChatRoom || mongoose.model('ChatRoom', chatRoomSchema);

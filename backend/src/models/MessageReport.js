import mongoose from 'mongoose';
import { REPORT_REASONS, REPORT_STATUSES } from '../constants/appConstants.js';

const messageReportSchema = new mongoose.Schema(
  {
    message: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ChatMessage',
      required: [true, 'Message reference is required'],
      index: true,
    },
    reporter: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Reporter reference is required'],
      index: true,
    },
    reason: {
      type: String,
      enum: REPORT_REASONS,
      required: true,
    },
    description: {
      type: String,
      trim: true,
      default: '',
      maxlength: 300,
    },
    status: {
      type: String,
      enum: REPORT_STATUSES,
      default: 'PENDING',
      index: true,
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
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

messageReportSchema.index(
  { message: 1, reporter: 1 },
  {
    unique: true,
    partialFilterExpression: { status: 'PENDING' },
  }
);

export const MessageReport =
  mongoose.models.MessageReport ||
  mongoose.model('MessageReport', messageReportSchema);

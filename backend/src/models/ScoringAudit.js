import mongoose from 'mongoose';
import { SCORING_AUDIT_ACTIONS } from '../constants/appConstants.js';

const scoringAuditSchema = new mongoose.Schema(
  {
    match: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Match',
      required: [true, 'Match reference is required'],
      index: true,
    },
    innings: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Innings',
      required: [true, 'Innings reference is required'],
      index: true,
    },
    ball: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Ball',
      default: null,
    },
    sequenceNumber: {
      type: Number,
      required: [true, 'sequenceNumber is required'],
      min: 1,
    },
    actionType: {
      type: String,
      enum: {
        values: SCORING_AUDIT_ACTIONS,
        message: 'Invalid scoring audit actionType',
      },
      required: true,
    },
    previousState: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },
    newState: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },
    performedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'performedBy user reference is required'],
    },
    reason: {
      type: String,
      trim: true,
      default: '',
    },
    timestamp: {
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

scoringAuditSchema.index({ match: 1, innings: 1, timestamp: -1 });

export const ScoringAudit =
  mongoose.models.ScoringAudit ||
  mongoose.model('ScoringAudit', scoringAuditSchema);

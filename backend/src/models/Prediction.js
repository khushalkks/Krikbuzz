import mongoose from 'mongoose';
import {
  PREDICTION_BUCKETS,
  PREDICTION_ENTRY_STATUSES,
} from '../constants/appConstants.js';

const predictionSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User reference is required'],
      index: true,
    },
    round: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PredictionRound',
      required: [true, 'Round reference is required'],
      index: true,
    },
    match: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Match',
      required: true,
      index: true,
    },
    selectedBucket: {
      type: String,
      enum: {
        values: PREDICTION_BUCKETS,
        message: 'selectedBucket must be 0_5, 6_10, or 11_PLUS',
      },
      required: [true, 'selectedBucket is required'],
    },
    pointsAwarded: {
      type: Number,
      default: 0,
      min: 0,
    },
    status: {
      type: String,
      enum: {
        values: PREDICTION_ENTRY_STATUSES,
        message: 'Invalid prediction status',
      },
      default: 'ACTIVE',
      index: true,
    },
    submittedAt: {
      type: Date,
      default: Date.now,
      required: true,
    },
    settledAt: {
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

predictionSchema.index({ user: 1, round: 1 }, { unique: true });
predictionSchema.index({ user: 1, createdAt: -1 });
predictionSchema.index({ round: 1, status: 1 });
predictionSchema.index({ match: 1, status: 1, settledAt: -1 });
predictionSchema.index({ status: 1, settledAt: -1 });
predictionSchema.index({ submittedAt: -1 });

export const Prediction =
  mongoose.models.Prediction || mongoose.model('Prediction', predictionSchema);

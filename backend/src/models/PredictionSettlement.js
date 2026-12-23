import mongoose from 'mongoose';
import { PREDICTION_BUCKETS } from '../constants/appConstants.js';

const predictionSettlementSchema = new mongoose.Schema(
  {
    round: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PredictionRound',
      required: [true, 'Round reference is required'],
      index: true,
    },
    settlementVersion: {
      type: Number,
      required: [true, 'settlementVersion is required'],
      min: 1,
    },
    previousActualRuns: {
      type: Number,
      default: null,
    },
    newActualRuns: {
      type: Number,
      default: null,
    },
    previousBucket: {
      type: String,
      enum: [...PREDICTION_BUCKETS, null],
      default: null,
    },
    newBucket: {
      type: String,
      enum: [...PREDICTION_BUCKETS, null],
      default: null,
    },
    reason: {
      type: String,
      required: [true, 'Settlement reason is required'],
      trim: true,
    },
    affectedPredictions: {
      type: Number,
      default: 0,
      min: 0,
    },
    pointsReversed: {
      type: Number,
      default: 0,
      min: 0,
    },
    pointsAwarded: {
      type: Number,
      default: 0,
      min: 0,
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

predictionSettlementSchema.index(
  { round: 1, settlementVersion: 1 },
  { unique: true }
);

export const PredictionSettlement =
  mongoose.models.PredictionSettlement ||
  mongoose.model('PredictionSettlement', predictionSettlementSchema);

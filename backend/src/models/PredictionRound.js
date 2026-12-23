import mongoose from 'mongoose';
import {
  PREDICTION_BUCKETS,
  PREDICTION_ROUND_STATUSES,
} from '../constants/appConstants.js';

const bucketOptionSchema = new mongoose.Schema(
  {
    id: {
      type: String,
      enum: PREDICTION_BUCKETS,
      required: true,
    },
    label: {
      type: String,
      required: true,
    },
    minRuns: {
      type: Number,
      required: true,
    },
    maxRuns: {
      type: Number,
      default: null,
    },
  },
  { _id: false }
);

const predictionRoundSchema = new mongoose.Schema(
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
    overNumber: {
      type: Number,
      required: [true, 'overNumber is required'],
      min: [1, 'overNumber must be a positive 1-based over number'],
      validate: {
        validator: Number.isInteger,
        message: 'overNumber must be an integer',
      },
    },
    targetTeam: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Team',
      default: null,
    },
    targetTeamName: {
      type: String,
      trim: true,
      default: '',
    },
    question: {
      type: String,
      required: [true, 'Prediction question is required'],
      trim: true,
    },
    options: {
      type: [bucketOptionSchema],
      default: () => [
        { id: '0_5', label: '0–5 Runs', minRuns: 0, maxRuns: 5 },
        { id: '6_10', label: '6–10 Runs', minRuns: 6, maxRuns: 10 },
        { id: '11_PLUS', label: '11+ Runs', minRuns: 11, maxRuns: null },
      ],
    },
    status: {
      type: String,
      enum: {
        values: PREDICTION_ROUND_STATUSES,
        message: 'Invalid prediction round status',
      },
      default: 'OPEN',
      index: true,
    },
    opensAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    locksAt: {
      type: Date,
      required: true,
    },
    settledAt: {
      type: Date,
      default: null,
    },
    cancelledReason: {
      type: String,
      trim: true,
      default: '',
    },
    actualRuns: {
      type: Number,
      default: null,
      min: 0,
    },
    actualBucket: {
      type: String,
      enum: [...PREDICTION_BUCKETS, null],
      default: null,
    },
    totalParticipants: {
      type: Number,
      default: 0,
      min: 0,
    },
    settlementVersion: {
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

predictionRoundSchema.index(
  { match: 1, innings: 1, overNumber: 1 },
  { unique: true }
);
predictionRoundSchema.index({ match: 1, status: 1, overNumber: 1 });
predictionRoundSchema.index({ status: 1, settledAt: -1 });

export const PredictionRound =
  mongoose.models.PredictionRound ||
  mongoose.model('PredictionRound', predictionRoundSchema);

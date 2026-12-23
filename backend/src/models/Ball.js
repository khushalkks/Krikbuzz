import mongoose from 'mongoose';
import { EXTRA_TYPES, WICKET_TYPES } from '../constants/appConstants.js';

const ballSchema = new mongoose.Schema(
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
    sequenceNumber: {
      type: Number,
      required: [true, 'sequenceNumber is required'],
      min: [1, 'sequenceNumber must be at least 1'],
    },
    inningsBallNumber: {
      type: Number,
      required: [true, 'inningsBallNumber is required'],
      min: [1, 'inningsBallNumber must be at least 1'],
    },
    overNumber: {
      type: Number,
      required: [true, 'overNumber is required'],
      min: [0, 'overNumber cannot be negative'],
    },
    deliveryNumber: {
      type: Number,
      required: [true, 'deliveryNumber is required'],
      min: [1, 'deliveryNumber must be between 1 and 6'],
      max: [6, 'deliveryNumber must be between 1 and 6'],
    },
    striker: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Player',
      required: [true, 'striker is required'],
    },
    nonStriker: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Player',
      required: [true, 'nonStriker is required'],
    },
    bowler: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Player',
      required: [true, 'bowler is required'],
    },
    batterRuns: {
      type: Number,
      required: true,
      default: 0,
      min: [0, 'batterRuns cannot be negative'],
    },
    extras: {
      type: Number,
      required: true,
      default: 0,
      min: [0, 'extras cannot be negative'],
    },
    totalRuns: {
      type: Number,
      required: true,
      min: [0, 'totalRuns cannot be negative'],
    },
    extraType: {
      type: String,
      enum: {
        values: EXTRA_TYPES,
        message: 'Invalid extraType value',
      },
      default: 'NONE',
    },
    isLegalDelivery: {
      type: Boolean,
      required: true,
    },
    isWicket: {
      type: Boolean,
      required: true,
      default: false,
    },
    wicketType: {
      type: String,
      enum: [...WICKET_TYPES, null],
      default: null,
    },
    dismissedPlayer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Player',
      default: null,
    },
    fielder: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Player',
      default: null,
    },
  },
  { timestamps: true }
);

export const Ball = mongoose.models.Ball || mongoose.model('Ball', ballSchema);

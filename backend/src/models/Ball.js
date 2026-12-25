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
    commentary: {
      type: String,
      trim: true,
      default: '',
    },
    nextStriker: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Player',
      default: null,
    },
    nextNonStriker: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Player',
      default: null,
    },
    idempotencyKey: {
      type: String,
      trim: true,
      default: null,
    },
    isUndone: {
      type: Boolean,
      default: false,
      index: true,
    },
    undoneAt: {
      type: Date,
      default: null,
    },
    undoneBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    undoReason: {
      type: String,
      trim: true,
      default: '',
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [
        function requiredCreatedBy() {
          return !this.externalSource;
        },
        'createdBy user reference is required',
      ],
    },
    externalSource: {
      type: String,
      trim: true,
      default: '',
    },
    externalId: {
      type: String,
      trim: true,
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

ballSchema.index({ match: 1, sequenceNumber: 1 }, { unique: true });
ballSchema.index(
  { match: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: 'string' } },
  }
);
ballSchema.index({ innings: 1, isUndone: 1, sequenceNumber: 1 });
ballSchema.index({ innings: 1, inningsBallNumber: 1 });

export const Ball = mongoose.models.Ball || mongoose.model('Ball', ballSchema);

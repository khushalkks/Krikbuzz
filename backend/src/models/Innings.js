import mongoose from 'mongoose';
import { INNINGS_STATUSES } from '../constants/appConstants.js';

const inningsSchema = new mongoose.Schema(
  {
    match: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Match',
      required: [true, 'Match reference is required'],
      index: true,
    },
    inningsNumber: {
      type: Number,
      required: [true, 'Innings number is required'],
      min: [1, 'Innings number must be between 1 and 4'],
      max: [4, 'Innings number must be between 1 and 4'],
    },
    battingTeam: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Team',
      required: [true, 'Batting team is required'],
    },
    bowlingTeam: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Team',
      required: [true, 'Bowling team is required'],
    },
    totalRuns: {
      type: Number,
      default: 0,
      min: [0, 'totalRuns cannot be negative'],
    },
    wickets: {
      type: Number,
      default: 0,
      min: [0, 'wickets cannot be negative'],
      max: [10, 'wickets cannot exceed 10'],
    },
    legalBalls: {
      type: Number,
      default: 0,
      min: [0, 'legalBalls cannot be negative'],
    },
    extras: {
      type: Number,
      default: 0,
      min: [0, 'extras cannot be negative'],
    },
    extrasBreakdown: {
      wides: { type: Number, default: 0, min: 0 },
      noBalls: { type: Number, default: 0, min: 0 },
      byes: { type: Number, default: 0, min: 0 },
      legByes: { type: Number, default: 0, min: 0 },
      penalty: { type: Number, default: 0, min: 0 },
    },
    currentStriker: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Player',
      default: null,
    },
    currentNonStriker: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Player',
      default: null,
    },
    currentBowler: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Player',
      default: null,
    },
    partnershipRuns: {
      type: Number,
      default: 0,
      min: 0,
    },
    partnershipBalls: {
      type: Number,
      default: 0,
      min: 0,
    },
    fallOfWickets: {
      type: [
        {
          _id: false,
          wicketNumber: { type: Number, required: true, min: 1 },
          score: { type: Number, required: true, min: 0 },
          over: { type: String, required: true },
          legalBalls: { type: Number, required: true, min: 0 },
          dismissedPlayer: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Player',
            required: true,
          },
          dismissalType: { type: String, required: true },
          ball: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Ball',
            default: null,
          },
        },
      ],
      default: [],
    },
    lastSequenceNumber: {
      type: Number,
      default: 0,
      min: 0,
    },
    inningsStatus: {
      type: String,
      enum: {
        values: INNINGS_STATUSES,
        message:
          'inningsStatus must be NOT_STARTED, IN_PROGRESS, COMPLETED, or DECLARED',
      },
      default: 'NOT_STARTED',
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

inningsSchema.pre('validate', function validateInningsTeams(next) {
  if (
    this.battingTeam &&
    this.bowlingTeam &&
    String(this.battingTeam) === String(this.bowlingTeam)
  ) {
    this.invalidate(
      'bowlingTeam',
      'battingTeam and bowlingTeam must be different'
    );
  }
  next();
});

inningsSchema.index({ match: 1, inningsNumber: 1 }, { unique: true });

export function formatOversFromLegalBalls(legalBalls = 0) {
  const safeBalls = Math.max(0, Math.floor(Number(legalBalls) || 0));
  const completedOvers = Math.floor(safeBalls / 6);
  const remainingBalls = safeBalls % 6;
  return `${completedOvers}.${remainingBalls}`;
}

export function calculateRunRate(totalRuns = 0, legalBalls = 0) {
  if (!legalBalls || legalBalls <= 0) return '0.00';
  return ((totalRuns / legalBalls) * 6).toFixed(2);
}

export const Innings =
  mongoose.models.Innings || mongoose.model('Innings', inningsSchema);

import mongoose from 'mongoose';
import {
  MATCH_FORMATS,
  MATCH_STATUSES,
  TOSS_DECISIONS,
} from '../constants/appConstants.js';

const matchSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Match title is required'],
      trim: true,
      minlength: [3, 'Match title must be at least 3 characters'],
      maxlength: [140, 'Match title cannot exceed 140 characters'],
    },
    shortTitle: {
      type: String,
      required: [true, 'Match shortTitle is required'],
      trim: true,
      minlength: [3, 'Short title must be at least 3 characters'],
      maxlength: [60, 'Short title cannot exceed 60 characters'],
    },
    format: {
      type: String,
      required: [true, 'Match format is required'],
      enum: {
        values: MATCH_FORMATS,
        message: 'Format must be T20, ODI, or TEST',
      },
      index: true,
    },
    teamA: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Team',
      required: [true, 'teamA is required'],
    },
    teamB: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Team',
      required: [true, 'teamB is required'],
    },
    venue: {
      type: String,
      required: [true, 'Venue is required'],
      trim: true,
      maxlength: [120, 'Venue cannot exceed 120 characters'],
    },
    city: {
      type: String,
      trim: true,
      default: '',
    },
    country: {
      type: String,
      trim: true,
      default: '',
    },
    startTime: {
      type: Date,
      required: [true, 'Start time is required'],
      index: true,
    },
    status: {
      type: String,
      enum: {
        values: MATCH_STATUSES,
        message: 'Status must be UPCOMING, LIVE, COMPLETED, or ABANDONED',
      },
      default: 'UPCOMING',
      index: true,
    },
    tossWinner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Team',
      default: null,
    },
    tossDecision: {
      type: String,
      enum: [...TOSS_DECISIONS, null],
      default: null,
    },
    winner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Team',
      default: null,
    },
    tournament: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Tournament',
      default: null,
      index: true,
    },
    resultDescription: {
      type: String,
      trim: true,
      default: '',
    },
    currentInnings: {
      type: Number,
      min: 0,
      max: 4,
      default: 0,
    },
    nextSequenceNumber: {
      type: Number,
      min: 0,
      default: 0,
    },
    isDemo: {
      type: Boolean,
      default: false,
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
    externalSyncedAt: {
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

matchSchema.pre('validate', function validateTeams(next) {
  if (this.teamA && this.teamB && String(this.teamA) === String(this.teamB)) {
    this.invalidate('teamB', 'A team cannot play against itself');
  }

  if (
    this.tossWinner &&
    String(this.tossWinner) !== String(this.teamA) &&
    String(this.tossWinner) !== String(this.teamB)
  ) {
    this.invalidate('tossWinner', 'tossWinner must be one of the match teams');
  }

  if (
    this.winner &&
    String(this.winner) !== String(this.teamA) &&
    String(this.winner) !== String(this.teamB)
  ) {
    this.invalidate('winner', 'winner must be one of the match teams');
  }

  next();
});

matchSchema.index({ status: 1, format: 1, startTime: 1 });
matchSchema.index({ teamA: 1, teamB: 1 });
matchSchema.index({ tournament: 1, startTime: 1 });
matchSchema.index(
  { externalSource: 1, externalId: 1 },
  {
    unique: true,
    partialFilterExpression: { externalId: { $type: 'string' } },
  }
);

export const Match =
  mongoose.models.Match || mongoose.model('Match', matchSchema);

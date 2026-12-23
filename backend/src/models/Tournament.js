import mongoose from 'mongoose';
import { TOURNAMENT_STATUSES } from '../constants/appConstants.js';

const tournamentSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Tournament name is required'],
      trim: true,
      minlength: [3, 'Tournament name must be at least 3 characters'],
      maxlength: [140, 'Tournament name cannot exceed 140 characters'],
    },
    shortName: {
      type: String,
      required: [true, 'Tournament shortName is required'],
      trim: true,
      uppercase: true,
      minlength: [2, 'shortName must be at least 2 characters'],
      maxlength: [24, 'shortName cannot exceed 24 characters'],
      unique: true,
    },
    description: {
      type: String,
      trim: true,
      default: '',
      maxlength: 500,
    },
    season: {
      type: String,
      trim: true,
      default: '',
      maxlength: 40,
    },
    startDate: {
      type: Date,
      required: [true, 'startDate is required'],
    },
    endDate: {
      type: Date,
      required: [true, 'endDate is required'],
    },
    status: {
      type: String,
      enum: {
        values: TOURNAMENT_STATUSES,
        message: 'Status must be UPCOMING, LIVE, or COMPLETED',
      },
      default: 'UPCOMING',
      index: true,
    },
    teams: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Team',
      },
    ],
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

tournamentSchema.pre('validate', function validateDates(next) {
  if (this.startDate && this.endDate && this.endDate < this.startDate) {
    this.invalidate('endDate', 'endDate cannot be earlier than startDate');
  }
  next();
});

tournamentSchema.index({ status: 1, startDate: 1 });
tournamentSchema.index({ startDate: 1, endDate: 1 });

export const Tournament =
  mongoose.models.Tournament || mongoose.model('Tournament', tournamentSchema);

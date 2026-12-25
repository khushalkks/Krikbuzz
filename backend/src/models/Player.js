import mongoose from 'mongoose';
import { PLAYER_ROLES } from '../constants/appConstants.js';

const playerSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: [true, 'Player fullName is required'],
      trim: true,
      minlength: [2, 'Full name must be at least 2 characters'],
      maxlength: [100, 'Full name cannot exceed 100 characters'],
    },
    shortName: {
      type: String,
      required: [true, 'Player shortName is required'],
      trim: true,
      minlength: [2, 'Short name must be at least 2 characters'],
      maxlength: [40, 'Short name cannot exceed 40 characters'],
    },
    team: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Team',
      required: [true, 'Team reference is required'],
      index: true,
    },
    role: {
      type: String,
      required: [true, 'Player role is required'],
      enum: {
        values: PLAYER_ROLES,
        message: 'Role must be BATTER, BOWLER, ALL_ROUNDER, or WICKET_KEEPER',
      },
    },
    battingStyle: {
      type: String,
      trim: true,
      default: '',
    },
    bowlingStyle: {
      type: String,
      trim: true,
      default: '',
    },
    nationality: {
      type: String,
      required: [true, 'Nationality is required'],
      trim: true,
      minlength: [2, 'Nationality must be at least 2 characters'],
      maxlength: [60, 'Nationality cannot exceed 60 characters'],
    },
    image: {
      type: String,
      trim: true,
      default: '',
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

playerSchema.index({ fullName: 1 });
playerSchema.index(
  { team: 1, fullName: 1 },
  { unique: true, collation: { locale: 'en', strength: 2 } }
);
playerSchema.index(
  { externalSource: 1, externalId: 1 },
  {
    unique: true,
    partialFilterExpression: { externalId: { $type: 'string' } },
  }
);

export const Player =
  mongoose.models.Player || mongoose.model('Player', playerSchema);

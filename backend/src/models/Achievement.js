import mongoose from 'mongoose';
import { ACHIEVEMENT_RARITIES } from '../constants/appConstants.js';

const achievementSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: [true, 'Achievement code is required'],
      unique: true,
      uppercase: true,
      trim: true,
      index: true,
    },
    title: {
      type: String,
      required: [true, 'Achievement title is required'],
      trim: true,
      maxlength: 100,
    },
    description: {
      type: String,
      required: [true, 'Achievement description is required'],
      trim: true,
      maxlength: 300,
    },
    category: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      default: 'GENERAL',
    },
    icon: {
      type: String,
      trim: true,
      default: 'Award',
    },
    conditionConfig: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
      default: {},
    },
    rarity: {
      type: String,
      enum: {
        values: ACHIEVEMENT_RARITIES,
        message: 'Invalid achievement rarity',
      },
      default: 'COMMON',
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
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

export const Achievement =
  mongoose.models.Achievement ||
  mongoose.model('Achievement', achievementSchema);

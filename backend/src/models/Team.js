import mongoose from 'mongoose';

const teamSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Team name is required'],
      unique: true,
      trim: true,
      minlength: [2, 'Team name must be at least 2 characters'],
      maxlength: [80, 'Team name cannot exceed 80 characters'],
    },
    shortName: {
      type: String,
      required: [true, 'Team shortName is required'],
      unique: true,
      uppercase: true,
      trim: true,
      minlength: [2, 'Short name must be at least 2 characters'],
      maxlength: [6, 'Short name cannot exceed 6 characters'],
    },
    country: {
      type: String,
      required: [true, 'Country is required'],
      trim: true,
      minlength: [2, 'Country must be at least 2 characters'],
      maxlength: [60, 'Country cannot exceed 60 characters'],
    },
    logo: {
      type: String,
      trim: true,
      default: '',
    },
    primaryColor: {
      type: String,
      trim: true,
      default: '#0284C7',
    },
    homeGround: {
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

teamSchema.index({ country: 1 });
teamSchema.index(
  { externalSource: 1, externalId: 1 },
  {
    unique: true,
    partialFilterExpression: { externalId: { $type: 'string' } },
  }
);

export const Team =
  mongoose.models.Team || mongoose.model('Team', teamSchema);

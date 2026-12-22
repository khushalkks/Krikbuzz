import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { USER_ROLES } from '../constants/appConstants.js';

const SALT_ROUNDS = 12;

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [80, 'Name cannot exceed 80 characters'],
    },
    username: {
      type: String,
      trim: true,
      lowercase: true,
      unique: true,
      sparse: true,
      minlength: [3, 'Username must be at least 3 characters'],
      maxlength: [30, 'Username cannot exceed 30 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: [8, 'Password must be at least 8 characters'],
      select: false,
    },
    role: {
      type: String,
      enum: Object.values(USER_ROLES),
      default: USER_ROLES.USER,
    },
    avatar: {
      type: String,
      trim: true,
      default: '',
    },
    favoriteTeam: {
      type: String,
      trim: true,
      default: 'India (IND)',
    },
    points: {
      type: Number,
      default: 0,
      min: 0,
    },
    predictionStreak: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.password;
        delete ret.__v;
        return ret;
      },
    },
  }
);

userSchema.pre('save', async function hashPassword(next) {
  if (!this.isModified('password')) {
    return next();
  }
  this.password = await bcrypt.hash(this.password, SALT_ROUNDS);
  return next();
});

userSchema.methods.comparePassword = async function comparePassword(
  candidatePassword
) {
  return bcrypt.compare(candidatePassword, this.password);
};

export function toSafeUser(userDoc) {
  if (!userDoc) return null;
  const obj =
    typeof userDoc.toObject === 'function' ? userDoc.toObject() : { ...userDoc };
  const id = obj._id ? String(obj._id) : obj.id;
  return {
    id,
    name: obj.name,
    username: obj.username || '',
    handle: obj.username ? `@${obj.username}` : '',
    email: obj.email,
    role: obj.role,
    avatar: obj.avatar || '',
    favoriteTeam: obj.favoriteTeam || 'India (IND)',
    points: obj.points ?? 0,
    predictionStreak: obj.predictionStreak ?? 0,
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
  };
}

export const User = mongoose.models.User || mongoose.model('User', userSchema);

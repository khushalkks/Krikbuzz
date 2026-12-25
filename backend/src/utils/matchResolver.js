import mongoose from 'mongoose';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { ensureDemoMatch } from '../services/demoSimulatorService.js';
import { ApiError } from './ApiError.js';

/**
 * Resolves either a 24-character MongoDB ObjectId or the hackathon `"demo"` slug
 * into the persistent demo Match's ObjectId string.
 */
export async function resolveMatchObjectId(idOrSlug, label = 'matchId') {
  const raw = String(idOrSlug || '').trim();
  if (mongoose.Types.ObjectId.isValid(raw) && /^[a-fA-F0-9]{24}$/.test(raw)) {
    return raw;
  }
  if (raw.toLowerCase() === 'demo') {
    const demoMatch = await ensureDemoMatch();
    return String(demoMatch._id);
  }
  throw new ApiError(`Invalid ${label}`, HTTP_STATUS.BAD_REQUEST);
}

import mongoose from 'mongoose';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { ApiError } from '../utils/ApiError.js';

export function assertValidObjectId(id, label = 'Resource ID') {
  if (!mongoose.Types.ObjectId.isValid(String(id || ''))) {
    throw new ApiError(`Invalid ${label}`, HTTP_STATUS.BAD_REQUEST);
  }
}

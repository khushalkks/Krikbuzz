import mongoose from 'mongoose';
import { DB_STATES } from '../constants/appConstants.js';

/**
 * Returns non-sensitive MongoDB connection status for health checks.
 */
export function getDatabaseStatus(mongodbUri = '') {
  const readyState = mongoose.connection.readyState;

  if (!mongodbUri && readyState === 0) {
    return 'unconfigured';
  }

  return DB_STATES[readyState] || 'disconnected';
}

/**
 * Connects to MongoDB Atlas via Mongoose without exposing connection credentials.
 */
export async function connectDatabase(mongodbUri) {
  if (!mongodbUri) {
    return {
      connected: false,
      status: 'unconfigured',
      message: 'MONGODB_URI is not configured. Running without database.',
    };
  }

  try {
    await mongoose.connect(mongodbUri, {
      serverSelectionTimeoutMS: 5000,
    });

    return {
      connected: true,
      status: getDatabaseStatus(mongodbUri),
      message: 'Connected to MongoDB Atlas.',
    };
  } catch (error) {
    return {
      connected: false,
      status: getDatabaseStatus(mongodbUri),
      error:
        error instanceof Error
          ? error.message
          : 'Failed to connect to MongoDB Atlas.',
    };
  }
}

export async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

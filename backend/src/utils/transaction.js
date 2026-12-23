import mongoose from 'mongoose';

/**
 * Executes multi-document writes inside a MongoDB transaction when running on a replica set
 * (e.g. MongoDB Atlas), falling back gracefully only if the server is standalone.
 */
export async function runInTransaction(operation) {
  const readyState = mongoose.connection.readyState;
  if (readyState !== 1) {
    return operation(null);
  }

  let session = null;
  try {
    session = await mongoose.startSession();
    let result;
    await session.withTransaction(async () => {
      result = await operation(session);
    });
    return result;
  } catch (error) {
    const message = error?.message || '';
    const isStandaloneError =
      message.includes('Transaction numbers are only allowed') ||
      message.includes('does not support transactions');
    if (isStandaloneError) {
      return operation(null);
    }
    throw error;
  } finally {
    if (session) {
      await session.endSession();
    }
  }
}

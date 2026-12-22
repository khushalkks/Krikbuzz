import mongoose from 'mongoose';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { connectDatabase } from '../src/config/database.js';
import { shutdownServer, startServer } from '../src/server.js';

describe('Database Connection Handling & Server Startup', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('handles unconfigured MONGODB_URI gracefully without throwing', async () => {
    const result = await connectDatabase('');
    expect(result.connected).toBe(false);
    expect(result.status).toBe('unconfigured');
  });

  it('handles MongoDB connection failures gracefully and reports error', async () => {
    vi.spyOn(mongoose, 'connect').mockRejectedValueOnce(
      new Error('MongoNetworkError: connection timed out')
    );

    const result = await connectDatabase('mongodb+srv://invalid-cluster/test');
    expect(result.connected).toBe(false);
    expect(result.error).toContain('MongoNetworkError');
  });

  it('starts HTTP server on ephemeral port, serves /api/health, and shuts down gracefully', async () => {
    const { server, port } = await startServer({ port: 0, mongodbUri: '' });

    try {
      expect(port).toBeGreaterThan(0);
      expect(server.listening).toBe(true);

      const res = await request(`http://127.0.0.1:${port}`).get('/api/health');
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.database.status).toBe('unconfigured');
    } finally {
      await shutdownServer(server, 'TEST_DONE');
      expect(server.listening).toBe(false);
    }
  });
});

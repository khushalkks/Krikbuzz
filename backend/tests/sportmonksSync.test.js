import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { HTTP_STATUS } from '../src/constants/httpStatus.js';
import { User } from '../src/models/User.js';
import { sportmonksClient } from '../src/services/sportmonksClient.js';
import {
  mapSportmonksBallScore,
  mapSportmonksFormat,
  mapSportmonksRole,
  mapSportmonksStatus,
  mapSportmonksWicketType,
  oversNotationToLegalBalls,
  parseBallOverAndDelivery,
  parseScoreboardIndex,
  resetSportmonksSyncStateForTest,
} from '../src/services/sportmonksSyncService.js';
import { signAuthToken } from '../src/utils/jwt.js';

describe('Sportmonks Live Cricket Integration', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    resetSportmonksSyncStateForTest();
  });

  it('maps Sportmonks formats, match statuses, overs, roles, and scoreboards accurately', () => {
    expect(mapSportmonksFormat('T20I')).toBe('T20');
    expect(mapSportmonksFormat('T20')).toBe('T20');
    expect(mapSportmonksFormat('ODI')).toBe('ODI');
    expect(mapSportmonksFormat('Test/5day')).toBe('TEST');

    expect(mapSportmonksStatus('NS')).toBe('UPCOMING');
    expect(mapSportmonksStatus('1st Innings')).toBe('LIVE');
    expect(mapSportmonksStatus('2nd Innings')).toBe('LIVE');
    expect(mapSportmonksStatus('Innings Break')).toBe('LIVE');
    expect(mapSportmonksStatus('Finished')).toBe('COMPLETED');
    expect(mapSportmonksStatus('Aban.')).toBe('ABANDONED');

    expect(oversNotationToLegalBalls(20)).toBe(120);
    expect(oversNotationToLegalBalls(2.1)).toBe(13);
    expect(oversNotationToLegalBalls(14.5)).toBe(89);
    expect(oversNotationToLegalBalls(0)).toBe(0);

    expect(parseScoreboardIndex('S1')).toBe(1);
    expect(parseScoreboardIndex('S2')).toBe(2);

    expect(mapSportmonksRole('Wicketkeeper')).toBe('WICKET_KEEPER');
    expect(mapSportmonksRole('Allrounder')).toBe('ALL_ROUNDER');
    expect(mapSportmonksRole('Bowler')).toBe('BOWLER');
    expect(mapSportmonksRole('Batsman')).toBe('BATTER');
  });

  it('maps normal deliveries, wides, no-balls, byes, leg-byes, wickets, and ball overs safely', () => {
    expect(
      mapSportmonksBallScore({ name: 'SIX', runs: 6, ball: true })
    ).toEqual({
      extraType: 'NONE',
      batterRuns: 6,
      extras: 0,
      totalRuns: 6,
      isLegalDelivery: true,
    });

    expect(
      mapSportmonksBallScore({ name: '2 Wides', runs: 2, ball: false })
    ).toEqual({
      extraType: 'WIDE',
      batterRuns: 0,
      extras: 2,
      totalRuns: 2,
      isLegalDelivery: false,
    });

    expect(
      mapSportmonksBallScore({
        name: '1 Leg Bye',
        runs: 0,
        leg_bye: 1,
        ball: true,
      })
    ).toEqual({
      extraType: 'LEG_BYE',
      batterRuns: 0,
      extras: 1,
      totalRuns: 1,
      isLegalDelivery: true,
    });

    expect(
      mapSportmonksBallScore({
        name: 'No Ball + 4',
        runs: 4,
        noball: 1,
        noball_runs: 1,
        ball: false,
      })
    ).toEqual({
      extraType: 'NO_BALL',
      batterRuns: 4,
      extras: 1,
      totalRuns: 5,
      isLegalDelivery: false,
    });

    expect(mapSportmonksWicketType('Clean Bowled', true)).toBe('BOWLED');
    expect(mapSportmonksWicketType('Catch Out (Sub)', true)).toBe('CAUGHT');
    expect(mapSportmonksWicketType('Run Out', true)).toBe('RUN_OUT');
    expect(mapSportmonksWicketType('LBW', true)).toBe('LBW');

    expect(parseBallOverAndDelivery(1.6, 11)).toEqual({
      overNumber: 1,
      deliveryNumber: 6,
    });
    expect(parseBallOverAndDelivery(0.1, 0)).toEqual({
      overNumber: 0,
      deliveryNumber: 1,
    });
  });

  it('sanitizes Sportmonks API token from thrown errors and /api/health', async () => {
    const fakeToken = 'secret_test_sportmonks_token_123';
    const mockFetch = vi.fn().mockRejectedValue(
      new Error(
        `Request to https://cricket.sportmonks.com/api/v2.0/livescores?api_token=${fakeToken} failed`
      )
    );

    await expect(
      sportmonksClient.fetchLiveScores({
        apiToken: fakeToken,
        baseUrl: 'https://cricket.sportmonks.com/api/v2.0',
        fetchImpl: mockFetch,
      })
    ).rejects.toThrow(/\[REDACTED\]/);

    await expect(
      sportmonksClient.fetchLiveScores({
        apiToken: fakeToken,
        baseUrl: 'https://cricket.sportmonks.com/api/v2.0',
        fetchImpl: mockFetch,
      })
    ).rejects.not.toThrow(fakeToken);

    const app = createApp({ enableRateLimiter: false });
    const healthRes = await request(app).get('/api/health');
    expect(healthRes.status).toBe(HTTP_STATUS.OK);
    expect(healthRes.body.sportmonksApiToken).toBeUndefined();
    expect(healthRes.body.workers?.sportmonksSync).toBeDefined();
  });

  it('enforces ADMIN role on POST /api/admin/sync/sportmonks', async () => {
    process.env.JWT_SECRET = 'test_jwt_secret_for_sportmonks_suite';
    const app = createApp({ enableRateLimiter: false });

    const unauth = await request(app).post('/api/admin/sync/sportmonks');
    expect(unauth.status).toBe(HTTP_STATUS.UNAUTHORIZED);

    const userId = '507f1f77bcf86cd799439011';
    const adminId = '507f1f77bcf86cd799439012';
    vi.spyOn(User, 'findById').mockImplementation(async (id) => ({
      _id: id,
      id: String(id),
      role: String(id) === adminId ? 'ADMIN' : 'USER',
    }));

    const userToken = signAuthToken({
      userId,
      role: 'USER',
    });
    const forbidden = await request(app)
      .post('/api/admin/sync/sportmonks')
      .set('Authorization', `Bearer ${userToken}`);
    expect(forbidden.status).toBe(HTTP_STATUS.FORBIDDEN);

    const adminToken = signAuthToken({
      userId: adminId,
      role: 'ADMIN',
    });
    const adminRes = await request(app)
      .post('/api/admin/sync/sportmonks')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminRes.status).toBe(HTTP_STATUS.OK);
    expect(adminRes.body.success).toBe(true);
    expect(adminRes.body.skipped).toBe(true);
  });
});

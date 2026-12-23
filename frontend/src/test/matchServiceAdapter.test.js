import { afterEach, describe, expect, it, vi } from 'vitest';

describe('matchService backend API adapter', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it('adapts live, upcoming, and scorecard responses from Phase 3 backend', async () => {
    vi.stubEnv('VITE_API_BASE_URL', 'http://localhost:5000/api');
    vi.resetModules();

    const mockTeamA = {
      _id: '665000000000000000000001',
      name: 'India',
      shortName: 'IND',
      primaryColor: '#0284C7',
    };
    const mockTeamB = {
      _id: '665000000000000000000002',
      name: 'Australia',
      shortName: 'AUS',
      primaryColor: '#D97706',
    };
    const mockMatchDoc = {
      _id: '665000000000000000000010',
      title: '[Demo] India vs Australia',
      shortTitle: 'IND vs AUS',
      format: 'T20',
      status: 'LIVE',
      isDemo: true,
      venue: 'MCG',
      city: 'Melbourne',
      startTime: new Date().toISOString(),
      teamA: mockTeamA,
      teamB: mockTeamB,
      inningsSummary: [
        {
          _id: '665000000000000000000020',
          inningsNumber: 1,
          battingTeam: mockTeamA,
          bowlingTeam: mockTeamB,
          totalRuns: 176,
          wickets: 4,
          overs: '17.2',
          runRate: '10.15',
          extras: 5,
          inningsStatus: 'IN_PROGRESS',
        },
      ],
    };

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url) => {
        if (String(url).includes('/matches/live')) {
          return new Response(
            JSON.stringify({ success: true, matches: [mockMatchDoc] }),
            { status: 200 }
          );
        }
        if (String(url).includes('/scorecard')) {
          return new Response(
            JSON.stringify({
              success: true,
              match: mockMatchDoc,
              innings: mockMatchDoc.inningsSummary,
            }),
            { status: 200 }
          );
        }
        return new Response(JSON.stringify({ success: true, matches: [] }), {
          status: 200,
        });
      })
    );

    const { fetchLiveMatches, fetchMatchCentreData } = await import(
      '../services/matchService'
    );

    const live = await fetchLiveMatches();
    expect(live).toHaveLength(1);
    expect(live[0].homeTeam.score).toBe('176/4');
    expect(live[0].homeTeam.overs).toBe('17.2');
    expect(live[0].isDemo).toBe(true);

    const centre = await fetchMatchCentreData(mockMatchDoc._id);
    expect(centre.match.id).toBe(mockMatchDoc._id);
    expect(centre.details.inningsSummary).toHaveLength(1);
    expect(centre.details.inningsSummary[0].totalRuns).toBe(176);
  });
});

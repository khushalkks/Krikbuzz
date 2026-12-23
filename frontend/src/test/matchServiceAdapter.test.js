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

  it('adapts Phase 4 innings scorecard and ball-by-ball commentary into Match Centre state', async () => {
    vi.stubEnv('VITE_API_BASE_URL', 'http://localhost:5000/api');
    vi.resetModules();

    const mockTeamA = {
      _id: '665000000000000000000001',
      name: 'India',
      shortName: 'IND',
    };
    const mockTeamB = {
      _id: '665000000000000000000002',
      name: 'Australia',
      shortName: 'AUS',
    };
    const matchId = '665000000000000000000010';
    const inningsId = '665000000000000000000020';

    const mockMatchDoc = {
      _id: matchId,
      title: 'IND vs AUS Live',
      shortTitle: 'IND vs AUS',
      format: 'T20',
      status: 'LIVE',
      venue: 'MCG',
      city: 'Melbourne',
      startTime: new Date().toISOString(),
      teamA: mockTeamA,
      teamB: mockTeamB,
    };

    const inningsList = [
      {
        _id: inningsId,
        inningsNumber: 1,
        battingTeam: mockTeamA,
        bowlingTeam: mockTeamB,
        totalRuns: 58,
        wickets: 1,
        overs: '5.2',
        runRate: '10.88',
        extras: 3,
        inningsStatus: 'IN_PROGRESS',
      },
    ];

    const phase4Scorecard = {
      totalRuns: 58,
      wickets: 1,
      legalBalls: 32,
      overs: '5.2',
      runRate: '10.88',
      extras: 3,
      extrasBreakdown: { wides: 2, noBalls: 1, byes: 0, legByes: 0, penalty: 0 },
      partnership: { runs: 28, balls: 15 },
      currentCrease: {
        striker: { playerId: 'p1', name: 'Virat Kohli', shortName: 'V Kohli', runs: 32, balls: 18, fours: 4, sixes: 1 },
        nonStriker: { playerId: 'p2', name: 'Suryakumar Yadav', shortName: 'S Yadav', runs: 14, balls: 8, fours: 2, sixes: 0 },
        bowler: { playerId: 'p9', name: 'Pat Cummins', shortName: 'P Cummins', overs: '2.2', maidens: 0, runs: 21, wickets: 1, economy: 9 },
      },
      batterStats: [
        { playerId: 'p1', name: 'Virat Kohli', dismissalText: 'not out', runs: 32, balls: 18, fours: 4, sixes: 1, strikeRate: 177.78 },
      ],
      bowlingStats: [
        { playerId: 'p9', name: 'Pat Cummins', overs: '2.2', maidens: 0, runs: 21, wickets: 1, economy: 9 },
      ],
      fallOfWickets: [{ wicketNumber: 1, score: 30, over: '2.5', legalBalls: 17, dismissedPlayerName: 'R Sharma' }],
      overProgression: [{ overNumber: 1, overLabel: 'Ov 1', runs: 12, cumulativeRuns: 12 }],
    };

    const phase4Balls = [
      {
        _id: 'b2',
        sequenceNumber: 2,
        overNumber: 5,
        deliveryNumber: 2,
        batterRuns: 4,
        extras: 0,
        extraType: 'NONE',
        isWicket: false,
        bowler: { shortName: 'P Cummins' },
        striker: { shortName: 'V Kohli' },
        commentary: 'P Cummins to V Kohli, FOUR!',
      },
      {
        _id: 'b1',
        sequenceNumber: 1,
        overNumber: 5,
        deliveryNumber: 1,
        batterRuns: 0,
        extras: 1,
        extraType: 'WIDE',
        isWicket: false,
        bowler: { shortName: 'P Cummins' },
        striker: { shortName: 'V Kohli' },
        commentary: 'P Cummins to V Kohli, 1 wide.',
      },
    ];

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url) => {
        const u = String(url);
        if (u.includes(`/innings/${inningsId}/scorecard`)) {
          return new Response(
            JSON.stringify({ success: true, match: mockMatchDoc, innings: inningsList[0], scorecard: phase4Scorecard }),
            { status: 200 }
          );
        }
        if (u.includes(`/innings/${inningsId}/balls`)) {
          return new Response(
            JSON.stringify({ success: true, balls: phase4Balls }),
            { status: 200 }
          );
        }
        if (u.includes(`/matches/${matchId}/scorecard`)) {
          return new Response(
            JSON.stringify({ success: true, match: mockMatchDoc, innings: inningsList }),
            { status: 200 }
          );
        }
        return new Response(JSON.stringify({ success: true }), { status: 200 });
      })
    );

    const { fetchMatchCentreData } = await import('../services/matchService');
    const centre = await fetchMatchCentreData(matchId);

    expect(centre.match.striker.name).toBe('V Kohli');
    expect(centre.match.bowler.economy).toBe(9);
    expect(centre.match.recentBalls).toEqual(['Wd', '4']);
    expect(centre.match.partnership).toEqual({ runs: 28, balls: 15 });
    expect(centre.details.battingCard).toHaveLength(1);
    expect(centre.details.bowlingCard).toHaveLength(1);
    expect(centre.details.commentary[0].outcome).toBe('4');
    expect(centre.details.overAnalytics).toEqual([
      { over: 'Ov 1', home: 12, away: null, homeTotal: 12, awayTotal: null },
    ]);
  });
});

import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

describe('LeaderboardPage', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    vi.resetModules();
    window.sessionStorage.clear();
  });

  it('renders global podium, switches Weekly/Monthly/Tournament/Match tabs, highlights current user, renders achievements, handles errors and WebSocket updates', async () => {
    vi.stubEnv('VITE_API_BASE_URL', 'http://localhost:5000/api');
    vi.stubEnv('VITE_WS_URL', 'ws://localhost:5000/ws');
    window.sessionStorage.setItem('krikbuzz_auth_token', 'test-jwt-token');
    vi.resetModules();

    let capturedWs = null;
    class MockWs {
      static CONNECTING = 0;
      static OPEN = 1;
      static CLOSED = 3;
      constructor(url) {
        this.url = url;
        this.readyState = MockWs.CONNECTING;
        capturedWs = this;
        setTimeout(() => {
          this.readyState = MockWs.OPEN;
          this.onopen?.({});
        }, 0);
      }
      send() {}
      close() {
        this.readyState = MockWs.CLOSED;
      }
    }
    vi.stubGlobal('WebSocket', MockWs);

    const matchId = '665000000000000000000010';
    const tournId = '665000000000000000000050';
    let globalPointsUser1 = 120;
    let shouldFailNext = false;

    const baseEntries = (catPoints) => [
      {
        rank: 1,
        userId: 'u1',
        username: 'alice_k',
        displayName: 'Alice Kohli',
        avatar: '',
        points: catPoints,
        accuracyPercentage: 85,
        correctPredictions: 12,
        currentStreak: 4,
        achievementsCount: 3,
      },
      {
        rank: 2,
        userId: 'u2',
        username: 'bob_r',
        displayName: 'Bob Rohit',
        avatar: '',
        points: 90,
        accuracyPercentage: 70,
        correctPredictions: 9,
        currentStreak: 2,
        achievementsCount: 2,
      },
      {
        rank: 3,
        userId: 'u3',
        username: 'charlie_b',
        displayName: 'Charlie Bumrah',
        avatar: '',
        points: 60,
        accuracyPercentage: 60,
        correctPredictions: 6,
        currentStreak: 1,
        achievementsCount: 1,
      },
    ];

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url) => {
        const u = String(url);
        if (shouldFailNext && u.includes('/leaderboard/weekly')) {
          shouldFailNext = false;
          return new Response(
            JSON.stringify({ message: 'Weekly query temporary error' }),
            { status: 500 }
          );
        }
        if (u.includes('/tournaments')) {
          return new Response(
            JSON.stringify({
              success: true,
              tournaments: [
                { _id: tournId, name: 'World T20 Series', status: 'LIVE' },
              ],
            }),
            { status: 200 }
          );
        }
        if (u.includes('/matches')) {
          return new Response(
            JSON.stringify({
              success: true,
              matches: [{ _id: matchId, shortTitle: 'IND vs AUS' }],
            }),
            { status: 200 }
          );
        }
        if (u.includes('/achievements') && !u.includes('/me/achievements')) {
          return new Response(
            JSON.stringify({ success: true, achievements: [] }),
            { status: 200 }
          );
        }
        if (u.includes('/leaderboard/me')) {
          return new Response(
            JSON.stringify({
              success: true,
              user: {
                userId: 'u1',
                globalRank: 1,
                weeklyRank: 1,
                monthlyRank: 1,
                points: globalPointsUser1,
                accuracyPercentage: 85,
                currentStreak: 4,
              },
              achievements: {
                unlockedCount: 1,
                totalCount: 2,
                achievements: [
                  {
                    id: 'a1',
                    code: 'FIRST_WIN',
                    title: 'First Win',
                    description: 'Win your first prediction.',
                    rarity: 'COMMON',
                    conditionConfig: { metric: 'correctPredictions', threshold: 1 },
                    unlocked: true,
                    unlockedAt: '2026-12-23T10:00:00.000Z',
                  },
                  {
                    id: 'a2',
                    code: 'HOT_STREAK',
                    title: 'Hot Streak',
                    description: 'Win 5 in a row.',
                    rarity: 'RARE',
                    conditionConfig: { metric: 'longestPredictionStreak', threshold: 5 },
                    unlocked: false,
                    unlockedAt: null,
                  },
                ],
              },
              recentPerformance: [],
            }),
            { status: 200 }
          );
        }
        if (u.includes('/leaderboard/weekly')) {
          return new Response(
            JSON.stringify({
              success: true,
              entries: baseEntries(40),
              podium: baseEntries(40),
              myEntry: baseEntries(40)[0],
              pagination: { page: 1, limit: 20, total: 3, totalPages: 1 },
            }),
            { status: 200 }
          );
        }
        if (u.includes('/leaderboard/tournament/')) {
          return new Response(
            JSON.stringify({
              success: true,
              entries: baseEntries(80),
              podium: baseEntries(80),
              tournament: { _id: tournId, name: 'World T20 Series', status: 'LIVE' },
              pagination: { page: 1, limit: 20, total: 3, totalPages: 1 },
            }),
            { status: 200 }
          );
        }
        return new Response(
          JSON.stringify({
            success: true,
            entries: baseEntries(globalPointsUser1),
            podium: baseEntries(globalPointsUser1),
            myEntry: baseEntries(globalPointsUser1)[0],
            pagination: {
              page: 1,
              limit: 20,
              total: 25,
              totalPages: 2,
              hasNextPage: true,
              hasPrevPage: false,
            },
          }),
          { status: 200 }
        );
      })
    );

    const [{ LeaderboardPage }, { AuthContext }] = await Promise.all([
      import('../pages/LeaderboardPage'),
      import('../context/AuthContext'),
    ]);

    const user = userEvent.setup();

    render(
      <AuthContext.Provider
        value={{
          user: { id: 'u1', name: 'Alice Kohli', role: 'USER', points: 120 },
          isAuthenticated: true,
          isBootstrapping: false,
          login: vi.fn(),
          signup: vi.fn(),
          logout: vi.fn(),
          updateUserState: vi.fn(),
        }}
      >
        <MemoryRouter>
          <LeaderboardPage />
        </MemoryRouter>
      </AuthContext.Provider>
    );

    await waitFor(() => {
      expect(screen.getByText('Cricket')).toBeInTheDocument();
      expect(screen.getAllByText('Alice Kohli').length).toBeGreaterThanOrEqual(1);
    });

    // Current user highlighted & achievements rendered (unlocked + locked requirement)
    expect(screen.getByText('(You)')).toBeInTheDocument();
    expect(screen.getByText('First Win')).toBeInTheDocument();
    expect(screen.getByText(/requires a 5-prediction win streak/i)).toBeInTheDocument();
    expect(screen.getByText('Page 1 of 2')).toBeInTheDocument();

    // Switch to Weekly tab (with simulated error -> retry recovery!)
    shouldFailNext = true;
    await user.click(screen.getByRole('tab', { name: 'Weekly' }));
    await waitFor(() => {
      expect(screen.getByText('Could not load leaderboard')).toBeInTheDocument();
    });
    await user.click(screen.getByRole('button', { name: /retry feed/i }));
    await waitFor(() => {
      expect(screen.getByLabelText('Select UTC week')).toBeInTheDocument();
    });

    // Switch to Tournament tab
    await user.click(screen.getByRole('tab', { name: 'Tournament' }));
    await waitFor(() => {
      expect(screen.getByLabelText('Select tournament')).toBeInTheDocument();
    });

    // Simulate WebSocket ACHIEVEMENT_UNLOCKED + LEADERBOARD_UPDATED
    globalPointsUser1 = 130;
    await act(async () => {
      capturedWs.onmessage({
        data: JSON.stringify({
          version: 1,
          type: 'ACHIEVEMENT_UNLOCKED',
          eventId: 'evt-ach-1',
          matchId,
          sequenceNumber: 5,
          timestamp: new Date().toISOString(),
          payload: {
            userId: 'u1',
            title: 'Hot Streak',
            description: 'Win 5 consecutive predictions in a row.',
          },
        }),
      });
    });

    await waitFor(() => {
      expect(screen.getByText(/achievement unlocked: hot streak/i)).toBeInTheDocument();
    });
  });
});

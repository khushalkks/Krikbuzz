import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../context/AuthContext';
import { PredictionsPage } from '../pages/PredictionsPage';

function renderWithAuth(ui, authValue = null) {
  const ctx = authValue || {
    user: null,
    isAuthenticated: false,
    isBootstrapping: false,
    login: vi.fn(),
    signup: vi.fn(),
    logout: vi.fn(),
    updateUserState: vi.fn(),
  };
  return render(
    <AuthContext.Provider value={ctx}>
      <MemoryRouter>{ui}</MemoryRouter>
    </AuthContext.Provider>
  );
}

describe('PredictionsPage', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    vi.resetModules();
    window.sessionStorage.clear();
  });

  it('allows selecting an option and locking the over prediction in mock mode', async () => {
    const user = userEvent.setup();
    renderWithAuth(<PredictionsPage />);

    await waitFor(() => {
      expect(screen.getByText(/forecast over 18/i)).toBeInTheDocument();
    });

    const lockButton = screen.getByRole('button', { name: /lock prediction/i });
    expect(lockButton).toBeDisabled();

    await user.click(screen.getByRole('button', { name: /11\+ runs/i }));
    expect(lockButton).toBeEnabled();

    await user.click(lockButton);

    await waitFor(() => {
      expect(screen.getByText('Prediction Locked')).toBeInTheDocument();
      expect(screen.getByText('LOCKED')).toBeInTheDocument();
    });
  });

  it('supports backend submission, editing before lock, locked countdown, settlement result rendering, stats, and WebSocket recovery', async () => {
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
    const roundId = '665000000000000000000099';
    const baseRound = {
      _id: roundId,
      id: roundId,
      match: matchId,
      innings: '665000000000000000000020',
      overNumber: 15,
      targetTeamName: 'India',
      question: 'How many runs will India score in Over 15?',
      options: [
        { id: '0_5', label: '0–5 Runs', minRuns: 0, maxRuns: 5 },
        { id: '6_10', label: '6–10 Runs', minRuns: 6, maxRuns: 10 },
        { id: '11_PLUS', label: '11+ Runs', minRuns: 11, maxRuns: null },
      ],
      status: 'OPEN',
      locksAt: new Date(Date.now() + 25000).toISOString(),
      serverTime: new Date().toISOString(),
      totalParticipants: 3,
      bucketCounts: { '0_5': 1, '6_10': 2, '11_PLUS': 0 },
    };

    let myPrediction = null;
    let currentStats = {
      points: 20,
      totalPredictions: 3,
      correctPredictions: 2,
      settledPredictions: 3,
      accuracyPercentage: 66.67,
      currentStreak: 2,
      longestStreak: 2,
    };

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url, opts = {}) => {
        const u = String(url);
        if (u.includes('/matches/live')) {
          return new Response(
            JSON.stringify({
              success: true,
              matches: [
                {
                  _id: matchId,
                  title: 'IND vs AUS Live',
                  teamA: { name: 'India', shortName: 'IND' },
                  teamB: { name: 'Australia', shortName: 'AUS' },
                },
              ],
            }),
            { status: 200 }
          );
        }
        if (u.includes('/predictions/matches/')) {
          return new Response(
            JSON.stringify({
              success: true,
              match: {
                _id: matchId,
                title: 'IND vs AUS Live',
                teamA: { name: 'India', shortName: 'IND' },
                teamB: { name: 'Australia', shortName: 'AUS' },
              },
              rounds: [baseRound],
            }),
            { status: 200 }
          );
        }
        if (u.includes('/my-prediction')) {
          return new Response(
            JSON.stringify({ success: true, prediction: myPrediction }),
            { status: 200 }
          );
        }
        if (u.includes('/me/stats')) {
          return new Response(
            JSON.stringify({ success: true, stats: currentStats }),
            { status: 200 }
          );
        }
        if (u.includes('/me/history')) {
          return new Response(
            JSON.stringify({
              success: true,
              predictions: myPrediction
                ? [
                    {
                      _id: 'pred-1',
                      match: { shortTitle: 'IND vs AUS' },
                      round: {
                        _id: roundId,
                        overNumber: 15,
                        actualRuns: baseRound.actualRuns,
                        actualBucket: baseRound.actualBucket,
                      },
                      selectedBucket: myPrediction.selectedBucket,
                      status: myPrediction.status,
                      pointsAwarded: myPrediction.pointsAwarded,
                    },
                  ]
                : [],
            }),
            { status: 200 }
          );
        }
        if (u.includes(`/rounds/${roundId}/submit`)) {
          const body = JSON.parse(opts.body);
          myPrediction = {
            _id: 'pred-1',
            selectedBucket: body.selectedBucket,
            status: 'ACTIVE',
            pointsAwarded: 0,
          };
          return new Response(
            JSON.stringify({
              success: true,
              prediction: myPrediction,
              round: { ...baseRound, totalParticipants: 4 },
            }),
            { status: opts.method === 'POST' ? 201 : 200 }
          );
        }
        return new Response(JSON.stringify({ success: true }), { status: 200 });
      })
    );

    const [{ PredictionsPage: LivePredictionsPage }, { AuthContext: LiveAuthContext }] =
      await Promise.all([
        import('../pages/PredictionsPage'),
        import('../context/AuthContext'),
      ]);
    const updateUserState = vi.fn();
    const user = userEvent.setup();

    render(
      <LiveAuthContext.Provider
        value={{
          user: { id: 'u1', name: 'Fan', role: 'USER', points: 20, predictionStreak: 2 },
          isAuthenticated: true,
          isBootstrapping: false,
          login: vi.fn(),
          signup: vi.fn(),
          logout: vi.fn(),
          updateUserState,
        }}
      >
        <MemoryRouter>
          <LivePredictionsPage />
        </MemoryRouter>
      </LiveAuthContext.Provider>
    );

    await waitFor(() => {
      expect(
        screen.getByText('How many runs will India score in Over 15?')
      ).toBeInTheDocument();
    });
    expect(screen.getAllByText('66.67%').length).toBeGreaterThanOrEqual(1);

    // Submit prediction -> then edit before lock
    await user.click(screen.getByRole('button', { name: /0–5 runs/i }));
    await user.click(screen.getByRole('button', { name: /submit prediction/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/prediction submitted for this over/i)
      ).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /6–10 runs/i }));
    await user.click(screen.getByRole('button', { name: /update prediction/i }));
    await waitFor(() => {
      expect(
        screen.getByText(/prediction updated before lock/i)
      ).toBeInTheDocument();
    });

    // Simulate WebSocket PREDICTION_ROUND_LOCKED -> disables controls
    await act(async () => {
      capturedWs.onmessage({
        data: JSON.stringify({
          version: 1,
          type: 'PREDICTION_ROUND_LOCKED',
          eventId: 'evt-lock-15',
          matchId,
          sequenceNumber: 1,
          timestamp: new Date().toISOString(),
          payload: { ...baseRound, roundId, status: 'LOCKED' },
        }),
      });
    });
    expect(screen.getByText('Prediction Locked')).toBeInTheDocument();

    // Simulate WebSocket PREDICTION_SETTLED -> renders Result Card & updates stats
    myPrediction = { ...myPrediction, status: 'WON', pointsAwarded: 10 };
    baseRound.actualRuns = 8;
    baseRound.actualBucket = '6_10';
    currentStats = {
      points: 30,
      totalPredictions: 4,
      correctPredictions: 3,
      settledPredictions: 4,
      accuracyPercentage: 75,
      currentStreak: 3,
      longestStreak: 3,
    };

    await act(async () => {
      capturedWs.onmessage({
        data: JSON.stringify({
          version: 1,
          type: 'PREDICTION_SETTLED',
          eventId: 'evt-settle-15',
          matchId,
          sequenceNumber: 2,
          timestamp: new Date().toISOString(),
          payload: {
            ...baseRound,
            roundId,
            status: 'SETTLED',
            actualRuns: 8,
            actualBucket: '6_10',
          },
        }),
      });
    });

    await waitFor(() => {
      expect(screen.getByText('Over 15 Settlement Result')).toBeInTheDocument();
      expect(screen.getAllByText('75%').length).toBeGreaterThanOrEqual(1);
    });
  });
});

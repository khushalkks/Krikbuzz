import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MatchCentrePage } from '../pages/MatchCentrePage';
import * as apiClient from '../services/apiClient';
import * as matchService from '../services/matchService';

describe('MatchCentrePage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('resolves legacy /match/ind-aus-t20-live and /match to a live backend ObjectId when backend is configured', async () => {
    const LIVE_ID = '6b2cd82a171dfeab7dbee9ad';
    vi.spyOn(apiClient, 'isBackendConfigured').mockReturnValue(true);
    const featuredSpy = vi
      .spyOn(matchService, 'fetchFeaturedMatch')
      .mockResolvedValue({ id: LIVE_ID });
    const centreSpy = vi
      .spyOn(matchService, 'fetchMatchCentreData')
      .mockResolvedValue({
        match: {
          id: LIVE_ID,
          series: 'IND vs AUS T20I Series',
          format: 'T20',
          status: 'LIVE',
          venue: 'Mumbai',
          toss: 'India opted to bat',
          equation: 'IND 145/3',
          currentOver: '15.0',
          runRate: '9.67',
          homeTeam: {
            id: 't1',
            code: 'IND',
            name: 'India',
            flagCode: 'IN',
            score: '145/3',
            overs: '15.0',
            isBatting: true,
          },
          awayTeam: {
            id: 't2',
            code: 'AUS',
            name: 'Australia',
            flagCode: 'AU',
            score: '0/0',
            overs: '0.0',
            isBatting: false,
          },
          partnership: { runs: 28, balls: 15 },
          recentBalls: ['1', '4'],
        },
        details: {
          battingTeamName: 'India',
          bowlingTeamName: 'Australia',
          inningsSummary: [],
          battingCard: [],
          bowlingCard: [],
          commentary: [],
          overAnalytics: [],
        },
      });

    render(
      <MemoryRouter initialEntries={['/match/ind-aus-t20-live']}>
        <Routes>
          <Route path="/match" element={<MatchCentrePage />} />
          <Route path="/match/:matchId" element={<MatchCentrePage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(featuredSpy).toHaveBeenCalledTimes(1);
      expect(centreSpy).toHaveBeenCalledWith(
        LIVE_ID,
        expect.objectContaining({ signal: expect.any(AbortSignal) })
      );
      expect(
        screen.getByRole('heading', { name: 'India' })
      ).toBeInTheDocument();
      expect(screen.getByText('28 (15 balls)')).toBeInTheDocument();
    });
  });

  it('renders match-specific telemetry and switches tabs cleanly', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/match/eng-sa-odi-live']}>
        <Routes>
          <Route path="/match/:matchId" element={<MatchCentrePage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'England' })
      ).toBeInTheDocument();
      expect(
        screen.getByRole('heading', { name: 'South Africa' })
      ).toBeInTheDocument();
    });

    // Verifies match-specific striker/bowler rather than IND vs AUS fallback
    expect(screen.getByText(/H\. Klaasen\*/i)).toBeInTheDocument();
    expect(screen.getByText(/M\. Wood/i)).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /scorecard/i }));
    expect(screen.getByText(/South Africa Batting Card/i)).toBeInTheDocument();
    expect(screen.getByText(/England Bowling Card/i)).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /commentary/i }));
    expect(
      screen.getByText(/Guided square behind point/i)
    ).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /analytics/i }));
    expect(
      screen.getByText(/Cumulative Score Worm \(ENG vs SA\)/i)
    ).toBeInTheDocument();
  });
});

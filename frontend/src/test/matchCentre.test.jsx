import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { MatchCentrePage } from '../pages/MatchCentrePage';

describe('MatchCentrePage', () => {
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

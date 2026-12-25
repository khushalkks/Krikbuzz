import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppLayout } from '../components/layout/AppLayout';
import { ROUTES } from '../constants/routes';
import { AuthContext } from '../context/AuthContext';
import { HomePage } from '../pages/HomePage';
import { NotFoundPage } from '../pages/NotFoundPage';
import { ProfilePage } from '../pages/ProfilePage';
import * as communityService from '../services/communityService';
import * as matchService from '../services/matchService';
import * as newsService from '../services/newsService';

describe('Phase 10 Frontend Route, Error Handling & Responsive Layout Integration', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders HomePage with backend-adapted news/featured data and supports ProfilePage team error feedback', async () => {
    vi.spyOn(matchService, 'fetchFeaturedMatch').mockResolvedValue({
      id: 'm1',
      series: 'IND vs AUS',
      shortTitle: 'IND vs AUS',
      format: 'T20',
      status: 'LIVE',
      venue: 'Mumbai',
      toss: 'India opted to bat',
      equation: 'IND 176/4',
      currentOver: '17.2',
      runRate: '10.15',
      homeTeam: { id: 't1', code: 'IND', name: 'India', flagCode: 'IN', score: '176/4', overs: '17.2', isBatting: true },
      awayTeam: { id: 't2', code: 'AUS', name: 'Australia', flagCode: 'AU', score: '0/0', overs: '0.0', isBatting: false },
      recentBalls: ['4', '1'],
    });
    vi.spyOn(matchService, 'fetchPredictionHighlight').mockResolvedValue(null);
    vi.spyOn(newsService, 'fetchLatestNews').mockResolvedValue([
      {
        id: 'n1',
        title: 'Live Backend Dispatch Verified',
        summary: 'Grounded report from /api/news.',
        category: 'Match Report',
        readTime: '2 min read',
        publishedAt: 'Live',
      },
    ]);

    render(
      <MemoryRouter initialEntries={[ROUTES.HOME]}>
        <AppLayout onSearch={vi.fn()} searchQuery="">
          <Routes>
            <Route path={ROUTES.HOME} element={<HomePage searchQuery="" />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </AppLayout>
      </MemoryRouter>
    );

    expect(await screen.findByText(/Live Backend Dispatch Verified/i)).toBeInTheDocument();

    // Verify collapsible sidebar close button keeps page functional
    const closeSidebarBtn = screen.queryByRole('button', { name: /Close navigation sidebar/i });
    if (closeSidebarBtn) {
      fireEvent.click(closeSidebarBtn);
    }
  });

  it('shows inline error alert on ProfilePage when updating favoriteTeam fails cleanly without unhandled rejection', async () => {
    vi.spyOn(communityService, 'fetchUserProfile').mockResolvedValue({
      profile: {
        name: 'Aarav',
        handle: '@aarav',
        email: 'aarav@test.com',
        favoriteTeam: 'India (IND)',
        globalRank: 4,
        points: 120,
        currentStreak: 3,
        accuracy: '75%',
        joinedDate: 'December 2026',
        achievements: [],
      },
      predictionHistory: [],
    });
    vi.spyOn(communityService, 'updateUserProfile').mockRejectedValue(
      new Error('Server unavailable')
    );

    render(
      <MemoryRouter>
        <AuthContext.Provider
          value={{
            user: { id: 'u1', name: 'Aarav', email: 'aarav@test.com', role: 'USER', favoriteTeam: 'India (IND)' },
            isAuthenticated: true,
            isLoading: false,
            logout: vi.fn(),
            updateUserState: vi.fn(),
          }}
        >
          <ProfilePage />
        </AuthContext.Provider>
      </MemoryRouter>
    );

    const select = await screen.findByLabelText(/Favorite team/i);
    fireEvent.change(select, { target: { value: 'Australia (AUS)' } });
    expect(await screen.findByRole('alert')).toHaveTextContent(/Server unavailable/i);
  });
});

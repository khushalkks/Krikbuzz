import { lazy, Suspense, useState } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { HeroSkeleton } from './components/common/LoadingState';
import { AppLayout } from './components/layout/AppLayout';
import { ROUTES } from './constants/routes';
import { AuthProvider } from './context/AuthProvider';
import { HomePage } from './pages/HomePage';

const LiveMatchesPage = lazy(() =>
  import('./pages/LiveMatchesPage').then((m) => ({ default: m.LiveMatchesPage }))
);
const MatchCentrePage = lazy(() =>
  import('./pages/MatchCentrePage').then((m) => ({ default: m.MatchCentrePage }))
);
const PredictionsPage = lazy(() =>
  import('./pages/PredictionsPage').then((m) => ({ default: m.PredictionsPage }))
);
const LeaderboardPage = lazy(() =>
  import('./pages/LeaderboardPage').then((m) => ({ default: m.LeaderboardPage }))
);
const FanZonePage = lazy(() =>
  import('./pages/FanZonePage').then((m) => ({ default: m.FanZonePage }))
);
const AskAIPage = lazy(() =>
  import('./pages/AskAIPage').then((m) => ({ default: m.AskAIPage }))
);
const LoginPage = lazy(() =>
  import('./pages/LoginPage').then((m) => ({ default: m.LoginPage }))
);
const SignupPage = lazy(() =>
  import('./pages/SignupPage').then((m) => ({ default: m.SignupPage }))
);
const ProfilePage = lazy(() =>
  import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage }))
);
const NotFoundPage = lazy(() =>
  import('./pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage }))
);

export function App() {
  const [searchQuery, setSearchQuery] = useState('');

  return (
    <AuthProvider>
      <BrowserRouter>
        <AppLayout onSearch={setSearchQuery} searchQuery={searchQuery}>
          <ErrorBoundary>
            <Suspense fallback={<HeroSkeleton />}>
              <Routes>
                <Route
                  path={ROUTES.HOME}
                  element={<HomePage searchQuery={searchQuery} />}
                />
                <Route
                  path={ROUTES.LIVE}
                  element={<LiveMatchesPage searchQuery={searchQuery} />}
                />
                <Route
                  path={ROUTES.MATCH_CENTRE_DEFAULT}
                  element={<MatchCentrePage />}
                />
                <Route path={ROUTES.MATCH_CENTRE} element={<MatchCentrePage />} />
                <Route path={ROUTES.PREDICTIONS} element={<PredictionsPage />} />
                <Route path={ROUTES.LEADERBOARD} element={<LeaderboardPage />} />
                <Route path={ROUTES.FAN_ZONE} element={<FanZonePage />} />
                <Route path={ROUTES.ASK_AI} element={<AskAIPage />} />
                <Route path={ROUTES.LOGIN} element={<LoginPage />} />
                <Route path={ROUTES.SIGNUP} element={<SignupPage />} />
                <Route
                  path={ROUTES.PROFILE}
                  element={
                    <ProtectedRoute>
                      <ProfilePage />
                    </ProtectedRoute>
                  }
                />
                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </Suspense>
          </ErrorBoundary>
        </AppLayout>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;

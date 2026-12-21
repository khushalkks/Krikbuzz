import { useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from './components/layout/AppLayout';
import { ROUTES } from './constants/routes';
import { HomePage } from './pages/HomePage';
import { StagePlaceholderPage } from './pages/StagePlaceholderPage';

export function App() {
  const [searchQuery, setSearchQuery] = useState('');

  return (
    <BrowserRouter>
      <AppLayout onSearch={setSearchQuery}>
        <Routes>
          <Route
            path={ROUTES.HOME}
            element={<HomePage searchQuery={searchQuery} />}
          />
          <Route
            path={ROUTES.MATCH_CENTRE}
            element={
              <StagePlaceholderPage
                title="Match Centre"
                description="Full live scoreboard, ball-by-ball commentary, scorecard tables, and Recharts momentum analytics are queued for Stage 2 after your approval."
              />
            }
          />
          <Route
            path={ROUTES.PREDICTIONS}
            element={
              <StagePlaceholderPage
                title="Next-Over Predictions"
                description="Interactive 0-5, 6-10, and 11+ over predictions with lock timers and user points history are queued for Stage 2 after your approval."
              />
            }
          />
          <Route
            path={ROUTES.LEADERBOARD}
            element={
              <StagePlaceholderPage
                title="Fan Leaderboard"
                description="Top 3 podium and ranked predictor accuracy standings are queued for Stage 2 after your approval."
              />
            }
          />
          <Route
            path={ROUTES.FAN_ZONE}
            element={
              <StagePlaceholderPage
                title="Live Fan Zone"
                description="Real-time stadium fan chat, online fan count, and timestamped reactions are queued for Stage 2 after your approval."
              />
            }
          />
          <Route
            path={ROUTES.ASK_AI}
            element={
              <StagePlaceholderPage
                title="Ask Krikbuzz AI"
                description="Cricket AI chat assistant with suggested tactical prompts and chat history is queued for Stage 2 after your approval."
              />
            }
          />
          <Route
            path={ROUTES.LOGIN}
            element={
              <StagePlaceholderPage
                title="Sign In"
                description="Responsive authentication with form validation is queued for Stage 2 after your approval."
              />
            }
          />
          <Route
            path={ROUTES.SIGNUP}
            element={
              <StagePlaceholderPage
                title="Create Account"
                description="Responsive signup flow with form validation is queued for Stage 2 after your approval."
              />
            }
          />
          <Route
            path={ROUTES.PROFILE}
            element={
              <StagePlaceholderPage
                title="User Profile"
                description="Player profile details, prediction history, and achievement cards are queued for Stage 2 after your approval."
              />
            }
          />
          <Route path="*" element={<Navigate to={ROUTES.HOME} replace />} />
        </Routes>
      </AppLayout>
    </BrowserRouter>
  );
}

export default App;

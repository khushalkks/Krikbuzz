export const ROUTES = {
  HOME: '/',
  MATCH_CENTRE: '/match/:matchId',
  MATCH_CENTRE_DEFAULT: '/match/ind-aus-t20-live',
  PREDICTIONS: '/predictions',
  LEADERBOARD: '/leaderboard',
  FAN_ZONE: '/fan-zone',
  ASK_AI: '/ask-ai',
  LOGIN: '/login',
  SIGNUP: '/signup',
  PROFILE: '/profile',
};

export const SIDEBAR_NAV_ITEMS = [
  {
    id: 'home',
    label: 'Broadcast Home',
    path: ROUTES.HOME,
    icon: 'Radio',
    badge: null,
  },
  {
    id: 'match-centre',
    label: 'Match Centre',
    path: ROUTES.MATCH_CENTRE_DEFAULT,
    icon: 'Activity',
    badge: 'LIVE',
  },
  {
    id: 'predictions',
    label: 'Predictions',
    path: ROUTES.PREDICTIONS,
    icon: 'Target',
    badge: 'HOT',
  },
  {
    id: 'leaderboard',
    label: 'Leaderboard',
    path: ROUTES.LEADERBOARD,
    icon: 'Trophy',
    badge: null,
  },
  {
    id: 'fan-zone',
    label: 'Fan Zone',
    path: ROUTES.FAN_ZONE,
    icon: 'MessageSquare',
    badge: '2.4k',
  },
  {
    id: 'ask-ai',
    label: 'Ask AI',
    path: ROUTES.ASK_AI,
    icon: 'Sparkles',
    badge: 'AI',
  },
];

export const ACCOUNT_NAV_ITEMS = [
  {
    id: 'profile',
    label: 'My Profile',
    path: ROUTES.PROFILE,
    icon: 'User',
  },
  {
    id: 'login',
    label: 'Sign In',
    path: ROUTES.LOGIN,
    icon: 'LogIn',
  },
];

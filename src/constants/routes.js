export const ROUTES = {
  HOME: '/',
  LIVE: '/live',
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
    label: 'Project Overview',
    path: ROUTES.HOME,
    icon: 'Compass',
    tone: 'emerald',
    badge: null,
  },
  {
    id: 'live',
    label: 'Live Scores Hub',
    path: ROUTES.LIVE,
    icon: 'Radio',
    tone: 'coral',
    badge: '3 LIVE',
  },
  {
    id: 'match-centre',
    label: 'Match Centre',
    path: ROUTES.MATCH_CENTRE_DEFAULT,
    icon: 'Activity',
    tone: 'ocean',
    badge: 'HD',
  },
  {
    id: 'predictions',
    label: 'Over Predictions',
    path: ROUTES.PREDICTIONS,
    icon: 'Target',
    tone: 'teal',
    badge: 'OPEN',
  },
  {
    id: 'leaderboard',
    label: 'Leaderboard',
    path: ROUTES.LEADERBOARD,
    icon: 'Trophy',
    tone: 'amber',
    badge: null,
  },
  {
    id: 'fan-zone',
    label: 'Live Fan Zone',
    path: ROUTES.FAN_ZONE,
    icon: 'MessageSquare',
    tone: 'rose',
    badge: '2.4k',
  },
  {
    id: 'ask-ai',
    label: 'Ask Krikbuzz AI',
    path: ROUTES.ASK_AI,
    icon: 'Sparkles',
    tone: 'violet',
    badge: 'AI',
  },
];

export const ACCOUNT_NAV_ITEMS = [
  {
    id: 'profile',
    label: 'My Profile',
    path: ROUTES.PROFILE,
    icon: 'User',
    tone: 'ocean',
  },
  {
    id: 'login',
    label: 'Sign In',
    path: ROUTES.LOGIN,
    icon: 'LogIn',
    tone: 'emerald',
  },
];

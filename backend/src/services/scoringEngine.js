import {
  BOWLER_CREDITED_WICKETS,
  EXTRA_TYPES,
  LEGAL_EXTRA_TYPES,
  WICKET_TYPES,
} from '../constants/appConstants.js';
import {
  calculateRunRate,
  formatOversFromLegalBalls,
} from '../models/Innings.js';
import { ApiError } from '../utils/ApiError.js';

const VALID_BATTER_RUNS = new Set([0, 1, 2, 3, 4, 6]);

const ALLOWED_WICKETS_BY_EXTRA = Object.freeze({
  NONE: new Set(WICKET_TYPES),
  WIDE: new Set([
    'RUN_OUT',
    'STUMPED',
    'HIT_WICKET',
    'RETIRED_HURT',
    'RETIRED_OUT',
  ]),
  NO_BALL: new Set(['RUN_OUT', 'RETIRED_HURT', 'RETIRED_OUT']),
  BYE: new Set(['RUN_OUT', 'RETIRED_HURT', 'RETIRED_OUT']),
  LEG_BYE: new Set(['RUN_OUT', 'RETIRED_HURT', 'RETIRED_OUT']),
  PENALTY: new Set(['RETIRED_HURT', 'RETIRED_OUT']),
});

export function toNumericOvers(legalBalls = 0) {
  const safeBalls = Math.max(0, Math.floor(Number(legalBalls) || 0));
  const completedOvers = Math.floor(safeBalls / 6);
  const remainingBalls = safeBalls % 6;
  return Number((completedOvers + remainingBalls / 10).toFixed(1));
}

export function calculateStrikeRate(runs = 0, ballsFaced = 0) {
  if (!ballsFaced || ballsFaced <= 0) return 0;
  return Number(((runs / ballsFaced) * 100).toFixed(2));
}

export function calculateEconomy(runsConceded = 0, legalBallsBowled = 0) {
  if (!legalBallsBowled || legalBallsBowled <= 0) return 0;
  return Number(((runsConceded / legalBallsBowled) * 6).toFixed(2));
}

export function doesWicketCreditBowler(wicketType) {
  return Boolean(wicketType && BOWLER_CREDITED_WICKETS.includes(wicketType));
}

export function doesWicketCountForTeam(wicketType) {
  return Boolean(wicketType && wicketType !== 'RETIRED_HURT');
}

export function doesBatterFaceBall(extraType) {
  return extraType !== 'WIDE' && extraType !== 'PENALTY';
}


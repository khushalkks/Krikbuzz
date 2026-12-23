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

export function calculateBowlerConcededRuns(ball) {
  const batterRuns = Number(ball.batterRuns) || 0;
  const extras = Number(ball.extras) || 0;
  if (ball.extraType === 'WIDE' || ball.extraType === 'NO_BALL') {
    return batterRuns + extras;
  }
  return batterRuns;
}

export function formatDismissalText(ball, playersById = {}) {
  if (!ball.isWicket || !ball.wicketType) return 'not out';
  const bowlerName =
    playersById[String(ball.bowler)]?.shortName ||
    playersById[String(ball.bowler)]?.fullName ||
    'Bowler';
  const fielderName =
    (ball.fielder &&
      (playersById[String(ball.fielder)]?.shortName ||
        playersById[String(ball.fielder)]?.fullName)) ||
    null;

  switch (ball.wicketType) {
    case 'BOWLED':
      return `b ${bowlerName}`;
    case 'CAUGHT':
      return fielderName
        ? `c ${fielderName} b ${bowlerName}`
        : `c & b ${bowlerName}`;
    case 'LBW':
      return `lbw b ${bowlerName}`;
    case 'STUMPED':
      return fielderName
        ? `st ${fielderName} b ${bowlerName}`
        : `st b ${bowlerName}`;
    case 'HIT_WICKET':
      return `hit wicket b ${bowlerName}`;
    case 'RUN_OUT':
      return fielderName ? `run out (${fielderName})` : 'run out';
    case 'RETIRED_HURT':
      return 'retired hurt';
    case 'RETIRED_OUT':
      return 'retired out';
    default:
      return ball.wicketType.toLowerCase().replace(/_/g, ' ');
  }
}

export function validateAndComputeDelivery(input, legalBallsBefore = 0) {
  const extraType = input.extraType || 'NONE';
  if (!EXTRA_TYPES.includes(extraType)) {
    throw new ApiError('Unsupported extraType', 400);
  }

  const batterRuns = Number(input.batterRuns ?? 0);
  if (!VALID_BATTER_RUNS.has(batterRuns)) {
    throw new ApiError(
      'batterRuns must be one of 0, 1, 2, 3, 4, or 6',
      400
    );
  }

  if (String(input.striker) === String(input.nonStriker)) {
    throw new ApiError('striker and nonStriker must be different players', 400);
  }

  let extras =
    input.extras === undefined || input.extras === null
      ? null
      : Number(input.extras);

  if (extraType === 'NONE') {
    if (extras !== null && extras !== 0) {
      throw new ApiError('extras must be 0 when extraType is NONE', 400);
    }
    extras = 0;
  } else if (extraType === 'WIDE') {
    if (batterRuns !== 0) {
      throw new ApiError('batterRuns must be 0 on a WIDE delivery', 400);
    }
    extras = extras === null ? 1 : extras;
    if (!Number.isInteger(extras) || extras < 1) {
      throw new ApiError('WIDE delivery requires at least 1 extra run', 400);
    }
  } else if (extraType === 'NO_BALL') {
    extras = extras === null ? 1 : extras;
    if (!Number.isInteger(extras) || extras < 1) {
      throw new ApiError('NO_BALL delivery requires at least 1 extra run', 400);
    }
  } else if (extraType === 'BYE' || extraType === 'LEG_BYE') {
    if (batterRuns !== 0) {
      throw new ApiError(
        `batterRuns must be 0 on a ${extraType} delivery`,
        400
      );
    }
    extras = extras === null ? 1 : extras;
    if (!Number.isInteger(extras) || extras < 1) {
      throw new ApiError(
        `${extraType} delivery requires at least 1 extra run`,
        400
      );
    }
  } else if (extraType === 'PENALTY') {
    if (batterRuns !== 0) {
      throw new ApiError('batterRuns must be 0 on a PENALTY event', 400);
    }
    extras = extras === null ? 5 : extras;
    if (!Number.isInteger(extras) || extras < 1) {
      throw new ApiError('PENALTY event requires at least 1 extra run', 400);
    }
  }

  const isWicket = Boolean(input.isWicket);
  let wicketType = input.wicketType || null;
  let dismissedPlayer = input.dismissedPlayer || null;
  let fielder = input.fielder || null;

  if (!isWicket) {
    if (wicketType || dismissedPlayer) {
      throw new ApiError(
        'wicketType and dismissedPlayer require isWicket to be true',
        400
      );
    }
    wicketType = null;
    dismissedPlayer = null;
    fielder = null;
  } else {
    if (!wicketType || !WICKET_TYPES.includes(wicketType)) {
      throw new ApiError('Valid wicketType is required when isWicket is true', 400);
    }

    const allowedWickets = ALLOWED_WICKETS_BY_EXTRA[extraType];
    if (!allowedWickets.has(wicketType)) {
      throw new ApiError(
        `${wicketType} cannot occur on a ${extraType} delivery`,
        400
      );
    }

    if (!dismissedPlayer) {
      dismissedPlayer = String(input.striker);
    } else {
      const dismissedId = String(dismissedPlayer);
      if (
        dismissedId !== String(input.striker) &&
        dismissedId !== String(input.nonStriker)
      ) {
        throw new ApiError(
          'dismissedPlayer must be either the striker or nonStriker',
          400
        );
      }
      if (
        ['BOWLED', 'CAUGHT', 'LBW', 'STUMPED', 'HIT_WICKET'].includes(
          wicketType
        ) &&
        dismissedId !== String(input.striker)
      ) {
        throw new ApiError(
          `${wicketType} dismissal must dismiss the striker`,
          400
        );
      }
    }
  }

  const isLegalDelivery = LEGAL_EXTRA_TYPES.includes(extraType);
  const totalRuns = batterRuns + extras;
  const overNumber = Math.floor(legalBallsBefore / 6);
  const deliveryNumber = (legalBallsBefore % 6) + 1;
  const legalBallsAfter = legalBallsBefore + (isLegalDelivery ? 1 : 0);
  const overCompleted = isLegalDelivery && legalBallsAfter % 6 === 0;

  let runningRuns = 0;
  if (extraType === 'NONE') {
    runningRuns = batterRuns;
  } else if (extraType === 'BYE' || extraType === 'LEG_BYE') {
    runningRuns = extras;
  } else if (extraType === 'NO_BALL') {
    runningRuns = batterRuns + Math.max(0, extras - 1);
  } else if (extraType === 'WIDE') {
    runningRuns = Math.max(0, extras - 1);
  }

  let nextStriker = String(input.striker);
  let nextNonStriker = String(input.nonStriker);

  if (runningRuns % 2 === 1) {
    [nextStriker, nextNonStriker] = [nextNonStriker, nextStriker];
  }

  if (isWicket && dismissedPlayer) {
    const dismissedId = String(dismissedPlayer);
    if (nextStriker === dismissedId) {
      nextStriker = null;
    } else if (nextNonStriker === dismissedId) {
      nextNonStriker = null;
    }
  }

  if (overCompleted) {
    [nextStriker, nextNonStriker] = [nextNonStriker, nextStriker];
  }

  return {
    extraType,
    batterRuns,
    extras,
    totalRuns,
    isLegalDelivery,
    overNumber,
    deliveryNumber,
    overCompleted,
    legalBallsAfter,
    overDisplayAfter: formatOversFromLegalBalls(legalBallsAfter),
    oversDecimalAfter: toNumericOvers(legalBallsAfter),
    isWicket,
    wicketType,
    dismissedPlayer: dismissedPlayer ? String(dismissedPlayer) : null,
    fielder: fielder ? String(fielder) : null,
    creditsBowler: isWicket ? doesWicketCreditBowler(wicketType) : false,
    countsAsTeamWicket: isWicket ? doesWicketCountForTeam(wicketType) : false,
    nextStriker,
    nextNonStriker,
  };
}

export function buildDefaultCommentary(delivery, playersById = {}) {
  const bowlerName =
    playersById[String(delivery.bowler)]?.shortName ||
    playersById[String(delivery.bowler)]?.fullName ||
    'Bowler';
  const strikerName =
    playersById[String(delivery.striker)]?.shortName ||
    playersById[String(delivery.striker)]?.fullName ||
    'Batter';
  const base = `${bowlerName} to ${strikerName}`;

  if (delivery.isWicket) {
    return `${base}, OUT! ${formatDismissalText(delivery, playersById)}.`;
  }
  if (delivery.extraType === 'WIDE') {
    return `${base}, ${delivery.extras} wide${delivery.extras > 1 ? 's' : ''}.`;
  }
  if (delivery.extraType === 'NO_BALL') {
    return `${base}, NO BALL! ${delivery.totalRuns} run${delivery.totalRuns === 1 ? '' : 's'} added.`;
  }
  if (delivery.extraType === 'BYE') {
    return `${base}, ${delivery.extras} bye${delivery.extras > 1 ? 's' : ''}.`;
  }
  if (delivery.extraType === 'LEG_BYE') {
    return `${base}, ${delivery.extras} leg bye${delivery.extras > 1 ? 's' : ''}.`;
  }
  if (delivery.extraType === 'PENALTY') {
    return `${delivery.extras} penalty run${delivery.extras > 1 ? 's' : ''} awarded.`;
  }
  if (delivery.batterRuns === 0) return `${base}, no run.`;
  if (delivery.batterRuns === 4) return `${base}, FOUR!`;
  if (delivery.batterRuns === 6) return `${base}, SIX!`;
  return `${base}, ${delivery.batterRuns} run${delivery.batterRuns === 1 ? '' : 's'}.`;
}


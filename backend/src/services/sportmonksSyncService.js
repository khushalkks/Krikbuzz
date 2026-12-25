import {
  FORMAT_MAX_OVERS,
  WS_SERVER_EVENT_TYPES,
} from '../constants/appConstants.js';
import { scheduleBallCommentaryJob } from '../jobs/aiCommentary.job.js';
import { aiCacheService } from '../modules/ai/ai.cache.service.js';
import { Ball } from '../models/Ball.js';
import { Innings, calculateRunRate, formatOversFromLegalBalls } from '../models/Innings.js';
import { Match } from '../models/Match.js';
import { Player } from '../models/Player.js';
import { Team } from '../models/Team.js';
import { enqueueOutboxEvent } from '../utils/outboxHelper.js';
import { notifyOutboxCommitted } from '../websocket/outboxPublisher.js';
import { invalidateLeaderboardsAfterSettlement } from './leaderboardService.js';
import {
  ensurePredictionRoundInTransaction,
  handleDeliveryPredictionLifecycle,
  isPredictionStoreAvailable,
} from './predictionService.js';
import {
  buildDefaultCommentary,
  calculateInningsScorecard,
  toNumericOvers,
} from './scoringEngine.js';
import { isSportmonksConfigured, sportmonksClient } from './sportmonksClient.js';

const EXTERNAL_SOURCE = 'sportmonks';
const TEAM_COLORS = Object.freeze([
  '#0284C7',
  '#16A34A',
  '#D97706',
  '#7C3AED',
  '#E11D48',
  '#0D9488',
]);

export function mapSportmonksFormat(type = '') {
  const normalized = String(type || '').trim().toLowerCase();
  if (/test|4day|5day/.test(normalized)) return 'TEST';
  if (/odi|list\s*a|50/.test(normalized)) return 'ODI';
  return 'T20';
}

export function mapSportmonksStatus(status = '') {
  const normalized = String(status || '').trim().toLowerCase();
  if (!normalized || normalized === 'ns' || normalized === 'tba') {
    return 'UPCOMING';
  }
  if (/^(finished|completed|result)$/.test(normalized)) {
    return 'COMPLETED';
  }
  if (/aban|cancl|cancel|no result/.test(normalized)) {
    return 'ABANDONED';
  }
  return 'LIVE';
}

export function oversNotationToLegalBalls(overs = 0) {
  const numeric = Number(overs);
  if (!Number.isFinite(numeric) || numeric <= 0) return 0;
  const completedOvers = Math.floor(numeric);
  const partialRaw = Math.round((numeric - completedOvers) * 10);
  const ballsInOver = Math.max(0, Math.min(6, partialRaw));
  return completedOvers * 6 + ballsInOver;
}

export function parseScoreboardIndex(scoreboard = 'S1') {
  const parsed = Number(String(scoreboard || '').replace(/\D/g, ''));
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 4) {
    return 1;
  }
  return parsed;
}

export function mapSportmonksRole(positionName = '') {
  const normalized = String(positionName || '').trim().toLowerCase();
  if (/wicket|keeper|\bwk\b/.test(normalized)) return 'WICKET_KEEPER';
  if (/allround/.test(normalized)) return 'ALL_ROUNDER';
  if (/bowl/.test(normalized)) return 'BOWLER';
  return 'BATTER';
}

export function mapSportmonksWicketType(scoreName = '', isWicket = false) {
  const normalized = String(scoreName || '').trim().toLowerCase();
  if (/bowled/.test(normalized)) return 'BOWLED';
  if (/lbw/.test(normalized)) return 'LBW';
  if (/stump/.test(normalized)) return 'STUMPED';
  if (/run\s*out/.test(normalized)) return 'RUN_OUT';
  if (/hit\s*wicket/.test(normalized)) return 'HIT_WICKET';
  if (/retired\s*hurt/.test(normalized)) return 'RETIRED_HURT';
  if (/retired/.test(normalized)) return 'RETIRED_OUT';
  if (/catch|caught/.test(normalized)) return 'CAUGHT';
  return isWicket ? 'CAUGHT' : null;
}

export function mapSportmonksBallScore(score = {}) {
  const name = String(score?.name || '');
  const lower = name.toLowerCase();
  const runs = Math.max(0, Math.trunc(Number(score?.runs || 0)));
  const bye = Math.max(0, Math.trunc(Number(score?.bye || 0)));
  const legBye = Math.max(0, Math.trunc(Number(score?.leg_bye || 0)));
  const noballFlag = Number(score?.noball || 0) > 0 || Number(score?.noball_runs || 0) > 0;
  const noballRuns = Math.max(0, Math.trunc(Number(score?.noball_runs || 0)));
  const isLegalFlag = score?.ball !== false;

  if (noballFlag || /no\s*ball/.test(lower)) {
    const extras = Math.max(1, noballRuns + bye + legBye);
    return {
      extraType: 'NO_BALL',
      batterRuns: runs,
      extras,
      totalRuns: runs + extras,
      isLegalDelivery: false,
    };
  }

  if (/wide/.test(lower) || (!isLegalFlag && bye === 0 && legBye === 0 && !/penalty/.test(lower))) {
    const extras = Math.max(1, runs + bye + legBye);
    return {
      extraType: 'WIDE',
      batterRuns: 0,
      extras,
      totalRuns: extras,
      isLegalDelivery: false,
    };
  }

  if (/penalty/.test(lower)) {
    const extras = Math.max(1, runs);
    return {
      extraType: 'PENALTY',
      batterRuns: 0,
      extras,
      totalRuns: extras,
      isLegalDelivery: false,
    };
  }

  if (bye > 0) {
    const extras = Math.max(1, bye + runs);
    return {
      extraType: 'BYE',
      batterRuns: 0,
      extras,
      totalRuns: extras,
      isLegalDelivery: true,
    };
  }

  if (legBye > 0) {
    const extras = Math.max(1, legBye + runs);
    return {
      extraType: 'LEG_BYE',
      batterRuns: 0,
      extras,
      totalRuns: extras,
      isLegalDelivery: true,
    };
  }

  return {
    extraType: 'NONE',
    batterRuns: runs,
    extras: 0,
    totalRuns: runs,
    isLegalDelivery: isLegalFlag,
  };
}

export function parseBallOverAndDelivery(ballDecimal = 0.1, legalBallsBefore = 0) {
  const num = Number(ballDecimal);
  if (Number.isFinite(num) && num >= 0) {
    const overPart = Math.trunc(num);
    const ballPart = Math.round((num - overPart) * 10);
    if (ballPart >= 1 && ballPart <= 6) {
      return { overNumber: overPart, deliveryNumber: ballPart };
    }
    return {
      overNumber: overPart,
      deliveryNumber: (Math.max(0, legalBallsBefore) % 6) + 1,
    };
  }
  return {
    overNumber: Math.floor(Math.max(0, legalBallsBefore) / 6),
    deliveryNumber: (Math.max(0, legalBallsBefore) % 6) + 1,
  };
}

function deriveTeamShortName(name = '', code = '') {
  const cleanedCode = String(code || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);
  if (cleanedCode.length >= 2) return cleanedCode;

  const words = String(name || '')
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (words.length >= 2) {
    return words
      .map((w) => w[0])
      .join('')
      .slice(0, 6)
      .padEnd(2, 'X');
  }
  const single = (words[0] || 'TM').slice(0, 4);
  return single.length >= 2 ? single : `${single}T`;
}

function derivePlayerShortName(fullName = '') {
  const cleaned = String(fullName || 'Player').trim();
  if (cleaned.length <= 24) {
    return cleaned.length >= 2 ? cleaned : `${cleaned}.`;
  }
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    const compact = `${parts[0][0]}. ${parts.slice(1).join(' ')}`;
    return compact.slice(0, 40);
  }
  return cleaned.slice(0, 40);
}

function pickTeamColor(extId) {
  const idx = Math.abs(Number(extId || 0)) % TEAM_COLORS.length;
  return TEAM_COLORS[idx] || '#0284C7';
}

async function upsertTeamFromSportmonks(rawTeam, cache) {
  if (!rawTeam?.id && !rawTeam?.name) return null;
  const extId = String(rawTeam.id);
  if (cache.has(extId)) return cache.get(extId);

  const teamName = String(rawTeam.name || `Team ${extId}`).trim().slice(0, 80);
  const candidateShort = deriveTeamShortName(teamName, rawTeam.code);

  let teamDoc = await Team.findOne({
    $or: [
      { externalSource: EXTERNAL_SOURCE, externalId: extId },
      { name: new RegExp(`^${teamName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
      { shortName: candidateShort },
    ],
  });

  if (teamDoc) {
    let changed = false;
    if (!teamDoc.externalId) {
      teamDoc.externalSource = EXTERNAL_SOURCE;
      teamDoc.externalId = extId;
      changed = true;
    }
    if (!teamDoc.logo && rawTeam.image_path) {
      teamDoc.logo = rawTeam.image_path;
      changed = true;
    }
    if (changed) {
      await teamDoc.save().catch(() => {});
    }
    cache.set(extId, teamDoc);
    return teamDoc;
  }

  let finalShortName = candidateShort;
  let suffix = 1;
  while (await Team.exists({ shortName: finalShortName })) {
    const prefix = candidateShort.slice(0, Math.max(2, 5 - String(suffix).length));
    finalShortName = `${prefix}${suffix}`;
    suffix += 1;
  }

  teamDoc = await Team.create({
    name: teamName,
    shortName: finalShortName,
    country: rawTeam.national_team ? teamName.slice(0, 60) : 'International',
    logo: rawTeam.image_path || '',
    primaryColor: pickTeamColor(extId),
    externalSource: EXTERNAL_SOURCE,
    externalId: extId,
  });

  cache.set(extId, teamDoc);
  return teamDoc;
}

async function upsertPlayerFromSportmonks(rawPlayer, teamDoc, cache) {
  if (!rawPlayer?.id || !teamDoc?._id) return null;
  const extId = String(rawPlayer.id);
  const cacheKey = `${teamDoc._id}:${extId}`;
  if (cache.has(cacheKey)) return cache.get(cacheKey);

  const fullName = String(
    rawPlayer.fullname ||
      `${rawPlayer.firstname || ''} ${rawPlayer.lastname || ''}`.trim() ||
      `Player ${extId}`
  )
    .trim()
    .slice(0, 100);
  const shortName = derivePlayerShortName(fullName);
  const role = mapSportmonksRole(rawPlayer.position?.name || '');

  let playerDoc = await Player.findOne({
    $or: [
      { externalSource: EXTERNAL_SOURCE, externalId: extId },
      { team: teamDoc._id, fullName },
    ],
  }).collation({ locale: 'en', strength: 2 });

  if (playerDoc) {
    let changed = false;
    if (!playerDoc.externalId) {
      playerDoc.externalSource = EXTERNAL_SOURCE;
      playerDoc.externalId = extId;
      changed = true;
    }
    if (!playerDoc.image && rawPlayer.image_path) {
      playerDoc.image = rawPlayer.image_path;
      changed = true;
    }
    if (changed) {
      await playerDoc.save().catch(() => {});
    }
    cache.set(cacheKey, playerDoc);
    cache.set(`ext:${extId}`, playerDoc);
    return playerDoc;
  }

  try {
    playerDoc = await Player.create({
      fullName: fullName.length >= 2 ? fullName : `${fullName} P`,
      shortName,
      team: teamDoc._id,
      role,
      battingStyle: rawPlayer.battingstyle || '',
      bowlingStyle: rawPlayer.bowlingstyle || '',
      nationality: (teamDoc.country || 'International').slice(0, 60),
      image: rawPlayer.image_path || '',
      externalSource: EXTERNAL_SOURCE,
      externalId: extId,
    });
  } catch (err) {
    if (err?.code === 11000) {
      playerDoc = await Player.findOne({
        $or: [
          { externalSource: EXTERNAL_SOURCE, externalId: extId },
          { team: teamDoc._id, fullName },
        ],
      }).collation({ locale: 'en', strength: 2 });
    } else {
      throw err;
    }
  }

  if (playerDoc) {
    cache.set(cacheKey, playerDoc);
    cache.set(`ext:${extId}`, playerDoc);
  }
  return playerDoc;
}

function resolveTossAndWinner(detail, teamAByExt, teamBByExt) {
  const mapTeamRef = (extTeamId) => {
    if (!extTeamId) return null;
    const key = String(extTeamId);
    if (teamAByExt.extId === key) return teamAByExt.doc._id;
    if (teamBByExt.extId === key) return teamBByExt.doc._id;
    return null;
  };

  const tossWinner = mapTeamRef(detail.toss_won_team_id || detail.tosswon?.id);
  const electedRaw = String(detail.elected || '').toLowerCase();
  const tossDecision =
    electedRaw === 'batting' || electedRaw === 'bat'
      ? 'BAT'
      : electedRaw === 'bowling' || electedRaw === 'bowl' || electedRaw === 'fielding'
        ? 'BOWL'
        : null;
  const winner = mapTeamRef(detail.winner_team_id);

  return { tossWinner, tossDecision, winner };
}

function extractExtrasFromScoreboards(scoreboards = [], inningsNumber) {
  const sbKey = `S${inningsNumber}`;
  const extraRow = scoreboards.find(
    (s) => s.scoreboard === sbKey && s.type === 'extra'
  );
  if (!extraRow) return null;
  const wides = Math.max(0, Number(extraRow.wide || 0));
  const noBalls = Math.max(0, Number(extraRow.noball_runs || 0));
  const byes = Math.max(0, Number(extraRow.bye || 0));
  const legByes = Math.max(0, Number(extraRow.leg_bye || 0));
  const penalty = Math.max(0, Number(extraRow.penalty || 0));
  return {
    total: wides + noBalls + byes + legByes + penalty,
    breakdown: { wides, noBalls, byes, legByes, penalty },
  };
}

function buildScorecardInningsPayload(inningsDoc) {
  const obj =
    typeof inningsDoc.toObject === 'function'
      ? inningsDoc.toObject()
      : { ...inningsDoc };
  return {
    ...obj,
    overs: formatOversFromLegalBalls(obj.legalBalls || 0),
    oversDecimal: toNumericOvers(obj.legalBalls || 0),
    runRate: calculateRunRate(obj.totalRuns || 0, obj.legalBalls || 0),
  };
}

async function syncFixtureInningsAndBalls({
  matchDoc,
  detail,
  teamAByExt,
  teamBByExt,
  wasExistingMatch,
  playerCache,
}) {
  const runsList = Array.isArray(detail.runs) ? [...detail.runs] : [];
  runsList.sort((a, b) => Number(a.inning || 1) - Number(b.inning || 1));
  if (runsList.length === 0) return;

  const teamByExtId = new Map([
    [teamAByExt.extId, teamAByExt.doc],
    [teamBByExt.extId, teamBByExt.doc],
  ]);

  // Index batting/bowling/ball player metadata into MongoDB Player records
  for (const bat of detail.batting || []) {
    const teamDoc = teamByExtId.get(String(bat.team_id));
    if (teamDoc && bat.batsman) {
      await upsertPlayerFromSportmonks(bat.batsman, teamDoc, playerCache);
    }
  }
  for (const bowl of detail.bowling || []) {
    const teamDoc = teamByExtId.get(String(bowl.team_id));
    if (teamDoc && bowl.bowler) {
      await upsertPlayerFromSportmonks(bowl.bowler, teamDoc, playerCache);
    }
  }

  const rawBalls = Array.isArray(detail.balls) ? detail.balls : [];
  for (const b of rawBalls) {
    const batTeamDoc = teamByExtId.get(String(b.team_id)) || teamAByExt.doc;
    const bowlTeamDoc =
      String(batTeamDoc._id) === String(teamAByExt.doc._id)
        ? teamBByExt.doc
        : teamAByExt.doc;
    if (b.batsman) {
      await upsertPlayerFromSportmonks(b.batsman, batTeamDoc, playerCache);
    }
    if (b.bowler) {
      await upsertPlayerFromSportmonks(b.bowler, bowlTeamDoc, playerCache);
    }
  }

  const scoreboards = Array.isArray(detail.scoreboards) ? detail.scoreboards : [];
  const highestInningsNum = runsList.reduce(
    (mx, r) => Math.max(mx, Number(r.inning || 1)),
    1
  );

  let latestBallOutboxPayload = null;
  let totalNewBallsInserted = 0;

  for (const runRow of runsList) {
    const inningsNumber = Number(runRow.inning || 1);
    if (inningsNumber < 1 || inningsNumber > 4) continue;

    const battingTeamDoc =
      teamByExtId.get(String(runRow.team_id)) || teamAByExt.doc;
    const bowlingTeamDoc =
      String(battingTeamDoc._id) === String(teamAByExt.doc._id)
        ? teamBByExt.doc
        : teamAByExt.doc;

    const isLatestInnings = inningsNumber === highestInningsNum;
    let inningsStatus = 'IN_PROGRESS';
    if (matchDoc.status === 'COMPLETED' || !isLatestInnings) {
      inningsStatus = 'COMPLETED';
    } else if (matchDoc.status === 'UPCOMING') {
      inningsStatus = 'NOT_STARTED';
    }

    let inningsDoc = await Innings.findOne({
      match: matchDoc._id,
      inningsNumber,
    });
    if (!inningsDoc) {
      inningsDoc = await Innings.create({
        match: matchDoc._id,
        inningsNumber,
        battingTeam: battingTeamDoc._id,
        bowlingTeam: bowlingTeamDoc._id,
        inningsStatus,
      });
    } else {
      inningsDoc.inningsStatus = inningsStatus;
    }

    const sbKey = `S${inningsNumber}`;
    const inningsBallsRaw = rawBalls
      .filter((b) => (b.scoreboard ? b.scoreboard === sbKey : parseScoreboardIndex(b.scoreboard) === inningsNumber))
      .sort((a, b) => {
        const diff = Number(a.ball || 0) - Number(b.ball || 0);
        if (Math.abs(diff) > 0.0001) return diff;
        return Number(a.id || 0) - Number(b.id || 0);
      });

    const existingBalls = await Ball.find({
      innings: inningsDoc._id,
      isUndone: { $ne: true },
    }).sort({ sequenceNumber: 1 });

    const existingKeys = new Set(
      existingBalls.map((b) => b.idempotencyKey).filter(Boolean)
    );

    const battingPlayersPool = Array.from(playerCache.values()).filter(
      (p) => String(p.team) === String(battingTeamDoc._id)
    );

    let nextInningsBallNum =
      (await Ball.countDocuments({ innings: inningsDoc._id })) + 1;
    let legalBallsCounter = inningsBallsRaw.length > 0 ? 0 : inningsDoc.legalBalls || 0;
    let insertedForInnings = 0;

    for (const b of inningsBallsRaw) {
      const idempKey = `sportmonks:ball:${b.id}`;
      const mappedScore = mapSportmonksBallScore(b.score);
      if (existingKeys.has(idempKey)) {
        if (mappedScore.isLegalDelivery) legalBallsCounter += 1;
        continue;
      }

      const strikerDoc =
        playerCache.get(`ext:${b.batsman_id}`) ||
        battingPlayersPool[0] ||
        null;
      const bowlerDoc = playerCache.get(`ext:${b.bowler_id}`) || null;

      if (!strikerDoc || !bowlerDoc) {
        if (mappedScore.isLegalDelivery) legalBallsCounter += 1;
        continue;
      }

      const otherCreaseExtId =
        String(b.batsman_one_on_creeze_id || '') === String(b.batsman_id || '')
          ? b.batsman_two_on_creeze_id
          : b.batsman_one_on_creeze_id;
      let nonStrikerDoc =
        (otherCreaseExtId && playerCache.get(`ext:${otherCreaseExtId}`)) ||
        battingPlayersPool.find(
          (p) => String(p._id) !== String(strikerDoc._id)
        ) ||
        null;

      if (!nonStrikerDoc || String(nonStrikerDoc._id) === String(strikerDoc._id)) {
        nonStrikerDoc = await upsertPlayerFromSportmonks(
          {
            id: `partner-${teamAByExt.extId}-${battingTeamDoc._id}`,
            fullname: `${battingTeamDoc.shortName} Partner`,
            position: { name: 'Batsman' },
          },
          battingTeamDoc,
          playerCache
        );
      }

      const { overNumber, deliveryNumber } = parseBallOverAndDelivery(
        b.ball,
        legalBallsCounter
      );
      if (mappedScore.isLegalDelivery) {
        legalBallsCounter += 1;
      }

      const isWicket = Boolean(b.score?.is_wicket || b.score?.out);
      const wicketType = isWicket
        ? mapSportmonksWicketType(b.score?.name, true)
        : null;
      const dismissedDoc =
        isWicket && b.batsmanout_id
          ? playerCache.get(`ext:${b.batsmanout_id}`) || strikerDoc
          : isWicket
            ? strikerDoc
            : null;
      const fielderExtId = b.catchstump_id || b.runout_by_id || null;
      const fielderDoc = fielderExtId
        ? playerCache.get(`ext:${fielderExtId}`) || null
        : null;

      const updatedMatch = await Match.findByIdAndUpdate(
        matchDoc._id,
        { $inc: { nextSequenceNumber: 1 } },
        { new: true }
      );
      const sequenceNumber = updatedMatch.nextSequenceNumber;
      const playersMapForText = {
        [String(strikerDoc._id)]: strikerDoc,
        [String(bowlerDoc._id)]: bowlerDoc,
        ...(fielderDoc ? { [String(fielderDoc._id)]: fielderDoc } : {}),
      };

      try {
        const ballDoc = await Ball.create({
          match: matchDoc._id,
          innings: inningsDoc._id,
          sequenceNumber,
          inningsBallNumber: nextInningsBallNum++,
          overNumber,
          deliveryNumber,
          striker: strikerDoc._id,
          nonStriker: nonStrikerDoc._id,
          bowler: bowlerDoc._id,
          batterRuns: mappedScore.batterRuns,
          extras: mappedScore.extras,
          totalRuns: mappedScore.totalRuns,
          extraType: mappedScore.extraType,
          isLegalDelivery: mappedScore.isLegalDelivery,
          isWicket,
          wicketType,
          dismissedPlayer: dismissedDoc ? dismissedDoc._id : null,
          fielder: fielderDoc ? fielderDoc._id : null,
          commentary: buildDefaultCommentary(
            {
              striker: strikerDoc._id,
              bowler: bowlerDoc._id,
              fielder: fielderDoc?._id || null,
              batterRuns: mappedScore.batterRuns,
              extras: mappedScore.extras,
              extraType: mappedScore.extraType,
              isWicket,
              wicketType,
            },
            playersMapForText
          ),
          idempotencyKey: idempKey,
          externalSource: EXTERNAL_SOURCE,
          externalId: String(b.id),
        });

        existingKeys.add(idempKey);
        insertedForInnings += 1;
        totalNewBallsInserted += 1;
        latestBallOutboxPayload = {
          ballDoc,
          inningsDoc,
          sequenceNumber,
        };
      } catch (err) {
        if (err?.code === 11000) {
          existingKeys.add(idempKey);
        } else {
          throw err;
        }
      }
    }

    const allInningsBalls = await Ball.find({
      innings: inningsDoc._id,
      isUndone: { $ne: true },
    }).sort({ sequenceNumber: 1 });

    if (allInningsBalls.length > 0) {
      const playersById = {};
      for (const p of playerCache.values()) {
        if (p?._id) playersById[String(p._id)] = p;
      }
      const missingIds = new Set();
      for (const b of allInningsBalls) {
        for (const idField of [
          b.striker,
          b.nonStriker,
          b.bowler,
          b.dismissedPlayer,
          b.fielder,
        ]) {
          if (idField && !playersById[String(idField)]) {
            missingIds.add(String(idField));
          }
        }
      }
      if (missingIds.size > 0) {
        const extraPlayers = await Player.find({
          _id: { $in: Array.from(missingIds) },
        }).select('fullName shortName role team');
        for (const p of extraPlayers) {
          playersById[String(p._id)] = p;
        }
      }

      const scorecard = calculateInningsScorecard({
        innings: inningsDoc,
        balls: allInningsBalls,
        playersById,
      });

      inningsDoc.totalRuns = scorecard.totalRuns;
      inningsDoc.wickets = scorecard.wickets;
      inningsDoc.legalBalls = scorecard.legalBalls;
      inningsDoc.extras = scorecard.extras;
      inningsDoc.extrasBreakdown = scorecard.extrasBreakdown;
      inningsDoc.partnershipRuns = scorecard.partnership?.runs || 0;
      inningsDoc.partnershipBalls = scorecard.partnership?.balls || 0;
      inningsDoc.fallOfWickets = (scorecard.fallOfWickets || []).map((fow) => ({
        wicketNumber: fow.wicketNumber,
        score: fow.score,
        over: fow.over,
        legalBalls: fow.legalBalls,
        dismissedPlayer: fow.dismissedPlayer,
        dismissalType: fow.dismissalType,
        ball: fow.ball,
      }));
      inningsDoc.currentStriker =
        scorecard.currentCrease?.striker?.playerId || null;
      inningsDoc.currentNonStriker =
        scorecard.currentCrease?.nonStriker?.playerId || null;
      inningsDoc.currentBowler =
        scorecard.currentCrease?.bowler?.playerId || null;
      inningsDoc.lastSequenceNumber = scorecard.lastSequenceNumber || 0;

      // Trust official run total if provider omitted any delivery
      if (
        typeof runRow.score === 'number' &&
        allInningsBalls.length === 0
      ) {
        inningsDoc.totalRuns = runRow.score;
      }

      await inningsDoc.save();

      if (insertedForInnings > 0 && matchDoc.status === 'LIVE' && inningsDoc.inningsStatus === 'IN_PROGRESS') {
        if (wasExistingMatch && latestBallOutboxPayload?.ballDoc) {
          const lastB = latestBallOutboxPayload.ballDoc;
          const overCompleted =
            lastB.isLegalDelivery && lastB.deliveryNumber === 6;
          await handleDeliveryPredictionLifecycle({
            match: matchDoc,
            innings: inningsDoc,
            ballOverIndex: lastB.overNumber,
            overCompleted,
          }).catch(() => {});
          invalidateLeaderboardsAfterSettlement({ matchId: matchDoc._id });
        } else if (isPredictionStoreAvailable()) {
          const lb = inningsDoc.legalBalls || 0;
          const targetOver =
            lb % 6 === 0 ? Math.floor(lb / 6) + 1 : Math.floor(lb / 6) + 2;
          await ensurePredictionRoundInTransaction({
            match: matchDoc,
            innings: inningsDoc,
            targetOverNumber: targetOver,
          }).catch(() => {});
        }
      }
    } else {
      // Snapshot summary fallback when no ball-by-ball items are present
      const sbExtras = extractExtrasFromScoreboards(scoreboards, inningsNumber);
      inningsDoc.totalRuns = Math.max(0, Number(runRow.score || 0));
      inningsDoc.wickets = Math.min(10, Math.max(0, Number(runRow.wickets || 0)));
      inningsDoc.legalBalls = oversNotationToLegalBalls(runRow.overs);
      if (sbExtras) {
        inningsDoc.extras = sbExtras.total;
        inningsDoc.extrasBreakdown = sbExtras.breakdown;
      }
      await inningsDoc.save();

      if (matchDoc.status === 'LIVE' && inningsDoc.inningsStatus === 'IN_PROGRESS' && isPredictionStoreAvailable()) {
        const lb = inningsDoc.legalBalls || 0;
        const targetOver =
          lb % 6 === 0 ? Math.floor(lb / 6) + 1 : Math.floor(lb / 6) + 2;
        await ensurePredictionRoundInTransaction({
          match: matchDoc,
          innings: inningsDoc,
          targetOverNumber: targetOver,
        }).catch(() => {});
      }
    }
  }

  // Update match currentInnings
  if (matchDoc.currentInnings !== highestInningsNum) {
    matchDoc.currentInnings = highestInningsNum;
    await matchDoc.save();
  }

  if (totalNewBallsInserted > 0) {
    aiCacheService.invalidateMatch(matchDoc._id);

    const updatedMatch = await Match.findByIdAndUpdate(
      matchDoc._id,
      { $inc: { nextSequenceNumber: 1 } },
      { new: true }
    );
    const outboxSeq = updatedMatch.nextSequenceNumber;
    const targetInnings =
      latestBallOutboxPayload?.inningsDoc ||
      (await Innings.findOne({ match: matchDoc._id }).sort({
        inningsNumber: -1,
      }));

    if (wasExistingMatch && latestBallOutboxPayload?.ballDoc && targetInnings) {
      await enqueueOutboxEvent({
        matchId: matchDoc._id,
        sequenceNumber: outboxSeq,
        eventType: WS_SERVER_EVENT_TYPES.BALL_RECORDED,
        payload: {
          inningsId: String(targetInnings._id),
          ball: latestBallOutboxPayload.ballDoc,
          summary: buildScorecardInningsPayload(targetInnings),
        },
      });
      scheduleBallCommentaryJob({
        matchId: matchDoc._id,
        inningsId: targetInnings._id,
        ballId: latestBallOutboxPayload.ballDoc._id,
        ballSequenceNumber: latestBallOutboxPayload.ballDoc.sequenceNumber,
        ballEvent: latestBallOutboxPayload.ballDoc,
      });
    } else if (targetInnings) {
      await enqueueOutboxEvent({
        matchId: matchDoc._id,
        sequenceNumber: outboxSeq,
        eventType: WS_SERVER_EVENT_TYPES.SCORE_UPDATED,
        payload: {
          inningsId: String(targetInnings._id),
          summary: buildScorecardInningsPayload(targetInnings),
        },
      });
    }

    notifyOutboxCommitted();
  }
}

async function upsertMatchFromSportmonksFixture(fixture, { teamCache, playerCache, fetchDetail = false }) {
  if (!fixture?.id || !fixture?.localteam || !fixture?.visitorteam) {
    return null;
  }
  if (String(fixture.localteam.id) === String(fixture.visitorteam.id)) {
    return null;
  }

  const [teamADoc, teamBDoc] = await Promise.all([
    upsertTeamFromSportmonks(fixture.localteam, teamCache),
    upsertTeamFromSportmonks(fixture.visitorteam, teamCache),
  ]);
  if (!teamADoc || !teamBDoc || String(teamADoc._id) === String(teamBDoc._id)) {
    return null;
  }

  const extId = String(fixture.id);
  const existingMatch = await Match.findOne({
    externalSource: EXTERNAL_SOURCE,
    externalId: extId,
  });

  const wasExistingMatch = Boolean(existingMatch);
  const previousStatus = existingMatch?.status || null;
  const format = mapSportmonksFormat(fixture.type);
  const status = mapSportmonksStatus(fixture.status);

  let detail = fixture;
  const shouldFetchDetails =
    fetchDetail &&
    (status === 'LIVE' ||
      (status === 'COMPLETED' && previousStatus && previousStatus !== 'COMPLETED') ||
      (status === 'COMPLETED' && !wasExistingMatch));

  if (shouldFetchDetails) {
    try {
      const fullDetail = await sportmonksClient.fetchFixtureDetails(extId);
      if (fullDetail) detail = fullDetail;
    } catch (err) {
      console.warn(
        `[sportmonks] Failed fetching detail for fixture ${extId}: ${err.message}`
      );
    }
  }

  const leagueName = detail.league?.name || fixture.league?.name || format;
  const title = `${teamADoc.name} vs ${teamBDoc.name} — ${leagueName}`.slice(0, 140);
  const shortTitle = `${teamADoc.shortName} vs ${teamBDoc.shortName}`.slice(0, 60);
  const venue = String(detail.venue?.name || fixture.venue?.name || 'International Venue').slice(0, 120);
  const city = String(detail.venue?.city || fixture.venue?.city || '').slice(0, 80);
  const startTime = detail.starting_at ? new Date(detail.starting_at) : new Date();
  const teamAByExt = { extId: String(fixture.localteam.id), doc: teamADoc };
  const teamBByExt = { extId: String(fixture.visitorteam.id), doc: teamBDoc };
  const { tossWinner, tossDecision, winner } = resolveTossAndWinner(
    detail,
    teamAByExt,
    teamBByExt
  );

  let matchDoc = existingMatch;
  if (!matchDoc) {
    matchDoc = await Match.create({
      title,
      shortTitle,
      format,
      teamA: teamADoc._id,
      teamB: teamBDoc._id,
      venue,
      city,
      country: teamADoc.country || 'International',
      startTime,
      status,
      tossWinner,
      tossDecision,
      winner,
      resultDescription: String(detail.note || detail.status || ''),
      isDemo: false,
      externalSource: EXTERNAL_SOURCE,
      externalId: extId,
      externalSyncedAt: new Date(),
    });
  } else {
    matchDoc.title = title;
    matchDoc.shortTitle = shortTitle;
    matchDoc.format = format;
    matchDoc.venue = venue;
    matchDoc.city = city;
    matchDoc.startTime = startTime;
    matchDoc.status = status;
    if (tossWinner) matchDoc.tossWinner = tossWinner;
    if (tossDecision) matchDoc.tossDecision = tossDecision;
    if (winner) matchDoc.winner = winner;
    if (detail.note || detail.status) {
      matchDoc.resultDescription = String(detail.note || detail.status || '');
    }
    matchDoc.externalSyncedAt = new Date();
    await matchDoc.save();
  }

  if (
    Array.isArray(detail.runs) &&
    detail.runs.length > 0 &&
    (status === 'LIVE' || status === 'COMPLETED')
  ) {
    await syncFixtureInningsAndBalls({
      matchDoc,
      detail,
      teamAByExt,
      teamBByExt,
      wasExistingMatch,
      playerCache,
    });
  }

  if (wasExistingMatch && previousStatus && previousStatus !== status) {
    const updatedMatch = await Match.findByIdAndUpdate(
      matchDoc._id,
      { $inc: { nextSequenceNumber: 1 } },
      { new: true }
    );
    await enqueueOutboxEvent({
      matchId: matchDoc._id,
      sequenceNumber: updatedMatch.nextSequenceNumber,
      eventType: WS_SERVER_EVENT_TYPES.MATCH_STATUS_CHANGED,
      payload: {
        status,
        previousStatus,
        resultDescription: matchDoc.resultDescription || '',
      },
    });
    notifyOutboxCommitted();
  }

  return matchDoc;
}

let activeSyncPromise = null;
let lastUpcomingFetchMs = 0;

export async function runSportmonksSync({
  includeUpcoming = true,
  forceUpcoming = false,
} = {}) {
  if (!isSportmonksConfigured()) {
    return { skipped: true, reason: 'SPORTMONKS_API_TOKEN is not configured' };
  }
  if (activeSyncPromise) {
    return activeSyncPromise;
  }

  activeSyncPromise = (async () => {
    const startedAt = Date.now();
    const teamCache = new Map();
    const playerCache = new Map();

    const liveFixtures = await sportmonksClient.fetchLiveScores();
    const liveIds = new Set(liveFixtures.map((f) => String(f.id)));

    const now = Date.now();
    let upcomingFixtures = [];
    if (includeUpcoming && (forceUpcoming || now - lastUpcomingFetchMs >= 5 * 60 * 1000)) {
      upcomingFixtures = await sportmonksClient.fetchUpcomingFixtures({
        daysAhead: 14,
        perPage: 12,
      });
      lastUpcomingFetchMs = now;
    }

    const syncedLive = [];
    for (const fixture of liveFixtures) {
      const doc = await upsertMatchFromSportmonksFixture(fixture, {
        teamCache,
        playerCache,
        fetchDetail: true,
      });
      if (doc) syncedLive.push(String(doc._id));
    }

    const syncedFixtures = [];
    for (const fixture of upcomingFixtures) {
      if (liveIds.has(String(fixture.id))) continue;
      const doc = await upsertMatchFromSportmonksFixture(fixture, {
        teamCache,
        playerCache,
        fetchDetail: mapSportmonksStatus(fixture.status) === 'LIVE',
      });
      if (doc) syncedFixtures.push(String(doc._id));
    }

    // Also reconcile any locally LIVE Sportmonks matches that disappeared from /livescores
    const staleLiveMatches = await Match.find({
      externalSource: EXTERNAL_SOURCE,
      status: 'LIVE',
      externalId: { $nin: Array.from(liveIds) },
    }).limit(5);

    for (const stale of staleLiveMatches) {
      try {
        const detail = await sportmonksClient.fetchFixtureDetails(stale.externalId);
        if (detail) {
          await upsertMatchFromSportmonksFixture(detail, {
            teamCache,
            playerCache,
            fetchDetail: false,
          });
        }
      } catch (err) {
        console.warn(
          `[sportmonks] Failed reconciling stale live match ${stale.externalId}: ${err.message}`
        );
      }
    }

    return {
      skipped: false,
      liveCount: syncedLive.length,
      upcomingOrRecentCount: syncedFixtures.length,
      reconciledStaleCount: staleLiveMatches.length,
      durationMs: Date.now() - startedAt,
    };
  })();

  try {
    return await activeSyncPromise;
  } finally {
    activeSyncPromise = null;
  }
}

export function resetSportmonksSyncStateForTest() {
  activeSyncPromise = null;
  lastUpcomingFetchMs = 0;
}

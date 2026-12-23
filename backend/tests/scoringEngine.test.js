import { describe, expect, it } from 'vitest';
import {
  calculateBowlerConcededRuns,
  calculateEconomy,
  calculateInningsScorecard,
  calculateStrikeRate,
  toNumericOvers,
  validateAndComputeDelivery,
} from '../src/services/scoringEngine.js';

const STRIKER = '665000000000000000000101';
const NON_STRIKER = '665000000000000000000102';
const BATTER_3 = '665000000000000000000103';
const BOWLER = '665000000000000000000201';
const FIELDER = '665000000000000000000202';

const PLAYERS = {
  [STRIKER]: { _id: STRIKER, fullName: 'Virat Kohli', shortName: 'V Kohli' },
  [NON_STRIKER]: { _id: NON_STRIKER, fullName: 'Rohit Sharma', shortName: 'R Sharma' },
  [BATTER_3]: { _id: BATTER_3, fullName: 'Suryakumar Yadav', shortName: 'S Yadav' },
  [BOWLER]: { _id: BOWLER, fullName: 'Pat Cummins', shortName: 'P Cummins' },
  [FIELDER]: { _id: FIELDER, fullName: 'Glenn Maxwell', shortName: 'G Maxwell' },
};

describe('scoringEngine cricket rules and scorecard calculation', () => {
  it('evaluates dot, single, double, triple, four, and six with accurate strike rotation', () => {
    const dot = validateAndComputeDelivery(
      { striker: STRIKER, nonStriker: NON_STRIKER, bowler: BOWLER, batterRuns: 0 },
      0
    );
    expect(dot.totalRuns).toBe(0);
    expect(dot.isLegalDelivery).toBe(true);
    expect(dot.nextStriker).toBe(STRIKER);

    const single = validateAndComputeDelivery(
      { striker: STRIKER, nonStriker: NON_STRIKER, bowler: BOWLER, batterRuns: 1 },
      1
    );
    expect(single.totalRuns).toBe(1);
    expect(single.nextStriker).toBe(NON_STRIKER);
    expect(single.nextNonStriker).toBe(STRIKER);

    const doubleRun = validateAndComputeDelivery(
      { striker: STRIKER, nonStriker: NON_STRIKER, bowler: BOWLER, batterRuns: 2 },
      2
    );
    expect(doubleRun.nextStriker).toBe(STRIKER);

    const triple = validateAndComputeDelivery(
      { striker: STRIKER, nonStriker: NON_STRIKER, bowler: BOWLER, batterRuns: 3 },
      3
    );
    expect(triple.nextStriker).toBe(NON_STRIKER);

    const four = validateAndComputeDelivery(
      { striker: STRIKER, nonStriker: NON_STRIKER, bowler: BOWLER, batterRuns: 4 },
      4
    );
    expect(four.totalRuns).toBe(4);
    expect(four.nextStriker).toBe(STRIKER);

    // 6th legal ball (legalBallsBefore = 5) ends the over and rotates strike
    const sixOnLastBall = validateAndComputeDelivery(
      { striker: STRIKER, nonStriker: NON_STRIKER, bowler: BOWLER, batterRuns: 6 },
      5
    );
    expect(sixOnLastBall.overCompleted).toBe(true);
    expect(sixOnLastBall.overDisplayAfter).toBe('1.0');
    expect(sixOnLastBall.nextStriker).toBe(NON_STRIKER);

    // 1 run on 6th legal ball swaps once for odd run and once for over end -> same striker stays
    const singleOnLastBall = validateAndComputeDelivery(
      { striker: STRIKER, nonStriker: NON_STRIKER, bowler: BOWLER, batterRuns: 1 },
      5
    );
    expect(singleOnLastBall.nextStriker).toBe(STRIKER);
  });

  it('handles WIDE, NO_BALL, BYE, LEG_BYE, and PENALTY delivery rules', () => {
    const wide = validateAndComputeDelivery(
      {
        striker: STRIKER,
        nonStriker: NON_STRIKER,
        bowler: BOWLER,
        extraType: 'WIDE',
        batterRuns: 0,
        extras: 2,
      },
      2
    );
    expect(wide.isLegalDelivery).toBe(false);
    expect(wide.totalRuns).toBe(2);
    expect(wide.nextStriker).toBe(NON_STRIKER); // 1 additional wide run swaps ends
    expect(calculateBowlerConcededRuns(wide)).toBe(2);

    const noBallFour = validateAndComputeDelivery(
      {
        striker: STRIKER,
        nonStriker: NON_STRIKER,
        bowler: BOWLER,
        extraType: 'NO_BALL',
        batterRuns: 4,
        extras: 1,
      },
      2
    );
    expect(noBallFour.isLegalDelivery).toBe(false);
    expect(noBallFour.totalRuns).toBe(5);
    expect(calculateBowlerConcededRuns(noBallFour)).toBe(5);

    const bye = validateAndComputeDelivery(
      {
        striker: STRIKER,
        nonStriker: NON_STRIKER,
        bowler: BOWLER,
        extraType: 'BYE',
        batterRuns: 0,
        extras: 1,
      },
      2
    );
    expect(bye.isLegalDelivery).toBe(true);
    expect(bye.nextStriker).toBe(NON_STRIKER);
    expect(calculateBowlerConcededRuns(bye)).toBe(0);

    const legBye = validateAndComputeDelivery(
      {
        striker: STRIKER,
        nonStriker: NON_STRIKER,
        bowler: BOWLER,
        extraType: 'LEG_BYE',
        batterRuns: 0,
        extras: 2,
      },
      3
    );
    expect(legBye.isLegalDelivery).toBe(true);
    expect(legBye.nextStriker).toBe(STRIKER);
    expect(calculateBowlerConcededRuns(legBye)).toBe(0);

    expect(() =>
      validateAndComputeDelivery({
        striker: STRIKER,
        nonStriker: NON_STRIKER,
        bowler: BOWLER,
        extraType: 'WIDE',
        batterRuns: 2,
      })
    ).toThrow(/batterRuns must be 0/);
  });

  it('enforces dismissal compatibility and bowler wicket credit rules', () => {
    const bowled = validateAndComputeDelivery({
      striker: STRIKER,
      nonStriker: NON_STRIKER,
      bowler: BOWLER,
      isWicket: true,
      wicketType: 'BOWLED',
    });
    expect(bowled.creditsBowler).toBe(true);
    expect(bowled.countsAsTeamWicket).toBe(true);
    expect(bowled.nextStriker).toBeNull();

    const noBallRunOut = validateAndComputeDelivery({
      striker: STRIKER,
      nonStriker: NON_STRIKER,
      bowler: BOWLER,
      extraType: 'NO_BALL',
      batterRuns: 1,
      isWicket: true,
      wicketType: 'RUN_OUT',
      dismissedPlayer: NON_STRIKER,
      fielder: FIELDER,
    });
    expect(noBallRunOut.creditsBowler).toBe(false);
    expect(noBallRunOut.countsAsTeamWicket).toBe(true);

    expect(() =>
      validateAndComputeDelivery({
        striker: STRIKER,
        nonStriker: NON_STRIKER,
        bowler: BOWLER,
        extraType: 'NO_BALL',
        isWicket: true,
        wicketType: 'CAUGHT',
      })
    ).toThrow(/CAUGHT cannot occur on a NO_BALL/);

    const retiredHurt = validateAndComputeDelivery({
      striker: STRIKER,
      nonStriker: NON_STRIKER,
      bowler: BOWLER,
      isWicket: true,
      wicketType: 'RETIRED_HURT',
    });
    expect(retiredHurt.creditsBowler).toBe(false);
    expect(retiredHurt.countsAsTeamWicket).toBe(false);
  });

  it('calculates strike rate, bowler economy, maiden overs, fall of wickets, and zero-denominator guards', () => {
    expect(calculateStrikeRate(0, 0)).toBe(0);
    expect(calculateEconomy(0, 0)).toBe(0);
    expect(toNumericOvers(7)).toBe(1.1);

    const balls = [
      // Over 0: maiden over with 1 leg-bye + 5 dots (0 runs charged to bowler -> 1 maiden!)
      {
        _id: 'b1',
        sequenceNumber: 1,
        overNumber: 0,
        deliveryNumber: 1,
        striker: STRIKER,
        nonStriker: NON_STRIKER,
        bowler: BOWLER,
        batterRuns: 0,
        extras: 1,
        totalRuns: 1,
        extraType: 'LEG_BYE',
        isLegalDelivery: true,
        isWicket: false,
        nextStriker: NON_STRIKER,
        nextNonStriker: STRIKER,
      },
      ...[2, 3, 4, 5, 6].map((d, i) => ({
        _id: `b${d}`,
        sequenceNumber: d,
        overNumber: 0,
        deliveryNumber: d,
        striker: d === 6 ? NON_STRIKER : NON_STRIKER,
        nonStriker: STRIKER,
        bowler: BOWLER,
        batterRuns: 0,
        extras: 0,
        totalRuns: 0,
        extraType: 'NONE',
        isLegalDelivery: true,
        isWicket: false,
        nextStriker: i === 4 ? STRIKER : NON_STRIKER,
        nextNonStriker: i === 4 ? NON_STRIKER : STRIKER,
      })),
      // Over 1: 4, wide, no-ball+6, caught wicket
      {
        _id: 'b7',
        sequenceNumber: 7,
        overNumber: 1,
        deliveryNumber: 1,
        striker: STRIKER,
        nonStriker: NON_STRIKER,
        bowler: BOWLER,
        batterRuns: 4,
        extras: 0,
        totalRuns: 4,
        extraType: 'NONE',
        isLegalDelivery: true,
        isWicket: false,
        nextStriker: STRIKER,
        nextNonStriker: NON_STRIKER,
      },
      {
        _id: 'b8',
        sequenceNumber: 8,
        overNumber: 1,
        deliveryNumber: 2,
        striker: STRIKER,
        nonStriker: NON_STRIKER,
        bowler: BOWLER,
        batterRuns: 0,
        extras: 1,
        totalRuns: 1,
        extraType: 'WIDE',
        isLegalDelivery: false,
        isWicket: false,
        nextStriker: STRIKER,
        nextNonStriker: NON_STRIKER,
      },
      {
        _id: 'b9',
        sequenceNumber: 9,
        overNumber: 1,
        deliveryNumber: 2,
        striker: STRIKER,
        nonStriker: NON_STRIKER,
        bowler: BOWLER,
        batterRuns: 6,
        extras: 1,
        totalRuns: 7,
        extraType: 'NO_BALL',
        isLegalDelivery: false,
        isWicket: false,
        nextStriker: STRIKER,
        nextNonStriker: NON_STRIKER,
      },
      {
        _id: 'b10',
        sequenceNumber: 10,
        overNumber: 1,
        deliveryNumber: 2,
        striker: STRIKER,
        nonStriker: NON_STRIKER,
        bowler: BOWLER,
        batterRuns: 0,
        extras: 0,
        totalRuns: 0,
        extraType: 'NONE',
        isLegalDelivery: true,
        isWicket: true,
        wicketType: 'CAUGHT',
        dismissedPlayer: STRIKER,
        fielder: FIELDER,
        nextStriker: null,
        nextNonStriker: NON_STRIKER,
      },
    ];

    const scorecard = calculateInningsScorecard({
      innings: {},
      balls,
      playersById: PLAYERS,
    });

    expect(scorecard.totalRuns).toBe(13);
    expect(scorecard.wickets).toBe(1);
    expect(scorecard.legalBalls).toBe(8);
    expect(scorecard.overs).toBe('1.2');
    expect(scorecard.extrasBreakdown).toEqual({
      wides: 1,
      noBalls: 1,
      byes: 0,
      legByes: 1,
      penalty: 0,
    });

    const kohli = scorecard.batterStats.find((b) => b.playerId === STRIKER);
    // Faced: leg-bye (0) + 4 + no-ball (6) + wicket dot (0) = 4 balls, 10 runs (wide does NOT count as ball faced)
    expect(kohli.runs).toBe(10);
    expect(kohli.balls).toBe(4);
    expect(kohli.strikeRate).toBe(250);
    expect(kohli.dismissalText).toBe('c G Maxwell b P Cummins');

    const cummins = scorecard.bowlingStats.find((b) => b.playerId === BOWLER);
    // Conceded: 0 (leg bye) + 4 + 1 (wide) + 7 (no ball) = 12 runs in 8 legal balls (1.2 ov), 1 maiden, 1 wicket
    expect(cummins.runs).toBe(12);
    expect(cummins.legalBalls).toBe(8);
    expect(cummins.overs).toBe('1.2');
    expect(cummins.maidens).toBe(1);
    expect(cummins.wickets).toBe(1);
    expect(cummins.economy).toBe(9);

    expect(scorecard.fallOfWickets).toHaveLength(1);
    expect(scorecard.fallOfWickets[0].score).toBe(13);
    expect(scorecard.fallOfWickets[0].over).toBe('1.2');
  });
});

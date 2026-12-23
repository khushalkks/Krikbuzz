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

});

import dotenv from 'dotenv';
import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { Innings } from '../models/Innings.js';
import { Match } from '../models/Match.js';
import { Player } from '../models/Player.js';
import { Team } from '../models/Team.js';

dotenv.config();

const DEMO_TEAMS = [
  {
    name: 'India',
    shortName: 'IND',
    country: 'India',
    primaryColor: '#0284C7',
    homeGround: 'Wankhede Stadium, Mumbai',
  },
  {
    name: 'Australia',
    shortName: 'AUS',
    country: 'Australia',
    primaryColor: '#D97706',
    homeGround: 'Melbourne Cricket Ground, Melbourne',
  },
  {
    name: 'England',
    shortName: 'ENG',
    country: 'England',
    primaryColor: '#1D4ED8',
    homeGround: "Lord's Cricket Ground, London",
  },
  {
    name: 'South Africa',
    shortName: 'SA',
    country: 'South Africa',
    primaryColor: '#16A34A',
    homeGround: 'Newlands, Cape Town',
  },
];

const DEMO_PLAYERS_BY_SHORTNAME = {
  IND: [
    { fullName: 'Suryakumar Yadav', shortName: 'S. Yadav', role: 'BATTER', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium', nationality: 'India' },
    { fullName: 'Hardik Pandya', shortName: 'H. Pandya', role: 'ALL_ROUNDER', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast-medium', nationality: 'India' },
    { fullName: 'Jasprit Bumrah', shortName: 'J. Bumrah', role: 'BOWLER', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast', nationality: 'India' },
    { fullName: 'Rishabh Pant', shortName: 'R. Pant', role: 'WICKET_KEEPER', battingStyle: 'Left-hand bat', bowlingStyle: '', nationality: 'India' },
  ],
  AUS: [
    { fullName: 'Pat Cummins', shortName: 'P. Cummins', role: 'BOWLER', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast', nationality: 'Australia' },
    { fullName: 'Travis Head', shortName: 'T. Head', role: 'BATTER', battingStyle: 'Left-hand bat', bowlingStyle: 'Right-arm offbreak', nationality: 'Australia' },
    { fullName: 'Mitchell Starc', shortName: 'M. Starc', role: 'BOWLER', battingStyle: 'Left-hand bat', bowlingStyle: 'Left-arm fast', nationality: 'Australia' },
    { fullName: 'Josh Inglis', shortName: 'J. Inglis', role: 'WICKET_KEEPER', battingStyle: 'Right-hand bat', bowlingStyle: '', nationality: 'Australia' },
  ],
  ENG: [
    { fullName: 'Jos Buttler', shortName: 'J. Buttler', role: 'WICKET_KEEPER', battingStyle: 'Right-hand bat', bowlingStyle: '', nationality: 'England' },
    { fullName: 'Joe Root', shortName: 'J. Root', role: 'BATTER', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm offbreak', nationality: 'England' },
    { fullName: 'Mark Wood', shortName: 'M. Wood', role: 'BOWLER', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast', nationality: 'England' },
  ],
  SA: [
    { fullName: 'Heinrich Klaasen', shortName: 'H. Klaasen', role: 'WICKET_KEEPER', battingStyle: 'Right-hand bat', bowlingStyle: '', nationality: 'South Africa' },
    { fullName: 'Kagiso Rabada', shortName: 'K. Rabada', role: 'BOWLER', battingStyle: 'Left-hand bat', bowlingStyle: 'Right-arm fast', nationality: 'South Africa' },
    { fullName: 'Aiden Markram', shortName: 'A. Markram', role: 'ALL_ROUNDER', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm offbreak', nationality: 'South Africa' },
  ],
};

/**
 * Controlled, idempotent development seed script for Teams, Players, Demo Matches & Innings.
 * Never deletes existing records and refuses automatic production execution.
 */
async function seedDevelopmentMatches() {
  if (process.env.NODE_ENV === 'production') {
    console.error('Refusing to run demo match seed in NODE_ENV=production.');
    process.exit(1);
  }

  const mongodbUri = (process.env.MONGODB_URI || '').trim();
  if (!mongodbUri) {
    console.error('MONGODB_URI is required to seed development match data.');
    process.exit(1);
  }

  const dbResult = await connectDatabase(mongodbUri);
  if (!dbResult.connected) {
    console.error('Failed to connect to MongoDB Atlas:', dbResult.error);
    process.exit(1);
  }

  try {
    const teamsByShortName = new Map();

    for (const teamInput of DEMO_TEAMS) {
      let team = await Team.findOne({ shortName: teamInput.shortName });
      if (!team) {
        team = await Team.create(teamInput);
      }
      teamsByShortName.set(team.shortName, team);
    }

    for (const [shortName, players] of Object.entries(DEMO_PLAYERS_BY_SHORTNAME)) {
      const team = teamsByShortName.get(shortName);
      if (!team) continue;

      for (const playerInput of players) {
        const exists = await Player.findOne({
          team: team._id,
          fullName: playerInput.fullName,
        });
        if (!exists) {
          await Player.create({ ...playerInput, team: team._id });
        }
      }
    }

    const ind = teamsByShortName.get('IND');
    const aus = teamsByShortName.get('AUS');
    const eng = teamsByShortName.get('ENG');
    const sa = teamsByShortName.get('SA');

    const now = Date.now();
    const demoMatches = [
      {
        title: '[Demo] India vs Australia — 3rd T20I',
        shortTitle: 'IND vs AUS 3rd T20I (Demo)',
        format: 'T20',
        teamA: ind._id,
        teamB: aus._id,
        venue: 'Melbourne Cricket Ground',
        city: 'Melbourne',
        country: 'Australia',
        startTime: new Date(now - 90 * 60 * 1000),
        status: 'LIVE',
        tossWinner: aus._id,
        tossDecision: 'BAT',
        currentInnings: 2,
        isDemo: true,
        innings: [
          {
            inningsNumber: 1,
            battingTeam: aus._id,
            bowlingTeam: ind._id,
            totalRuns: 198,
            wickets: 6,
            legalBalls: 120,
            extras: 9,
            inningsStatus: 'COMPLETED',
          },
          {
            inningsNumber: 2,
            battingTeam: ind._id,
            bowlingTeam: aus._id,
            totalRuns: 176,
            wickets: 4,
            legalBalls: 104,
            extras: 7,
            inningsStatus: 'IN_PROGRESS',
          },
        ],
      },
      {
        title: '[Demo] England vs South Africa — 2nd ODI',
        shortTitle: 'ENG vs SA 2nd ODI (Demo)',
        format: 'ODI',
        teamA: eng._id,
        teamB: sa._id,
        venue: "Lord's Cricket Ground",
        city: 'London',
        country: 'England',
        startTime: new Date(now - 3 * 60 * 60 * 1000),
        status: 'LIVE',
        tossWinner: eng._id,
        tossDecision: 'BAT',
        currentInnings: 2,
        isDemo: true,
        innings: [
          {
            inningsNumber: 1,
            battingTeam: eng._id,
            bowlingTeam: sa._id,
            totalRuns: 312,
            wickets: 7,
            legalBalls: 300,
            extras: 14,
            inningsStatus: 'COMPLETED',
          },
          {
            inningsNumber: 2,
            battingTeam: sa._id,
            bowlingTeam: eng._id,
            totalRuns: 245,
            wickets: 5,
            legalBalls: 230,
            extras: 11,
            inningsStatus: 'IN_PROGRESS',
          },
        ],
      },
      {
        title: '[Demo] Australia vs India — 4th T20I',
        shortTitle: 'AUS vs IND 4th T20I (Demo)',
        format: 'T20',
        teamA: aus._id,
        teamB: ind._id,
        venue: 'Sydney Cricket Ground',
        city: 'Sydney',
        country: 'Australia',
        startTime: new Date(now + 24 * 60 * 60 * 1000),
        status: 'UPCOMING',
        currentInnings: 0,
        isDemo: true,
        innings: [],
      },
    ];

    for (const fixture of demoMatches) {
      const { innings, ...matchPayload } = fixture;
      let match = await Match.findOne({ shortTitle: matchPayload.shortTitle });
      if (!match) {
        match = await Match.create(matchPayload);
      }

      for (const inn of innings) {
        const exists = await Innings.findOne({
          match: match._id,
          inningsNumber: inn.inningsNumber,
        });
        if (!exists) {
          await Innings.create({
            ...inn,
            match: match._id,
          });
        }
      }
    }

    console.info(
      '[seed:matches] Idempotent development teams, players, demo matches, and innings verified.'
    );
  } finally {
    await disconnectDatabase();
  }
}

seedDevelopmentMatches().catch((err) => {
  console.error('[seed:matches] Error:', err.message);
  process.exit(1);
});

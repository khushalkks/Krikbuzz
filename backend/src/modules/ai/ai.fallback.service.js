export function buildFallbackCommentary({
  ball,
  context = null,
  style = 'PROFESSIONAL',
}) {
  const striker =
    ball.strikerName || ball.striker?.shortName || ball.striker?.fullName || 'Batter';
  const bowler =
    ball.bowlerName || ball.bowler?.shortName || ball.bowler?.fullName || 'Bowler';
  const team = context?.innings?.battingShortName || 'The batting side';
  const scoreTag = context?.innings
    ? ` ${team} moves to ${context.innings.runs}/${context.innings.wickets} (${context.innings.overs} ov).`
    : '';

  if (ball.isWicket) {
    const dismissal = ball.wicketType
      ? ball.wicketType.toLowerCase().replace(/_/g, ' ')
      : 'out';
    if (style === 'SHORT') {
      return `WICKET! ${striker} is dismissed (${dismissal}) off ${bowler}!`;
    }
    return `Wicket! ${bowler} strikes as ${striker} is out (${dismissal}).${scoreTag}`;
  }

  if (ball.extraType === 'WIDE') {
    return style === 'SHORT'
      ? `Wide from ${bowler}, ${ball.extras} extra added.`
      : `${bowler} strays down the side for a wide, adding ${ball.extras} extra run${ball.extras > 1 ? 's' : ''}.${scoreTag}`;
  }

  if (ball.extraType === 'NO_BALL') {
    return `${bowler} oversteps for a no-ball! ${ball.totalRuns} run${ball.totalRuns === 1 ? '' : 's'} added to ${team}.${scoreTag}`;
  }

  if (ball.extraType === 'BYE' || ball.extraType === 'LEG_BYE') {
    const label = ball.extraType === 'BYE' ? 'bye' : 'leg-bye';
    return `${bowler} to ${striker}, ${ball.extras} ${label}${ball.extras > 1 ? 's' : ''} taken.${scoreTag}`;
  }

  if (Number(ball.batterRuns) === 6) {
    if (style === 'SHORT') {
      return `SIX! ${striker} launches ${bowler} over the ropes!`;
    }
    if (style === 'ENERGETIC') {
      return `Maximum! ${striker} clears the boundary cleanly off ${bowler} for six runs!${scoreTag}`;
    }
    return `Six runs! ${striker} dispatches ${bowler} cleanly over the ropes.${scoreTag}`;
  }

  if (Number(ball.batterRuns) === 4) {
    if (style === 'SHORT') {
      return `FOUR! ${striker} finds the boundary off ${bowler}!`;
    }
    return `A boundary! ${striker} puts ${bowler} away cleanly to add four runs.${scoreTag}`;
  }

  if (Number(ball.batterRuns) === 0) {
    return style === 'SHORT'
      ? `Dot ball from ${bowler} to ${striker}.`
      : `Good discipline from ${bowler} as ${striker} plays out a dot delivery.${scoreTag}`;
  }

  const r = Number(ball.batterRuns) || 0;
  return `${striker} works ${bowler} for ${r} run${r === 1 ? '' : 's'} to rotate strike.${scoreTag}`;
}

export function buildFallbackAskAnswer({ context, question }) {
  const q = String(question || '').toLowerCase();
  const inn = context.innings;

  if (!context.isDataSufficient || !inn) {
    return {
      answer: `${context.title} (${context.format}) is currently ${context.status}. Authoritative ball-by-ball telemetry has not started yet, so detailed tactical analysis is unavailable.`,
      status: 'FALLBACK',
    };
  }

  if (q.includes('required') || q.includes('target') || q.includes('need')) {
    if (inn.target !== null && inn.target !== undefined) {
      return {
        answer: `[Fallback Notice — Gemini unavailable] Authoritative telemetry at sequence #${context.sequenceNumber}: ${inn.battingShortName} is ${inn.runs}/${inn.wickets} in ${inn.overs} overs, needing ${inn.runsNeeded} runs off ${inn.ballsRemaining ?? 'remaining'} balls at a required rate of ${inn.requiredRunRate ?? 'N/A'} to reach ${inn.target}.`,
        status: 'FALLBACK',
      };
    }
    return {
      answer: `[Fallback Notice — Gemini unavailable] ${inn.battingShortName} is batting first at ${inn.runs}/${inn.wickets} (${inn.overs} overs, CRR ${inn.runRate}). No chase target is set yet.`,
      status: 'FALLBACK',
    };
  }

  if (q.includes('bowler') || q.includes('bowling')) {
    const topBowler = [...(context.bowlers || [])].sort(
      (a, b) => b.wickets - a.wickets || a.economy - b.economy
    )[0];
    if (topBowler) {
      return {
        answer: `[Fallback Notice — Gemini unavailable] Leading bowler from persisted data: ${topBowler.name} with ${topBowler.wickets}/${topBowler.runsConceded} in ${topBowler.overs} overs (economy ${topBowler.economy}). ${inn.battingShortName} is ${inn.runs}/${inn.wickets} (CRR ${inn.runRate}).`,
        status: 'FALLBACK',
      };
    }
  }

  if (q.includes('batter') || q.includes('batsman') || q.includes('best')) {
    const topBatter = [...(context.batters || [])].sort(
      (a, b) => b.runs - a.runs || b.strikeRate - a.strikeRate
    )[0];
    if (topBatter) {
      return {
        answer: `[Fallback Notice — Gemini unavailable] Top batter from authoritative scorecard: ${topBatter.name} with ${topBatter.runs} runs off ${topBatter.balls} balls (SR ${topBatter.strikeRate}, ${topBatter.fours} fours, ${topBatter.sixes} sixes).`,
        status: 'FALLBACK',
      };
    }
  }

  if (q.includes('wicket')) {
    const lastFow = (context.fallOfWickets || []).at(-1);
    if (lastFow) {
      return {
        answer: `[Fallback Notice — Gemini unavailable] Most recent wicket fell at ${lastFow.scoreAtWicket}/${lastFow.wicketNumber} (${lastFow.over} ov): ${lastFow.batterName || 'Batter'} (${lastFow.wicketType}).`,
        status: 'FALLBACK',
      };
    }
    return {
      answer: `[Fallback Notice — Gemini unavailable] No wickets have fallen in the current innings (${inn.runs}/${inn.wickets}, ${inn.overs} ov).`,
      status: 'FALLBACK',
    };
  }

  if (q.includes('partnership')) {
    return {
      answer: `[Fallback Notice — Gemini unavailable] Current partnership stands at ${context.partnership?.runs || 0} runs off ${context.partnership?.balls || 0} legal balls. Overall score: ${inn.battingShortName} ${inn.runs}/${inn.wickets} (${inn.overs} ov).`,
      status: 'FALLBACK',
    };
  }

  return {
    answer: `[Fallback Notice — Gemini AI provider is currently unavailable for deeper tactical interpretation] Authoritative live state at sequence #${context.sequenceNumber}: ${context.title} (${context.status}) — ${inn.battingShortName} ${inn.runs}/${inn.wickets} in ${inn.overs} overs (CRR ${inn.runRate}).`,
    status: 'FALLBACK',
  };
}

export function extractAuthoritativeInsights(context) {
  const insights = [];
  const overs = context.overProgression || [];
  const recentBalls = context.recentBalls || [];
  const fow = context.fallOfWickets || [];
  const seqEnd = Number(context.sequenceNumber) || 1;
  const seqStart = recentBalls.length > 0 ? recentBalls[0].sequenceNumber : 1;

  // 1. Big over detection (>= 14 runs in an over)
  const bigOver = [...overs].sort((a, b) => b.runs - a.runs)[0];
  if (bigOver && bigOver.runs >= 14) {
    insights.push({
      title: `High-scoring ${bigOver.overLabel || `Over ${bigOver.overNumber + 1}`}`,
      description: `${context.innings?.battingShortName || 'The batting side'} looted ${bigOver.runs} runs in ${bigOver.overLabel || `Over ${bigOver.overNumber + 1}`}, injecting clear scoring momentum.`,
      category: 'BIG_OVER',
      importance: bigOver.runs >= 18 ? 'HIGH' : 'MEDIUM',
      evidence: {
        fromSequence: seqStart,
        toSequence: seqEnd,
        statistics: {
          overNumber: bigOver.overNumber + 1,
          runsInOver: bigOver.runs,
          cumulativeRuns: bigOver.cumulativeRuns,
        },
      },
    });
  }

  // 2. Collapse / cluster of wickets (2+ wickets within 12 legal deliveries)
  if (fow.length >= 2) {
    const lastTwo = fow.slice(-2);
    insights.push({
      title: 'Cluster of wickets',
      description: `${lastTwo.length} recent dismissals shifted pressure back onto ${context.innings?.battingShortName || 'the batting team'}, most recently ${lastTwo[lastTwo.length - 1].batterName || 'a batter'} at ${lastTwo[lastTwo.length - 1].scoreAtWicket}/${lastTwo[lastTwo.length - 1].wicketNumber}.`,
      category: fow.length >= 3 ? 'COLLAPSE' : 'KEY_WICKET',
      importance: 'HIGH',
      evidence: {
        fromSequence: seqStart,
        toSequence: seqEnd,
        statistics: {
          wicketsLost: fow.length,
          latestScoreAtWicket: lastTwo[lastTwo.length - 1].scoreAtWicket,
        },
      },
    });
  } else if (fow.length === 1) {
    insights.push({
      title: 'Key breakthrough wicket',
      description: `${context.innings?.bowlingShortName || 'The bowling side'} struck at ${fow[0].scoreAtWicket}/${fow[0].wicketNumber} (${fow[0].over} ov) removing ${fow[0].batterName || 'the batter'}.`,
      category: 'KEY_WICKET',
      importance: 'MEDIUM',
      evidence: {
        fromSequence: seqStart,
        toSequence: seqEnd,
        statistics: {
          wicketNumber: fow[0].wicketNumber,
          scoreAtWicket: fow[0].scoreAtWicket,
        },
      },
    });
  }

  // 3. Major partnership
  if ((context.partnership?.runs || 0) >= 35) {
    insights.push({
      title: 'Substantial partnership',
      description: `The active stand has produced ${context.partnership.runs} runs in ${context.partnership.balls} balls, stabilizing the innings.`,
      category: 'PARTNERSHIP',
      importance: context.partnership.runs >= 60 ? 'HIGH' : 'MEDIUM',
      evidence: {
        fromSequence: seqStart,
        toSequence: seqEnd,
        statistics: { ...context.partnership },
      },
    });
  }

  // 4. Costly bowling spell vs economical spell
  const costlyBowler = [...(context.bowlers || [])]
    .filter((b) => b.legalBalls >= 6)
    .sort((a, b) => b.economy - a.economy)[0];
  if (costlyBowler && costlyBowler.economy >= 10) {
    insights.push({
      title: `Expensive spell from ${costlyBowler.name}`,
      description: `${costlyBowler.name} has conceded ${costlyBowler.runsConceded} runs in ${costlyBowler.overs} overs (economy ${costlyBowler.economy}), giving batters scoring relief.`,
      category: 'COSTLY_SPELL',
      importance: 'MEDIUM',
      evidence: {
        fromSequence: seqStart,
        toSequence: seqEnd,
        statistics: {
          bowler: costlyBowler.name,
          overs: costlyBowler.overs,
          runsConceded: costlyBowler.runsConceded,
          economy: costlyBowler.economy,
        },
      },
    });
  }

  // 5. Phase momentum / death overs surge
  const death = context.phases?.death;
  if (death && death.legalBalls >= 6 && Number(death.runRate) >= 10) {
    insights.push({
      title: 'Death-overs acceleration',
      description: `${context.innings?.battingShortName || 'The batting team'} scored ${death.runs} runs at ${death.runRate} RPO during ${death.label}.`,
      category: 'DEATH_OVERS',
      importance: 'HIGH',
      evidence: {
        fromSequence: seqStart,
        toSequence: seqEnd,
        statistics: { ...death },
      },
    });
  }

  return insights;
}

export function buildFallbackSummary({ context, summaryType = 'CURRENT' }) {
  const inn = context.innings;
  const topBatters = [...(context.batters || [])]
    .sort((a, b) => b.runs - a.runs || b.strikeRate - a.strikeRate)
    .slice(0, 3);
  const topBowlers = [...(context.bowlers || [])]
    .sort((a, b) => b.wickets - a.wickets || a.economy - b.economy)
    .slice(0, 3);
  const turningPoints = extractAuthoritativeInsights(context);

  if (!inn || !context.isDataSufficient) {
    return {
      matchId: context.matchId,
      summaryType,
      contextSequenceNumber: context.sequenceNumber,
      headline: `${context.shortTitle || context.title} — Awaiting Play`,
      summary: `${context.title} (${context.format}) is currently ${context.status}. Summary analytics will update once deliveries are bowled.`,
      keyHighlights: [`Match status: ${context.status}`, context.toss],
      topBatters: [],
      topBowlers: [],
      turningPoints: [],
      provider: 'deterministic-fallback',
      model: 'template-v1',
      isFallback: true,
      generatedAt: new Date().toISOString(),
    };
  }

  const chaseText =
    inn.target !== null && inn.target !== undefined
      ? ` Chasing ${inn.target}, they need ${inn.runsNeeded} more runs at ${inn.requiredRunRate ?? 'N/A'} RPO.`
      : '';

  const headline = `${inn.battingShortName} at ${inn.runs}/${inn.wickets} (${inn.overs} ov) vs ${inn.bowlingShortName}`;
  const summary = `${inn.battingTeam} has reached ${inn.runs}/${inn.wickets} in ${inn.overs} overs (run rate ${inn.runRate}) against ${inn.bowlingTeam}.${chaseText}`.trim();

  const keyHighlights = [
    `Current innings: ${inn.battingShortName} ${inn.runs}/${inn.wickets} (${inn.overs} overs, RR ${inn.runRate})`,
    `Active partnership: ${context.partnership?.runs || 0} runs (${context.partnership?.balls || 0} balls)`,
  ];
  if (topBatters[0]) {
    keyHighlights.push(
      `Top scorer: ${topBatters[0].name} ${topBatters[0].runs} (${topBatters[0].balls}b, SR ${topBatters[0].strikeRate})`
    );
  }
  if (topBowlers[0]) {
    keyHighlights.push(
      `Top bowler: ${topBowlers[0].name} ${topBowlers[0].wickets}/${topBowlers[0].runsConceded} (Econ ${topBowlers[0].economy})`
    );
  }

  return {
    matchId: context.matchId,
    summaryType,
    contextSequenceNumber: context.sequenceNumber,
    headline,
    summary,
    keyHighlights,
    topBatters,
    topBowlers,
    turningPoints,
    provider: 'deterministic-fallback',
    model: 'template-v1',
    isFallback: true,
    generatedAt: new Date().toISOString(),
  };
}

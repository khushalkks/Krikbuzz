import mongoose from 'mongoose';
import { Match } from '../models/Match.js';
import { NewsArticle } from '../models/NewsArticle.js';

const DEFAULT_EDITORIAL_ARTICLES = [
  {
    slug: 'krikbuzz-live-match-centre-architecture',
    title: 'Real-Time Cricket Telemetry: Legal Balls, Extras & Phase Momentum',
    summary:
      'How authoritative MongoDB ball sequences separate wides and no-balls from legal overs to power live CRR, strike rates, and over-by-over predictions.',
    category: 'Analytics',
    readTime: '3 min read',
    publishedLabel: 'Featured',
    isDemo: true,
  },
  {
    slug: 'death-over-prediction-strategy',
    title: 'Death-Over Tactics: Pace Variations vs Boundary Clearing Runs',
    summary:
      'Breaking down why Overs 16–20 see higher variance between 0–5 wicket clusters and 11+ surges across T20 chase scenarios.',
    category: 'Tactics',
    readTime: '4 min read',
    publishedLabel: 'Editorial',
    isDemo: true,
  },
  {
    slug: 'ai-commentary-grounded-in-scorecards',
    title: 'Grounded Match Intelligence: Zero-Hallucination Score Summaries',
    summary:
      'Every AI delivery narrative and tactical insight cross-checks committed ball events so scores and wickets stay 100% consistent.',
    category: 'Match Report',
    readTime: '3 min read',
    publishedLabel: 'Dispatch',
    isDemo: true,
  },
  {
    slug: 'international-squad-depth-2026',
    title: 'Squad Rotation & Bowling Combinations Across Multi-Format Series',
    summary:
      'Comparing multi-phase bowling economy splits between new-ball pace spells and middle-over wrist spin.',
    category: 'Squads',
    readTime: '4 min read',
    publishedLabel: 'Preview',
    isDemo: true,
  },
];

export async function ensureDemoNewsArticles() {
  if (mongoose.connection.readyState !== 1) return [];
  const count = await NewsArticle.countDocuments({});
  if (count > 0) return [];
  for (const item of DEFAULT_EDITORIAL_ARTICLES) {
    await NewsArticle.findOneAndUpdate(
      { slug: item.slug },
      { $setOnInsert: item },
      { upsert: true, new: true }
    );
  }
  return DEFAULT_EDITORIAL_ARTICLES;
}

export async function listNewsArticles({ category = 'ALL', limit = 4 } = {}) {
  const safeLimit = Math.min(20, Math.max(1, Number(limit) || 4));
  const normalizedCategory =
    category && category !== 'ALL' ? String(category).trim() : null;

  if (mongoose.connection.readyState !== 1 && typeof NewsArticle.find?.mock === 'undefined') {
    const filtered = normalizedCategory
      ? DEFAULT_EDITORIAL_ARTICLES.filter((a) => a.category === normalizedCategory)
      : DEFAULT_EDITORIAL_ARTICLES;
    return filtered.slice(0, safeLimit).map((item, idx) => ({
      id: item.slug || `editorial-${idx + 1}`,
      ...item,
    }));
  }

  await ensureDemoNewsArticles();
  const filter = normalizedCategory ? { category: normalizedCategory } : {};
  const docs = await NewsArticle.find(filter)
    .sort({ publishedAt: -1 })
    .limit(safeLimit);

  // Enrich with live/recent match dispatches if editorial pool is sparse
  const items = docs.map((d) => ({
    id: String(d._id || d.slug),
    title: d.title,
    summary: d.summary,
    category: d.category,
    readTime: d.readTime || '3 min read',
    publishedAt: d.publishedLabel || new Date(d.publishedAt).toLocaleDateString(),
    isDemo: Boolean(d.isDemo),
  }));

  if (items.length < safeLimit && (!normalizedCategory || normalizedCategory === 'Match Report')) {
    const recentMatches = await Match.find({ status: { $in: ['LIVE', 'COMPLETED'] } })
      .sort({ startTime: -1 })
      .limit(safeLimit - items.length);
    for (const m of recentMatches) {
      items.push({
        id: `match-dispatch-${String(m._id)}`,
        title: `${m.shortTitle || m.title} — ${m.status === 'LIVE' ? 'Live Match Center Coverage' : 'Match Wrap'}`,
        summary:
          m.resultDescription ||
          `${m.title} (${m.format}) at ${m.venue || 'match venue'}. Follow ball-by-ball updates and over predictions.`,
        category: 'Match Report',
        readTime: '2 min read',
        publishedAt: m.status === 'LIVE' ? 'Live' : 'Recent',
        isDemo: Boolean(m.isDemo),
      });
    }
  }

  if (items.length === 0) {
    const filtered = normalizedCategory
      ? DEFAULT_EDITORIAL_ARTICLES.filter((a) => a.category === normalizedCategory)
      : DEFAULT_EDITORIAL_ARTICLES;
    return filtered.slice(0, safeLimit).map((item, idx) => ({
      id: item.slug || `editorial-${idx + 1}`,
      title: item.title,
      summary: item.summary,
      category: item.category,
      readTime: item.readTime,
      publishedAt: item.publishedLabel,
      isDemo: Boolean(item.isDemo),
    }));
  }

  return items.slice(0, safeLimit);
}

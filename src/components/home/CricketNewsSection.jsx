import { motion } from 'framer-motion';
import { BookOpen, Clock, Newspaper } from 'lucide-react';
import { useMemo } from 'react';
import { DESIGN_TOKENS } from '../../styles/designTokens';
import { Badge } from '../common/Badge';
import { Card } from '../common/Card';
import { EmptyState } from '../common/EmptyState';
import { ErrorState } from '../common/ErrorState';
import { LoadingSkeleton } from '../common/LoadingState';

export function CricketNewsSection({
  articles,
  isLoading,
  error,
  onRetry,
  searchQuery = '',
}) {
  const filteredArticles = useMemo(() => {
    if (!Array.isArray(articles)) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return articles;
    return articles.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
    );
  }, [articles, searchQuery]);

  return (
    <section aria-labelledby="cricket-news-heading" className="space-y-4">
      <div className="flex items-center gap-2.5">
        <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#8B5CF6]/15 text-[#C4B5FD]">
          <Newspaper className="h-4 w-4" aria-hidden="true" />
        </div>
        <div>
          <h2
            id="cricket-news-heading"
            className="font-display text-xl font-bold text-[#F8FAFC]"
          >
            Latest Cricket News
          </h2>
          <p className="text-xs text-[#94A3B8]">
            Match reports, tactical breakdowns, and analytics briefings
          </p>
        </div>
      </div>

      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2">
          {[1, 2, 3, 4].map((item) => (
            <LoadingSkeleton key={item} className="h-44 rounded-2xl" />
          ))}
        </div>
      ) : error ? (
        <ErrorState
          title="Could not load cricket news"
          message={error.message}
          onRetry={onRetry}
        />
      ) : filteredArticles.length === 0 ? (
        <EmptyState
          icon={Newspaper}
          title="No matching news stories"
          description="Try clearing your search filter to view all cricket editorial updates."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filteredArticles.map((article, index) => (
            <motion.div
              key={article.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.35,
                delay: index * 0.05,
                ease: DESIGN_TOKENS.motion.easeOut,
              }}
            >
              <Card
                hoverable
                as="article"
                className="flex h-full flex-col justify-between overflow-hidden"
              >
                <div
                  className={`h-2 w-full bg-gradient-to-r ${article.accent}`}
                  aria-hidden="true"
                />
                <div className="flex flex-1 flex-col justify-between p-5">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <Badge
                        variant={
                          article.category === 'BROADCAST TECH'
                            ? 'secondary'
                            : 'primary'
                        }
                      >
                        {article.category}
                      </Badge>
                      <span className="inline-flex items-center gap-1 text-xs text-[#94A3B8]">
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        {article.publishedAt}
                      </span>
                    </div>

                    <h3 className="mt-3 font-display text-lg font-bold leading-snug text-[#F8FAFC]">
                      {article.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#94A3B8]">
                      {article.summary}
                    </p>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-slate-800/80 pt-3 text-xs text-[#94A3B8]">
                    <span>By {article.author}</span>
                    <span className="inline-flex items-center gap-1 font-medium text-[#F8FAFC]">
                      <BookOpen className="h-3.5 w-3.5 text-[#22C55E]" aria-hidden="true" />
                      {article.readTime}
                    </span>
                  </div>
                </div>
              </Card>
            </motion.div>
          ))}
        </div>
      )}
    </section>
  );
}

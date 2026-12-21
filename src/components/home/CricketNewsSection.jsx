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
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-100 text-[#7C3AED]">
          <Newspaper className="h-4 w-4" aria-hidden="true" />
        </div>
        <div>
          <h2
            id="cricket-news-heading"
            className="font-display text-xl font-bold text-[#0F172A]"
          >
            Editorial <span className="editorial-italic text-2xl text-[#7C3AED]">Dispatches</span>
          </h2>
          <p className="text-xs text-[#475569]">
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
                  className={`h-1.5 w-full bg-gradient-to-r ${article.accent}`}
                  aria-hidden="true"
                />
                <div className="flex flex-1 flex-col justify-between p-5">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <Badge
                        variant={
                          article.category === 'BROADCAST TECH'
                            ? 'secondary'
                            : article.category === 'TOURNAMENT'
                              ? 'warning'
                              : article.category === 'MATCH REPORT'
                                ? 'ocean'
                                : 'primary'
                        }
                      >
                        {article.category}
                      </Badge>
                      <span className="inline-flex items-center gap-1 text-xs text-[#64748B]">
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        {article.publishedAt}
                      </span>
                    </div>

                    <h3 className="mt-3 font-display text-lg font-bold leading-snug text-[#0F172A]">
                      {article.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#475569]">
                      {article.summary}
                    </p>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-slate-200/80 pt-3 text-xs text-[#64748B]">
                    <span>By {article.author}</span>
                    <span className="inline-flex items-center gap-1 font-semibold text-[#0F172A]">
                      <BookOpen className="h-3.5 w-3.5 text-[#16A34A]" aria-hidden="true" />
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

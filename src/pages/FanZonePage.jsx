import { MessageSquare, Send, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Badge } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import { Card } from '../components/common/Card';
import { EmptyState } from '../components/common/EmptyState';
import { ErrorState } from '../components/common/ErrorState';
import { HeroSkeleton } from '../components/common/LoadingState';
import { useAsyncData } from '../hooks/useAsyncData';
import { fetchFanChatFeed } from '../services/communityService';

export function FanZonePage() {
  const { data, isLoading, error, refetch } = useAsyncData(
    fetchFanChatFeed,
    []
  );
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');

  useEffect(() => {
    if (data?.messages) {
      Promise.resolve().then(() => setMessages(data.messages));
    }
  }, [data]);

  if (isLoading) return <HeroSkeleton />;
  if (error || !data) {
    return (
      <ErrorState
        title="Fan Zone stream unavailable"
        message={error?.message}
        onRetry={refetch}
      />
    );
  }

  const handleSend = (e) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    const now = new Date();
    const timestamp = now.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });

    setMessages((prev) => [
      ...prev,
      {
        id: `msg-${Date.now()}`,
        user: 'You (Khushal)',
        team: 'IND',
        badge: 'Live Fan',
        message: text,
        timestamp,
      },
    ]);
    setDraft('');
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-pink-200 bg-gradient-to-r from-pink-50/80 via-white to-sky-50/70 p-6 shadow-soft">
        <div className="space-y-1">
          <Badge variant="live" pulse>
            Live Fan Zone
          </Badge>
          <h1 className="font-display text-2xl font-extrabold text-[#0F172A] sm:text-3xl">
            Stadium{' '}
            <span className="editorial-italic text-3xl text-[#E11D48] sm:text-4xl">
              Supporters Lounge
            </span>
          </h1>
          <p className="text-sm text-[#475569]">
            IND vs AUS • Share live reactions with fans around the globe.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm font-bold text-[#16A34A]">
          <Users className="h-4 w-4" aria-hidden="true" />
          <span className="font-mono tabular-nums">
            {data.onlineCount.toLocaleString()}
          </span>
          <span>fans online</span>
        </div>
      </header>

      <Card className="flex h-[520px] flex-col overflow-hidden">
        <div className="flex-1 space-y-3 overflow-y-auto p-5">
          {messages.length === 0 ? (
            <EmptyState
              icon={MessageSquare}
              title="No messages yet"
              description="Start the match conversation below."
            />
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className="rounded-2xl border border-slate-200/80 bg-[#F8FAFC] p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-display text-sm font-bold text-[#0F172A]">
                      {msg.user}
                    </span>
                    <Badge variant="ocean" className="text-[10px]">
                      {msg.team}
                    </Badge>
                    <span className="text-[11px] font-medium text-[#7C3AED]">
                      {msg.badge}
                    </span>
                  </div>
                  <time className="font-mono text-xs tabular-nums text-[#64748B]">
                    {msg.timestamp}
                  </time>
                </div>
                <p className="mt-1.5 text-sm text-[#334155]">{msg.message}</p>
              </div>
            ))
          )}
        </div>

        <form
          onSubmit={handleSend}
          className="flex items-center gap-3 border-t border-slate-200 bg-white p-4"
        >
          <label htmlFor="fan-chat-input" className="sr-only">
            Write a message to the Fan Zone
          </label>
          <input
            id="fan-chat-input"
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Share your live match take..."
            className="h-11 flex-1 rounded-xl border border-slate-200 bg-[#F4F7FB] px-4 text-sm text-[#0F172A] placeholder:text-slate-400 focus:border-[#0284C7] focus:bg-white focus:outline-none"
          />
          <Button type="submit" variant="primary" size="md" disabled={!draft.trim()}>
            <Send className="h-4 w-4" aria-hidden="true" />
            <span>Send</span>
          </Button>
        </form>
      </Card>
    </div>
  );
}

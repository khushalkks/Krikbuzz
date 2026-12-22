import { Bot, History, RotateCcw, Send, Sparkles, User } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Badge } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import { Card } from '../components/common/Card';
import { ErrorState } from '../components/common/ErrorState';
import { HeroSkeleton } from '../components/common/LoadingState';
import { useAsyncData } from '../hooks/useAsyncData';
import { askCricketAi, fetchAiAssistantInit } from '../services/communityService';

const WELCOME_MESSAGE = {
  id: 'welcome',
  role: 'assistant',
  text: 'Welcome to Krikbuzz AI Studio. Ask me about live win probabilities, pitch behaviour, batter-bowler matchups, or Over 18 projections.',
  meta: 'Broadcast Analyst Ready',
};

export function AskAIPage() {
  const { data, isLoading, error, refetch } = useAsyncData(
    fetchAiAssistantInit,
    []
  );
  const [prompt, setPrompt] = useState('');
  const [isThinking, setIsThinking] = useState(false);
  const [threads, setThreads] = useState([WELCOME_MESSAGE]);
  const activeAbortRef = useRef(null);

  useEffect(() => {
    return () => {
      activeAbortRef.current?.abort();
    };
  }, []);

  if (isLoading) return <HeroSkeleton />;
  if (error || !data) {
    return (
      <ErrorState
        title="Ask AI Studio unavailable"
        message={error?.message}
        onRetry={refetch}
      />
    );
  }

  const submitQuestion = async (questionText) => {
    const clean = questionText.trim();
    if (!clean || isThinking) return;

    activeAbortRef.current?.abort();
    const controller = new AbortController();
    activeAbortRef.current = controller;

    const userMsg = {
      id: `user-${Date.now()}`,
      role: 'user',
      text: clean,
    };
    setThreads((prev) => [...prev, userMsg]);
    setPrompt('');
    setIsThinking(true);

    try {
      const res = await askCricketAi(clean, { signal: controller.signal });
      setThreads((prev) => [
        ...prev,
        {
          id: `ai-${Date.now()}`,
          role: 'assistant',
          text: res.answer,
          meta: res.confidence,
        },
      ]);
    } catch (err) {
      if (err?.name === 'AbortError') return;
      setThreads((prev) => [
        ...prev,
        {
          id: `ai-err-${Date.now()}`,
          role: 'assistant',
          text: 'Unable to reach the AI tactical model right now. Please try again.',
          meta: 'Fallback Notice',
        },
      ]);
    } finally {
      setIsThinking(false);
    }
  };

  const handleClearChat = () => {
    activeAbortRef.current?.abort();
    setIsThinking(false);
    setThreads([WELCOME_MESSAGE]);
  };

  const userPromptsHistory = threads.filter((t) => t.role === 'user');

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-violet-200 bg-gradient-to-r from-violet-50/80 via-white to-sky-50/70 p-6 shadow-soft">
        <div>
          <Badge variant="secondary">Ask Krikbuzz AI</Badge>
          <h1 className="mt-2 font-display text-2xl font-extrabold text-[#0F172A] sm:text-3xl">
            Tactical Cricket{' '}
            <span className="editorial-italic text-3xl text-[#7C3AED] sm:text-4xl">
              Intelligence Studio
            </span>
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Explore real-time strategy, matchup splits, and pitch analytics
            through conversational AI.
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={handleClearChat}
          disabled={userPromptsHistory.length === 0 && !isThinking}
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Clear Chat
        </Button>
      </header>

      <div className="grid gap-6 lg:grid-cols-12">
        <aside className="space-y-4 lg:col-span-4">
          <Card tint="violet" className="p-4 space-y-3">
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#7C3AED]">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              Suggested Questions
            </p>
            <div className="space-y-2">
              {data.suggestions.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => submitQuestion(q)}
                  className="w-full rounded-xl border border-violet-200/80 bg-white p-3 text-left text-xs font-medium text-[#0F172A] transition-colors hover:border-[#7C3AED] hover:bg-violet-50/50"
                >
                  {q}
                </button>
              ))}
            </div>
          </Card>

          <Card className="p-4 space-y-3">
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#475569]">
              <History className="h-4 w-4 text-[#0284C7]" aria-hidden="true" />
              Session History
            </p>
            {userPromptsHistory.length === 0 ? (
              <p className="text-xs text-[#64748B]">
                Your asked questions will appear here.
              </p>
            ) : (
              <ul className="space-y-2 text-xs text-[#334155]">
                {userPromptsHistory.map((item) => (
                  <li
                    key={item.id}
                    className="truncate rounded-lg bg-slate-50 px-3 py-2 border border-slate-200/70"
                  >
                    {item.text}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </aside>

        <Card className="flex h-[520px] flex-col overflow-hidden lg:col-span-8">
          <div className="flex-1 space-y-4 overflow-y-auto p-5">
            {threads.map((msg) => (
              <div
                key={msg.id}
                className={`flex gap-3 ${
                  msg.role === 'user' ? 'justify-end' : 'justify-start'
                }`}
              >
                {msg.role === 'assistant' && (
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-violet-100 text-[#7C3AED]">
                    <Bot className="h-4 w-4" aria-hidden="true" />
                  </div>
                )}
                <div
                  className={`max-w-[82%] rounded-2xl p-4 text-sm leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-[#0284C7] text-white'
                      : 'border border-slate-200 bg-[#F8FAFC] text-[#0F172A]'
                  }`}
                >
                  <p>{msg.text}</p>
                  {msg.meta && (
                    <p className="mt-2 text-[11px] font-semibold text-[#7C3AED]">
                      {msg.meta}
                    </p>
                  )}
                </div>
                {msg.role === 'user' && (
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-[#0284C7]">
                    <User className="h-4 w-4" aria-hidden="true" />
                  </div>
                )}
              </div>
            ))}

            {isThinking && (
              <div className="flex items-center gap-2 text-xs font-medium text-[#7C3AED]">
                <Sparkles className="h-4 w-4 animate-spin" aria-hidden="true" />
                Analyzing ball-by-ball telemetry...
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitQuestion(prompt);
            }}
            className="flex items-center gap-3 border-t border-slate-200 bg-white p-4"
          >
            <label htmlFor="ask-ai-input" className="sr-only">
              Ask a cricket question
            </label>
            <input
              id="ask-ai-input"
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Ask about matchups, pitch conditions, or Over 18..."
              className="h-11 flex-1 rounded-xl border border-slate-200 bg-[#F4F7FB] px-4 text-sm text-[#0F172A] placeholder:text-slate-400 focus:border-[#7C3AED] focus:bg-white focus:outline-none"
            />
            <Button
              type="submit"
              variant="secondary"
              size="md"
              disabled={!prompt.trim() || isThinking}
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              <span>Ask AI</span>
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
}

import {
  Bot,
  History,
  MessageSquarePlus,
  Mic,
  MicOff,
  RefreshCw,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
  User,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import { Card } from '../components/common/Card';
import { ErrorState } from '../components/common/ErrorState';
import { HeroSkeleton } from '../components/common/LoadingState';
import { useAsyncData } from '../hooks/useAsyncData';
import { useAuth } from '../hooks/useAuth';
import {
  askMatchAiQuestion,
  deleteMatchConversation,
  fetchAiAssistantInit,
  fetchConversationById,
  fetchMatchConversations,
} from '../services/communityService';

const WELCOME_MESSAGE = {
  id: 'welcome',
  role: 'assistant',
  text: 'Welcome to Krikbuzz AI Studio. Select a match and ask grounded questions about live scores, batter-bowler matchups, required rates, or turning points.',
  meta: 'Broadcast Analyst Ready',
};

function mapStoredMessagesToUi(messages = []) {
  if (!Array.isArray(messages) || messages.length === 0) {
    return [WELCOME_MESSAGE];
  }
  return messages.map((m, idx) => ({
    id: m.id || `stored-${idx}`,
    role: String(m.role || '').toUpperCase() === 'USER' ? 'user' : 'assistant',
    text: m.content,
    meta:
      String(m.role || '').toUpperCase() === 'ASSISTANT'
        ? [
            m.provider || 'AI Analyst',
            m.contextSequenceNumber ? `Seq #${m.contextSequenceNumber}` : null,
            m.isFallback ? 'Fallback' : null,
          ]
            .filter(Boolean)
            .join(' • ')
        : null,
    sources: m.sourceReferences || [],
    isFallback: Boolean(m.isFallback),
    isError: m.status === 'FAILED' || m.status === 'REJECTED',
  }));
}

export function AskAIPage() {
  const { isAuthenticated } = useAuth();
  const [selectedMatchIdOverride, setSelectedMatchIdOverride] = useState(null);
  const { data, isLoading, error, refetch } = useAsyncData(
    ({ signal }) =>
      fetchAiAssistantInit({ matchId: selectedMatchIdOverride, signal }),
    [selectedMatchIdOverride]
  );

  const [prompt, setPrompt] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [voiceError, setVoiceError] = useState('');
  const [isThinking, setIsThinking] = useState(false);
  const [threadsByKey, setThreadsByKey] = useState({});
  const [activeConvId, setActiveConvId] = useState(null);
  const [conversationsOverride, setConversationsOverride] = useState(null);
  const [lastFailedQuestion, setLastFailedQuestion] = useState(null);
  const activeAbortRef = useRef(null);
  const recognitionRef = useRef(null);

  const SpeechRecognitionCtor =
    typeof window !== 'undefined'
      ? window.SpeechRecognition || window.webkitSpeechRecognition
      : null;

  useEffect(() => {
    return () => {
      activeAbortRef.current?.abort();
      recognitionRef.current?.stop?.();
    };
  }, []);

  if (isLoading && !data) return <HeroSkeleton />;
  if (error || !data) {
    return (
      <ErrorState
        title="Ask AI Studio unavailable"
        message={error?.message}
        onRetry={refetch}
      />
    );
  }

  const isApiMode = data.mode === 'api';
  const matches = data.matches || [];
  const activeMatchId =
    selectedMatchIdOverride || data.selectedMatchId || 'mock-default';
  const threadKey = `${activeMatchId}:${activeConvId || 'current'}`;
  const threads = threadsByKey[threadKey] || [WELCOME_MESSAGE];
  const conversations = conversationsOverride ?? data.conversations ?? [];
  const aiConfigured = data.aiHealth?.config?.configured;

  const setCurrentThreads = (updater) => {
    setThreadsByKey((prev) => {
      const base = prev[threadKey] || [WELCOME_MESSAGE];
      const next = typeof updater === 'function' ? updater(base) : updater;
      return { ...prev, [threadKey]: next };
    });
  };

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
    setCurrentThreads((prev) => [...prev, userMsg]);
    setPrompt('');
    setLastFailedQuestion(null);
    setIsThinking(true);

    try {
      const res = await askMatchAiQuestion(
        {
          matchId: isApiMode ? activeMatchId : null,
          question: clean,
          conversationId: activeConvId,
        },
        { signal: controller.signal }
      );

      const ans = res?.answer || {};
      const nextConvId = res?.conversation?.id || activeConvId;
      if (nextConvId && nextConvId !== activeConvId) {
        setActiveConvId(nextConvId);
        setThreadsByKey((prev) => ({
          ...prev,
          [`${activeMatchId}:${nextConvId}`]: mapStoredMessagesToUi(
            res.conversation?.messages
          ),
        }));
      } else {
        const metaParts = [
          res?.authoritativeScore || null,
          ans.provider || null,
          ans.contextSequenceNumber ? `Seq #${ans.contextSequenceNumber}` : null,
          ans.isFallback ? 'Fallback Mode' : null,
        ].filter(Boolean);

        setCurrentThreads((prev) => [
          ...prev,
          {
            id: `ai-${Date.now()}`,
            role: 'assistant',
            text: ans.content || res?.answer || 'Analysis ready.',
            meta: metaParts.join(' • '),
            sources: ans.sourceReferences || [],
            isFallback: Boolean(ans.isFallback),
          },
        ]);
      }

      if (isApiMode && isAuthenticated && activeMatchId) {
        fetchMatchConversations(activeMatchId)
          .then((list) => setConversationsOverride(list))
          .catch(() => {});
      }
    } catch (err) {
      if (err?.name === 'AbortError') return;
      setLastFailedQuestion(clean);
      setCurrentThreads((prev) => [
        ...prev,
        {
          id: `ai-err-${Date.now()}`,
          role: 'assistant',
          text:
            err?.message ||
            'Unable to reach the AI tactical model right now. Please try again.',
          meta: 'Request Failed',
          isError: true,
        },
      ]);
    } finally {
      setIsThinking(false);
    }
  };

  const handleClearChat = () => {
    activeAbortRef.current?.abort();
    setIsThinking(false);
    setActiveConvId(null);
    setLastFailedQuestion(null);
    setThreadsByKey((prev) => ({
      ...prev,
      [`${activeMatchId}:current`]: [WELCOME_MESSAGE],
    }));
  };

  const handleSelectConversation = async (convId) => {
    try {
      const conv = await fetchConversationById(convId);
      if (conv) {
        setActiveConvId(conv.id);
        setThreadsByKey((prev) => ({
          ...prev,
          [`${activeMatchId}:${conv.id}`]: mapStoredMessagesToUi(conv.messages),
        }));
      }
    } catch {
      // Keep current thread if loading fails
    }
  };

  const handleDeleteConversation = async (convId) => {
    try {
      await deleteMatchConversation(convId);
      setConversationsOverride((prev) =>
        (prev ?? data.conversations ?? []).filter((c) => c.id !== convId)
      );
      if (activeConvId === convId) {
        setActiveConvId(null);
      }
    } catch {
      // Ignore transient delete errors
    }
  };

  const userPromptsHistory = threads.filter((t) => t.role === 'user');
  const canSubmit = Boolean(prompt.trim()) && !isThinking && (!isApiMode || isAuthenticated);

  const handleToggleVoice = () => {
    setVoiceError('');
    if (!SpeechRecognitionCtor) {
      setVoiceError('Voice input requires Chrome or Edge speech recognition support.');
      return;
    }
    if (isListening) {
      recognitionRef.current?.stop?.();
      setIsListening(false);
      return;
    }
    const recognition = new SpeechRecognitionCtor();
    recognition.lang = 'en-IN';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onresult = (evt) => {
      const spoken = evt?.results?.[0]?.[0]?.transcript || '';
      if (spoken.trim()) {
        setPrompt((prev) => (prev ? `${prev.trim()} ${spoken.trim()}` : spoken.trim()));
      }
    };
    recognition.onerror = () => {
      setVoiceError('Microphone capture failed or permission was denied.');
      setIsListening(false);
    };
    recognition.onend = () => {
      setIsListening(false);
    };
    recognitionRef.current = recognition;
    setIsListening(true);
    recognition.start();
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-violet-200 bg-gradient-to-r from-violet-50/80 via-white to-sky-50/70 p-6 shadow-soft">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">Ask Krikbuzz AI</Badge>
            {isApiMode && (
              <Badge variant={aiConfigured ? 'primary' : 'warning'}>
                {aiConfigured
                  ? `Gemini • ${data.aiHealth?.config?.model || 'Active'}`
                  : 'Deterministic Fallback Mode'}
              </Badge>
            )}
          </div>
          <h1 className="mt-2 font-display text-2xl font-extrabold text-[#0F172A] sm:text-3xl">
            Tactical Cricket{' '}
            <span className="editorial-italic text-3xl text-[#7C3AED] sm:text-4xl">
              Intelligence Studio
            </span>
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Explore real-time strategy, matchup splits, and pitch analytics
            grounded strictly in live match data.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {matches.length > 0 && (
            <select
              aria-label="Select match context"
              value={activeMatchId}
              onChange={(e) => {
                setSelectedMatchIdOverride(e.target.value);
                setActiveConvId(null);
                setConversationsOverride(null);
              }}
              className="h-9 rounded-xl border border-violet-200 bg-white px-3 text-xs font-semibold text-[#0F172A] focus:border-[#7C3AED] focus:outline-none"
            >
              {matches.map((m) => {
                const mId = String(m._id || m.id);
                return (
                  <option key={mId} value={mId}>
                    {m.shortTitle || m.title} ({m.status})
                  </option>
                );
              })}
            </select>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={handleClearChat}
            disabled={userPromptsHistory.length === 0 && !isThinking && !activeConvId}
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Clear Chat
          </Button>
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-12">
        <aside className="space-y-4 lg:col-span-4">
          <Card tint="violet" className="space-y-3 p-4">
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#7C3AED]">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              Suggested Questions
            </p>
            <div className="space-y-2">
              {(data.suggestions || []).map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={isThinking || (isApiMode && !isAuthenticated)}
                  onClick={() => submitQuestion(q)}
                  className="w-full rounded-xl border border-violet-200/80 bg-white p-3 text-left text-xs font-medium text-[#0F172A] transition-colors hover:border-[#7C3AED] hover:bg-violet-50/50 disabled:opacity-60"
                >
                  {q}
                </button>
              ))}
            </div>
          </Card>

          <Card className="space-y-3 p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#475569]">
                <History className="h-4 w-4 text-[#0284C7]" aria-hidden="true" />
                {isApiMode && isAuthenticated
                  ? 'Saved Conversations'
                  : 'Session History'}
              </p>
              {isApiMode && isAuthenticated && (
                <button
                  type="button"
                  onClick={handleClearChat}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#7C3AED] hover:underline"
                >
                  <MessageSquarePlus className="h-3.5 w-3.5" aria-hidden="true" />
                  New
                </button>
              )}
            </div>

            {isApiMode && isAuthenticated && conversations.length > 0 ? (
              <ul className="space-y-1.5 text-xs">
                {conversations.map((conv) => (
                  <li
                    key={conv.id}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 ${
                      activeConvId === conv.id
                        ? 'border-[#7C3AED] bg-violet-50 text-[#0F172A]'
                        : 'border-slate-200/80 bg-slate-50 text-[#334155]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectConversation(conv.id)}
                      className="flex-1 truncate text-left font-medium"
                    >
                      {conv.title}
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete conversation ${conv.title}`}
                      onClick={() => handleDeleteConversation(conv.id)}
                      className="text-[#64748B] hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : userPromptsHistory.length === 0 ? (
              <p className="text-xs text-[#64748B]">
                Your asked questions will appear here.
              </p>
            ) : (
              <ul className="space-y-2 text-xs text-[#334155]">
                {userPromptsHistory.map((item) => (
                  <li
                    key={item.id}
                    className="truncate rounded-lg border border-slate-200/70 bg-slate-50 px-3 py-2"
                  >
                    {item.text}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </aside>

        <Card className="flex h-[540px] flex-col overflow-hidden lg:col-span-8">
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
                      : msg.isError
                        ? 'border border-rose-200 bg-rose-50 text-rose-900'
                        : 'border border-slate-200 bg-[#F8FAFC] text-[#0F172A]'
                  }`}
                >
                  <p className="whitespace-pre-wrap">{msg.text}</p>
                  {msg.meta && (
                    <p className="mt-2 text-[11px] font-semibold text-[#7C3AED]">
                      {msg.meta}
                    </p>
                  )}
                  {Array.isArray(msg.sources) && msg.sources.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {msg.sources.map((src) => (
                        <span
                          key={src}
                          className="rounded-md bg-white px-1.5 py-0.5 font-mono text-[10px] text-[#475569] border border-slate-200"
                        >
                          {src}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                {msg.role === 'user' && (
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-[#0284C7]">
                    <User className="h-4 w-4" aria-hidden="true" />
                  </div>
                )}
              </div>
            ))}

            {lastFailedQuestion && (
              <div className="flex justify-start">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => submitQuestion(lastFailedQuestion)}
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Retry Last Question
                </Button>
              </div>
            )}

            {isThinking && (
              <div className="flex items-center gap-2 text-xs font-medium text-[#7C3AED]">
                <Sparkles className="h-4 w-4 animate-spin" aria-hidden="true" />
                Analyzing ball-by-ball telemetry...
              </div>
            )}
          </div>

          {isApiMode && !isAuthenticated ? (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-[#F8FAFC] p-4 text-xs text-[#475569]">
              <span>
                Sign in to ask live match intelligence questions and save your conversation history.
              </span>
              <Link
                to="/login"
                className="rounded-xl bg-[#7C3AED] px-4 py-2 font-bold text-white transition hover:bg-violet-700"
              >
                Sign In to Ask AI
              </Link>
            </div>
          ) : (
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
                placeholder={
                  isListening
                    ? 'Listening for your cricket question...'
                    : 'Ask about matchups, pitch conditions, or the last over...'
                }
                className="h-11 flex-1 rounded-xl border border-slate-200 bg-[#F4F7FB] px-4 text-sm text-[#0F172A] placeholder:text-slate-400 focus:border-[#7C3AED] focus:bg-white focus:outline-none"
              />
              {SpeechRecognitionCtor && (
                <button
                  type="button"
                  onClick={handleToggleVoice}
                  aria-label={isListening ? 'Stop voice input' : 'Voice Ask the Match'}
                  title={isListening ? 'Stop listening' : 'Ask with voice'}
                  className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                    isListening
                      ? 'border-rose-300 bg-rose-50 text-rose-600 animate-pulse'
                      : 'border-slate-200 bg-slate-50 text-[#475569] hover:border-violet-300 hover:text-[#7C3AED]'
                  }`}
                >
                  {isListening ? (
                    <MicOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Mic className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              )}
              <Button
                type="submit"
                variant="secondary"
                size="md"
                disabled={!canSubmit}
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                <span>Ask AI</span>
              </Button>
            </form>
          )}
          {voiceError && (
            <p className="border-t border-rose-100 bg-rose-50 px-4 py-2 text-xs text-rose-600" role="status">
              {voiceError}
            </p>
          )}
        </Card>
      </div>
    </div>
  );
}

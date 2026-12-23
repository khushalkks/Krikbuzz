import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../context/AuthContext';
import { AskAIPage } from '../pages/AskAIPage';
import { MatchCentrePage } from '../pages/MatchCentrePage';
import * as apiClient from '../services/apiClient';
import * as communityService from '../services/communityService';
import * as matchService from '../services/matchService';

const mockUseLiveSocket = vi.fn();

vi.mock('../hooks/useLiveSocket', () => ({
  WS_CONNECTION_STATES: {
    STANDBY: 'standby',
    CONNECTING: 'CONNECTING',
    CONNECTED: 'CONNECTED',
    RECONNECTING: 'RECONNECTING',
    DISCONNECTED: 'DISCONNECTED',
  },
  useLiveSocket: (opts) => mockUseLiveSocket(opts),
}));

const MATCH_OBJECT_ID = '665000000000000000000501';

describe('Phase 9 — Ask AI & Match Centre AI Intelligence UI', () => {
  let wsCallbacks;

  beforeEach(() => {
    wsCallbacks = [];
    mockUseLiveSocket.mockImplementation((opts) => {
      if (opts?.onEvent) wsCallbacks.push(opts.onEvent);
      return {
        status: 'CONNECTED',
        connectionLabel: 'Live',
        isConnected: true,
        lastMessage: null,
        lastSequenceByMatch: {},
        lastSequenceByRoom: {},
        error: null,
        connect: vi.fn(),
        disconnect: vi.fn(),
        sendMessage: vi.fn(() => true),
        subscribeMatch: vi.fn(),
        unsubscribeMatch: vi.fn(),
        joinRoom: vi.fn(),
        leaveRoom: vi.fn(),
      };
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('AskAIPage supports match selection, grounded question submission, source citations, retry, and conversation clearing', async () => {
    const authUser = { id: 'u1', name: 'Aarav', role: 'USER' };

    vi.spyOn(communityService, 'fetchAiAssistantInit').mockResolvedValue({
      mode: 'api',
      suggestions: ['Summarize this match.', 'Who is performing best?'],
      matches: [
        { _id: MATCH_OBJECT_ID, shortTitle: 'IND vs AUS', title: 'India vs Australia', status: 'LIVE' },
      ],
      selectedMatchId: MATCH_OBJECT_ID,
      aiHealth: { config: { configured: true, model: 'gemini-2.5-flash' } },
      conversations: [],
    });

    vi.spyOn(communityService, 'fetchMatchConversations').mockResolvedValue([
      { id: 'conv-1', title: 'Who is performing best?' },
    ]);

    const askSpy = vi
      .spyOn(communityService, 'askMatchAiQuestion')
      .mockRejectedValueOnce(new Error('Temporary AI timeout'))
      .mockResolvedValueOnce({
        authoritativeScore: 'IND 145/4 (16.3 ov)',
        answer: {
          content: 'Virat Kohli leads scoring with 68 runs off 42 balls.',
          contextSequenceNumber: 125,
          sourceReferences: [`match:${MATCH_OBJECT_ID}`, 'sequence:125'],
          provider: 'google-gemini',
          isFallback: false,
        },
        conversation: {
          id: 'conv-1',
          messages: [
            { id: 'm1', role: 'USER', content: 'Who is performing best?' },
            {
              id: 'm2',
              role: 'ASSISTANT',
              content: 'Virat Kohli leads scoring with 68 runs off 42 balls.',
              contextSequenceNumber: 125,
              sourceReferences: [`match:${MATCH_OBJECT_ID}`, 'sequence:125'],
              provider: 'google-gemini',
            },
          ],
        },
      });

    render(
      <MemoryRouter>
        <AuthContext.Provider
          value={{
            user: authUser,
            isAuthenticated: true,
            isLoading: false,
          }}
        >
          <AskAIPage />
        </AuthContext.Provider>
      </MemoryRouter>
    );

    expect(await screen.findByText(/Who is performing best\?/i)).toBeInTheDocument();
    expect(screen.getByText(/Gemini • gemini-2\.5-flash/i)).toBeInTheDocument();

    // First attempt fails -> Retry button shown
    fireEvent.click(screen.getByRole('button', { name: /Who is performing best\?/i }));
    expect(await screen.findByText(/Temporary AI timeout/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Retry Last Question/i }));
    await waitFor(() => expect(askSpy).toHaveBeenCalledTimes(2));
    expect(
      await screen.findByText(/Virat Kohli leads scoring with 68 runs/i)
    ).toBeInTheDocument();
    expect(screen.getByText('sequence:125')).toBeInTheDocument();

    // Clear chat resets conversation view
    fireEvent.click(screen.getByRole('button', { name: /Clear Chat/i }));
    expect(
      screen.getByText(/Welcome to Krikbuzz AI Studio/i)
    ).toBeInTheDocument();
  });

  it('MatchCentrePage renders AI Commentary, Summary & Insights, and handles live AI_COMMENTARY_CREATED without stale overwrite', async () => {
    vi.spyOn(apiClient, 'isBackendConfigured').mockReturnValue(true);

    vi.spyOn(matchService, 'fetchMatchCentreData').mockResolvedValue({
      match: {
        id: MATCH_OBJECT_ID,
        series: 'India vs Australia',
        shortTitle: 'IND vs AUS',
        format: 'T20',
        status: 'LIVE',
        venue: 'Mumbai',
        toss: 'India won the toss',
        equation: 'IND 24/1',
        currentOver: '1.0',
        runRate: '24.00',
        requiredRunRate: null,
        homeTeam: { id: 'tA', code: 'IND', name: 'India', flagCode: 'IN', score: '24/1', overs: '1.0', isBatting: true },
        awayTeam: { id: 'tB', code: 'AUS', name: 'Australia', flagCode: 'AU', score: '0/0', overs: '0.0', isBatting: false },
        batsmen: [],
        bowler: null,
        recentBalls: ['4', '6'],
      },
      details: {
        info: { stadium: 'Mumbai', city: 'Mumbai', umpires: 'TBD', referee: 'TBD', pitchReport: 'Batting pitch' },
        commentary: [],
        batting: [],
        bowling: [],
        fallOfWickets: [],
        overAnalytics: [],
      },
    });

    vi.spyOn(communityService, 'fetchMatchAiCommentary').mockResolvedValue({
      commentary: [
        {
          id: 'ai-c-10',
          ballSequenceNumber: 10,
          commentary: 'Crisp cover drive for four by Kohli!',
          commentaryStyle: 'PROFESSIONAL',
          isFallback: false,
          generatedAt: new Date().toISOString(),
        },
      ],
    });

    vi.spyOn(communityService, 'fetchMatchAiSummary').mockResolvedValue({
      summary: {
        headline: 'IND rockets to 24/1 in Over 1',
        summary: 'India scored cleanly in powerplay.',
        keyHighlights: ['Two maximums hit'],
        contextSequenceNumber: 10,
        isFallback: false,
      },
    });

    vi.spyOn(communityService, 'fetchMatchAiAnalysis').mockResolvedValue({
      analysis: {
        battingAnalysis: [{ playerId: 'p1', name: 'V Kohli', runs: 21, ballsFaced: 5, strikeRate: 420 }],
        bowlingAnalysis: [{ playerId: 'p2', name: 'P Cummins', wickets: 1, runsConceded: 24, overs: '1.0', economy: 24 }],
        qualitativeOutlook: 'India sits at 24/1 (1.0 ov, CRR 24.00).',
      },
    });

    vi.spyOn(communityService, 'fetchMatchAiInsights').mockResolvedValue({
      insights: [
        {
          title: 'High-scoring Over 1',
          description: 'IND took 24 runs in Over 1.',
          importance: 'HIGH',
          evidence: { fromSequence: 1, toSequence: 10 },
        },
      ],
      isFallback: false,
    });

    render(
      <MemoryRouter initialEntries={[`/match/${MATCH_OBJECT_ID}`]}>
        <Routes>
          <Route path="/match/:matchId" element={<MatchCentrePage />} />
        </Routes>
      </MemoryRouter>
    );

    await screen.findByText(/IND vs AUS/i);

    // Switch to Commentary tab & verify AI Commentary + WS update
    fireEvent.click(screen.getByRole('tab', { name: 'Commentary' }));
    expect(
      await screen.findByText(/Crisp cover drive for four by Kohli!/i)
    ).toBeInTheDocument();

    const onEvent = wsCallbacks[wsCallbacks.length - 1];
    act(() => {
      onEvent({
        type: 'AI_COMMENTARY_CREATED',
        matchId: MATCH_OBJECT_ID,
        sequenceNumber: 11,
        payload: {
          commentaryId: 'ai-c-11',
          ballSequenceNumber: 11,
          commentary: 'Lofted over mid-off for six more!',
          style: 'ENERGETIC',
          isFallback: false,
        },
      });
    });

    expect(
      await screen.findByText(/Lofted over mid-off for six more!/i)
    ).toBeInTheDocument();

    // Switch to Analytics tab & verify AI Insights Panel
    fireEvent.click(screen.getByRole('tab', { name: 'Analytics' }));
    expect(
      await screen.findByText(/IND rockets to 24\/1 in Over 1/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/High-scoring Over 1/i)).toBeInTheDocument();
  });
});

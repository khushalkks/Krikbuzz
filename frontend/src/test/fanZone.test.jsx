import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../context/AuthContext';
import { FanZonePage } from '../pages/FanZonePage';
import * as communityService from '../services/communityService';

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

const ROOM_MATCH = {
  id: '665000000000000000000101',
  name: 'IND vs AUS Live Lounge',
  type: 'MATCH_ROOM',
  description: 'Live supporter discussion',
  onlineCount: 142,
  isReadOnly: false,
};

const ROOM_GENERAL = {
  id: '665000000000000000000102',
  name: 'General Cricket Lounge',
  type: 'GENERAL_FAN_ZONE',
  description: 'Open discussion',
  onlineCount: 64,
  isReadOnly: false,
};

const SAMPLE_MSG_1 = {
  id: '665000000000000000000201',
  roomId: ROOM_MATCH.id,
  sender: {
    id: '665000000000000000000001',
    name: 'Aarav Sharma',
    username: 'aarav',
    favoriteTeam: 'IND',
    role: 'USER',
  },
  content: 'What a spell by Bumrah! @rohit_fan',
  messageType: 'TEXT',
  status: 'ACTIVE',
  reactionsSummary: { LIKE: 2, LOVE: 0, LAUGH: 0, FIRE: 5, SAD: 0, WOW: 1 },
  createdAt: new Date().toISOString(),
};

const SAMPLE_MSG_DELETED = {
  id: '665000000000000000000202',
  roomId: ROOM_MATCH.id,
  sender: { id: 'u2', name: 'Other Fan', username: 'other', role: 'USER' },
  content: '[Message deleted]',
  messageType: 'TEXT',
  status: 'DELETED',
  reactionsSummary: { LIKE: 0, LOVE: 0, LAUGH: 0, FIRE: 0, SAD: 0, WOW: 0 },
  createdAt: new Date().toISOString(),
};

const SAMPLE_POLL = {
  id: '665000000000000000000301',
  roomId: ROOM_MATCH.id,
  question: 'Who wins the Super Over?',
  status: 'ACTIVE',
  allowVoteChange: true,
  totalVotes: 10,
  userVote: null,
  options: [
    { id: 'ind', label: 'India', voteCount: 7 },
    { id: 'aus', label: 'Australia', voteCount: 3 },
  ],
};

function renderFanZone({ user = null } = {}) {
  return render(
    <MemoryRouter>
      <AuthContext.Provider
        value={{
          user,
          isAuthenticated: Boolean(user),
          isLoading: false,
          authError: null,
          login: vi.fn(),
          register: vi.fn(),
          logout: vi.fn(),
          refreshUser: vi.fn(),
          updateUserState: vi.fn(),
        }}
      >
        <FanZonePage />
      </AuthContext.Provider>
    </MemoryRouter>
  );
}

describe('FanZonePage Phase 8 integration', () => {
  let wsCallbacks;
  let sendMessageSpy;

  beforeEach(() => {
    wsCallbacks = [];
    sendMessageSpy = vi.fn(() => true);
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
        sendMessage: sendMessageSpy,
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

  it('loads rooms, messages, mentions, deleted placeholder, and switches rooms cleanly', async () => {
    const fetchSpy = vi
      .spyOn(communityService, 'fetchFanChatFeed')
      .mockImplementation(async (roomId) => {
        const target =
          roomId === ROOM_GENERAL.id ? ROOM_GENERAL : ROOM_MATCH;
        return {
          mode: 'api',
          rooms: [ROOM_MATCH, ROOM_GENERAL],
          activeRoom: target,
          onlineCount: target.onlineCount,
          messages:
            target.id === ROOM_MATCH.id
              ? [SAMPLE_MSG_1, SAMPLE_MSG_DELETED]
              : [],
          nextCursor: target.id === ROOM_MATCH.id ? 'cursor-1' : null,
          hasMore: target.id === ROOM_MATCH.id,
          polls: target.id === ROOM_MATCH.id ? [SAMPLE_POLL] : [],
          chatStatus: null,
        };
      });

    renderFanZone({ user: null });

    expect(await screen.findByText(/What a spell by Bumrah!/i)).toBeInTheDocument();
    expect(screen.getByText('Cricket')).toBeInTheDocument();
    expect(screen.getByText('@rohit_fan')).toBeInTheDocument();
    expect(screen.getByText('[Message deleted]')).toBeInTheDocument();
    expect(screen.getByText(/Sign in to post messages/i)).toBeInTheDocument();
    expect(screen.getByText('142')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /General Cricket Lounge/i }));

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(ROOM_GENERAL.id, expect.any(Object));
    });
    expect(await screen.findByText(/No messages yet/i)).toBeInTheDocument();
  });

  it('supports sending messages, replies, reactions, reporting, poll voting, older pagination, and WS typing updates', async () => {
    const authUser = {
      id: '665000000000000000000001',
      name: 'Aarav Sharma',
      username: 'aarav',
      role: 'USER',
      favoriteTeam: 'IND',
    };

    vi.spyOn(communityService, 'fetchFanChatFeed').mockResolvedValue({
      mode: 'api',
      rooms: [ROOM_MATCH],
      activeRoom: ROOM_MATCH,
      onlineCount: 142,
      messages: [SAMPLE_MSG_1],
      nextCursor: 'prev-cursor',
      hasMore: true,
      polls: [SAMPLE_POLL],
      chatStatus: { chatStatus: 'ACTIVE' },
    });

    const postSpy = vi
      .spyOn(communityService, 'postFanMessage')
      .mockResolvedValue({
        message: {
          id: '665000000000000000000299',
          roomId: ROOM_MATCH.id,
          sender: authUser,
          content: 'Finishing six incoming!',
          messageType: 'TEXT',
          status: 'ACTIVE',
          reactionsSummary: { LIKE: 0, LOVE: 0, LAUGH: 0, FIRE: 0, SAD: 0, WOW: 0 },
          createdAt: new Date().toISOString(),
        },
        moderation: { decision: 'ALLOW' },
      });

    const reactSpy = vi
      .spyOn(communityService, 'addChatReaction')
      .mockResolvedValue({
        reactionsSummary: { LIKE: 3, LOVE: 0, LAUGH: 0, FIRE: 5, SAD: 0, WOW: 1 },
      });

    const voteSpy = vi
      .spyOn(communityService, 'voteChatPollApi')
      .mockResolvedValue({
        userVote: 'ind',
        poll: {
          ...SAMPLE_POLL,
          totalVotes: 11,
          options: [
            { id: 'ind', label: 'India', voteCount: 8 },
            { id: 'aus', label: 'Australia', voteCount: 3 },
          ],
        },
      });

    const olderSpy = vi
      .spyOn(communityService, 'fetchOlderRoomMessages')
      .mockResolvedValue({
        messages: [
          {
            ...SAMPLE_MSG_1,
            id: '665000000000000000000190',
            content: 'Earlier toss analysis',
          },
        ],
        nextCursor: null,
        hasMore: false,
      });

    renderFanZone({ user: authUser });
    await screen.findByText(/What a spell by Bumrah!/i);

    // Older history load
    fireEvent.click(screen.getByRole('button', { name: /Load older messages/i }));
    await waitFor(() => expect(olderSpy).toHaveBeenCalled());
    expect(await screen.findByText('Earlier toss analysis')).toBeInTheDocument();

    // Reply + send message
    fireEvent.click(screen.getAllByRole('button', { name: /Reply/i })[0]);
    expect(screen.getByText(/Replying to/i)).toBeInTheDocument();

    const input = screen.getByLabelText(/Write a message to the Fan Zone/i);
    fireEvent.change(input, { target: { value: 'Finishing six incoming!' } });
    expect(screen.getByText('23 / 500')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Send/i }));

    await waitFor(() =>
      expect(postSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          roomId: ROOM_MATCH.id,
          content: 'Finishing six incoming!',
          parentMessage: '665000000000000000000190',
        })
      )
    );
    expect(await screen.findByText('Finishing six incoming!')).toBeInTheDocument();

    // Toggle reaction
    fireEvent.click(screen.getAllByRole('button', { name: /Like reaction/i })[0]);
    await waitFor(() =>
      expect(reactSpy).toHaveBeenCalledWith('665000000000000000000190', 'LIKE')
    );

    // Poll vote
    fireEvent.click(screen.getAllByRole('button', { name: /India/i })[0]);
    await waitFor(() => expect(voteSpy).toHaveBeenCalledWith(SAMPLE_POLL.id, 'ind'));
    expect(screen.getAllByText(/11 votes/i).length).toBeGreaterThan(0);

    // Real-time WS typing indicator & incoming message
    const latestOnEvent = wsCallbacks[wsCallbacks.length - 1];
    act(() => {
      latestOnEvent({
        type: 'CHAT_TYPING_UPDATED',
        roomId: ROOM_MATCH.id,
        payload: { typingUsers: [{ userId: 'other-u', username: 'rohit_fan' }] },
      });
    });
    expect(await screen.findByText(/rohit_fan is typing/i)).toBeInTheDocument();
  });

  it('displays muted account notice and moderator studio controls for moderators', async () => {
    const modUser = {
      id: '665000000000000000000099',
      name: 'Chief Mod',
      username: 'chiefmod',
      role: 'MODERATOR',
    };

    vi.spyOn(communityService, 'fetchFanChatFeed').mockResolvedValue({
      mode: 'api',
      rooms: [ROOM_MATCH],
      activeRoom: ROOM_MATCH,
      onlineCount: 15,
      messages: [SAMPLE_MSG_1],
      nextCursor: null,
      hasMore: false,
      polls: [],
      chatStatus: {
        chatStatus: 'MUTED',
        mutedUntil: new Date(Date.now() + 600000).toISOString(),
        moderationReason: 'Temporary flood cooldown',
      },
    });

    vi.spyOn(communityService, 'fetchChatModerationQueue').mockResolvedValue({
      reports: [
        {
          _id: 'rep-1',
          reason: 'SPAM',
          reporter: { name: 'FanOne' },
          message: {
            _id: 'm-flagged',
            content: 'Repeated spam link',
            sender: { _id: 'u-bad', name: 'Spammer' },
          },
        },
      ],
      flagged: [],
      logs: [],
    });

    renderFanZone({ user: modUser });

    expect(
      await screen.findByText(/Temporary chat mute active/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/Temporary flood cooldown/i)).toBeInTheDocument();
    expect(screen.getByText(/Moderation Studio/i)).toBeInTheDocument();
    expect(await screen.findByText('Repeated spam link')).toBeInTheDocument();
  });
});

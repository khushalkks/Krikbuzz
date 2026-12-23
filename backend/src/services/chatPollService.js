import crypto from 'node:crypto';
import { WS_SERVER_EVENT_TYPES } from '../constants/appConstants.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { ChatPoll } from '../models/ChatPoll.js';
import { ChatRoom } from '../models/ChatRoom.js';
import { PollVote } from '../models/PollVote.js';
import { ApiError } from '../utils/ApiError.js';
import { assertValidObjectId } from '../utils/objectId.js';
import { runInTransaction } from '../utils/transaction.js';
import { notifyOutboxCommitted } from '../websocket/outboxPublisher.js';
import { assertUserCanChat, emitRoomOutboxEvent } from './chatService.js';

function sanitizePollPublic(pollDoc) {
  const obj =
    typeof pollDoc.toObject === 'function' ? pollDoc.toObject() : { ...pollDoc };
  return {
    id: String(obj._id),
    roomId: String(obj.room),
    matchId: obj.match ? String(obj.match) : null,
    tournamentId: obj.tournament ? String(obj.tournament) : null,
    question: obj.question,
    options: (obj.options || []).map((o) => ({
      id: o.id,
      label: o.label,
      voteCount: o.voteCount || 0,
    })),
    allowVoteChange: Boolean(obj.allowVoteChange),
    startsAt: obj.startsAt,
    endsAt: obj.endsAt,
    status: obj.status,
    totalVotes: obj.totalVotes || 0,
    createdAt: obj.createdAt,
  };
}

export async function createChatPoll({
  roomId,
  matchId = null,
  tournamentId = null,
  question,
  options,
  durationMinutes = 60,
  allowVoteChange = true,
  actorId,
}) {
  assertValidObjectId(roomId, 'roomId');
  const room = await ChatRoom.findById(roomId);
  if (!room) {
    throw new ApiError('Chat room not found', HTTP_STATUS.NOT_FOUND);
  }

  const normalizedOptions = options.map((opt, idx) => ({
    id: opt.id || `opt_${idx + 1}_${crypto.randomBytes(2).toString('hex')}`,
    label: String(opt.label).trim(),
    voteCount: 0,
  }));

  const startsAt = new Date();
  const endsAt = new Date(startsAt.getTime() + Number(durationMinutes) * 60 * 1000);

  const poll = await ChatPoll.create({
    room: roomId,
    match: matchId || room.match || null,
    tournament: tournamentId || room.tournament || null,
    question: String(question).trim(),
    options: normalizedOptions,
    allowVoteChange,
    createdBy: actorId,
    startsAt,
    endsAt,
    status: 'ACTIVE',
    totalVotes: 0,
  });

  const publicPoll = sanitizePollPublic(poll);
  await emitRoomOutboxEvent({
    roomId,
    matchId: room.match,
    eventType: WS_SERVER_EVENT_TYPES.CHAT_POLL_CREATED,
    payload: { poll: publicPoll },
  });
  notifyOutboxCommitted();

  return publicPoll;
}

export async function listRoomPolls(roomId, currentUserId = null) {
  assertValidObjectId(roomId, 'roomId');
  const room = await ChatRoom.findById(roomId);
  if (!room) {
    throw new ApiError('Chat room not found', HTTP_STATUS.NOT_FOUND);
  }

  const now = new Date();
  const expired = await ChatPoll.find({
    room: roomId,
    status: 'ACTIVE',
    endsAt: { $lte: now },
  });

  for (const poll of expired) {
    poll.status = 'CLOSED';
    await poll.save();
    await emitRoomOutboxEvent({
      roomId,
      matchId: poll.match,
      eventType: WS_SERVER_EVENT_TYPES.CHAT_POLL_CLOSED,
      payload: { poll: sanitizePollPublic(poll) },
    });
    notifyOutboxCommitted();
  }

  const polls = await ChatPoll.find({ room: roomId })
    .sort({ createdAt: -1 })
    .limit(10);

  let myVotesMap = new Map();
  if (currentUserId && polls.length > 0) {
    const myVotes = await PollVote.find({
      user: currentUserId,
      poll: { $in: polls.map((p) => p._id) },
    });
    myVotesMap = new Map(
      myVotes.map((v) => [String(v.poll), v.selectedOption])
    );
  }

  return polls.map((p) => ({
    ...sanitizePollPublic(p),
    myVote: myVotesMap.get(String(p._id)) || null,
  }));
}

async function recomputePollTotals(poll, session = null) {
  const votesQuery = PollVote.find({ poll: poll._id });
  if (session && typeof votesQuery.session === 'function') {
    votesQuery.session(session);
  }
  const allVotes = await votesQuery;

  const counts = new Map();
  for (const v of allVotes) {
    counts.set(v.selectedOption, (counts.get(v.selectedOption) || 0) + 1);
  }

  poll.options = poll.options.map((opt) => ({
    id: opt.id,
    label: opt.label,
    voteCount: counts.get(opt.id) || 0,
  }));
  poll.totalVotes = allVotes.length;
  await poll.save(session ? { session } : undefined);
}

export async function voteInChatPoll({ pollId, userId, selectedOption }) {
  assertValidObjectId(pollId, 'pollId');
  await assertUserCanChat(userId);

  // Enforce server deadline BEFORE entering rollbackable transaction
  const prePoll = await ChatPoll.findById(pollId);
  if (!prePoll) {
    throw new ApiError('Poll not found', HTTP_STATUS.NOT_FOUND);
  }
  const now = new Date();
  if (prePoll.status === 'ACTIVE' && now >= new Date(prePoll.endsAt)) {
    prePoll.status = 'CLOSED';
    await prePoll.save();
    await emitRoomOutboxEvent({
      roomId: prePoll.room,
      matchId: prePoll.match,
      eventType: WS_SERVER_EVENT_TYPES.CHAT_POLL_CLOSED,
      payload: { poll: sanitizePollPublic(prePoll) },
    });
    notifyOutboxCommitted();
    throw new ApiError('This poll has closed', HTTP_STATUS.CONFLICT);
  }

  if (prePoll.status !== 'ACTIVE') {
    throw new ApiError(
      `Voting is not allowed while poll status is ${prePoll.status}`,
      HTTP_STATUS.CONFLICT
    );
  }

  const validOption = (prePoll.options || []).some(
    (opt) => opt.id === selectedOption
  );
  if (!validOption) {
    throw new ApiError('Invalid poll option selected', HTTP_STATUS.BAD_REQUEST);
  }

  const result = await runInTransaction(async (session) => {
    const pollQuery = ChatPoll.findById(pollId);
    if (session && typeof pollQuery.session === 'function') {
      pollQuery.session(session);
    }
    const poll = await pollQuery;
    if (!poll || poll.status !== 'ACTIVE') {
      throw new ApiError('Poll is closed or unavailable', HTTP_STATUS.CONFLICT);
    }

    const existingQuery = PollVote.findOne({ poll: pollId, user: userId });
    if (session && typeof existingQuery.session === 'function') {
      existingQuery.session(session);
    }
    const existingVote = await existingQuery;

    if (existingVote) {
      if (existingVote.selectedOption === selectedOption) {
        throw new ApiError(
          'You have already voted for this option',
          HTTP_STATUS.CONFLICT
        );
      }
      if (!poll.allowVoteChange) {
        throw new ApiError(
          'Vote editing is disabled for this poll',
          HTTP_STATUS.CONFLICT
        );
      }
      existingVote.selectedOption = selectedOption;
      await existingVote.save(session ? { session } : undefined);
    } else {
      try {
        await PollVote.create(
          [{ poll: pollId, user: userId, selectedOption }],
          session ? { session } : undefined
        );
      } catch (err) {
        if (err?.code === 11000) {
          throw new ApiError('Duplicate poll vote blocked', HTTP_STATUS.CONFLICT);
        }
        throw err;
      }
    }

    await recomputePollTotals(poll, session);
    const publicPoll = sanitizePollPublic(poll);

    await emitRoomOutboxEvent({
      roomId: poll.room,
      matchId: poll.match,
      eventType: WS_SERVER_EVENT_TYPES.CHAT_POLL_VOTE_UPDATED,
      payload: {
        poll: publicPoll,
      },
      session,
    });

    return {
      poll: publicPoll,
      myVote: selectedOption,
    };
  });

  notifyOutboxCommitted();
  return result;
}

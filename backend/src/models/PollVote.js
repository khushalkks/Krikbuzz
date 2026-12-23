import mongoose from 'mongoose';

const pollVoteSchema = new mongoose.Schema(
  {
    poll: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ChatPoll',
      required: [true, 'Poll reference is required'],
      index: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User reference is required'],
      index: true,
    },
    selectedOption: {
      type: String,
      required: [true, 'selectedOption is required'],
      trim: true,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

pollVoteSchema.index({ poll: 1, user: 1 }, { unique: true });

export const PollVote =
  mongoose.models.PollVote || mongoose.model('PollVote', pollVoteSchema);

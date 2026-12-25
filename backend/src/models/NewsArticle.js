import mongoose from 'mongoose';

const newsArticleSchema = new mongoose.Schema(
  {
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    summary: {
      type: String,
      required: true,
      trim: true,
      maxlength: 600,
    },
    category: {
      type: String,
      enum: ['Match Report', 'Tactics', 'Squads', 'Analytics'],
      default: 'Match Report',
      index: true,
    },
    readTime: {
      type: String,
      default: '3 min read',
    },
    publishedLabel: {
      type: String,
      default: 'Recent',
    },
    publishedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    isDemo: {
      type: Boolean,
      default: false,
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

newsArticleSchema.index({ category: 1, publishedAt: -1 });

export const NewsArticle =
  mongoose.models.NewsArticle ||
  mongoose.model('NewsArticle', newsArticleSchema);

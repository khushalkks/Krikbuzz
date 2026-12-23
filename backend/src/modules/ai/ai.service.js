import { getGeminiConfigSummary } from '../../config/gemini.js';
import {
  getMatchAnalysis,
  getMatchInsights,
  getMatchSummary,
  getPlayerMatchAnalysis,
  getTeamMatchAnalysis,
  generateMatchSummary,
} from './ai.analysis.service.js';
import { aiCacheService } from './ai.cache.service.js';
import {
  generateBallCommentary,
  getLatestMatchCommentary,
  listMatchCommentary,
} from './ai.commentary.service.js';
import { buildMatchContext } from './ai.context.builder.js';
import {
  askMatchQuestion,
  createConversation,
  deleteConversation,
  getConversationById,
  listUserConversations,
} from './ai.conversation.service.js';
import { geminiProvider } from './ai.gemini.provider.js';

export function getAiModuleHealth() {
  return {
    status: 'ok',
    config: getGeminiConfigSummary(),
    provider: geminiProvider.getStats(),
    cache: {
      entries: aiCacheService.size(),
    },
    timestamp: new Date().toISOString(),
  };
}

export const aiService = {
  getAiModuleHealth,
  buildMatchContext,
  generateBallCommentary,
  listMatchCommentary,
  getLatestMatchCommentary,
  generateMatchSummary,
  getMatchSummary,
  getMatchAnalysis,
  getMatchInsights,
  getPlayerMatchAnalysis,
  getTeamMatchAnalysis,
  askMatchQuestion,
  listUserConversations,
  createConversation,
  getConversationById,
  deleteConversation,
};

import { HTTP_STATUS } from '../constants/httpStatus.js';
import { listNewsArticles } from '../services/newsService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getNewsHandler = asyncHandler(async (req, res) => {
  const category = req.query.category ? String(req.query.category) : 'ALL';
  const limit = req.query.limit ? Number(req.query.limit) : 4;
  const articles = await listNewsArticles({ category, limit });
  res.status(HTTP_STATUS.OK).json({
    success: true,
    articles,
  });
});

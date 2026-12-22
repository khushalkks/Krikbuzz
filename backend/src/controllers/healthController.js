import { HTTP_STATUS } from '../constants/httpStatus.js';
import { getHealthStatus } from '../services/healthService.js';

export function healthCheck(_req, res) {
  const health = getHealthStatus();
  res.status(HTTP_STATUS.OK).json(health);
}

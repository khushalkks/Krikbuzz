import { Wifi, WifiOff } from 'lucide-react';
import { WS_CONNECTION_STATES } from '../../hooks/useLiveSocket';
import { Badge } from './Badge';

export function LiveStatusBadge({ status }) {
  if (status === WS_CONNECTION_STATES.CONNECTED) {
    return (
      <Badge variant="primary" pulse>
        <Wifi className="h-3 w-3" aria-hidden="true" />
        Live
      </Badge>
    );
  }

  if (
    status === WS_CONNECTION_STATES.CONNECTING ||
    status === WS_CONNECTION_STATES.RECONNECTING
  ) {
    return (
      <Badge variant="warning" pulse>
        <Wifi className="h-3 w-3" aria-hidden="true" />
        Reconnecting
      </Badge>
    );
  }

  return (
    <Badge variant="neutral">
      <WifiOff className="h-3 w-3" aria-hidden="true" />
      Offline
    </Badge>
  );
}

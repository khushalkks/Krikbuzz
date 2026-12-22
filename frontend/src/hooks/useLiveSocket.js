import { useCallback, useEffect, useRef, useState } from 'react';

const DEFAULT_WS_URL = import.meta.env.VITE_WS_URL || '';

/**
 * Dedicated WebSocket hook for real-time match telemetry, fan chat, and prediction locks.
 * Remains in 'standby' when VITE_WS_URL is not configured.
 */
export function useLiveSocket({ channel = 'matches', autoConnect = true } = {}) {
  const socketRef = useRef(null);
  const [status, setStatus] = useState(() =>
    autoConnect && DEFAULT_WS_URL ? 'connecting' : 'standby'
  );
  const [lastMessage, setLastMessage] = useState(null);
  const [error, setError] = useState(null);

  const openSocket = useCallback(() => {
    if (!DEFAULT_WS_URL) {
      return;
    }

    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      return;
    }

    try {
      const ws = new WebSocket(`${DEFAULT_WS_URL}?channel=${encodeURIComponent(channel)}`);
      socketRef.current = ws;

      ws.onopen = () => {
        setStatus('connected');
        setError(null);
        ws.send(JSON.stringify({ type: 'SUBSCRIBE', channel }));
      };

      ws.onmessage = (event) => {
        try {
          const parsed = JSON.parse(event.data);
          setLastMessage(parsed);
        } catch {
          setLastMessage({ raw: event.data });
        }
      };

      ws.onerror = () => {
        setError('Live stream connection error');
        setStatus('error');
      };

      ws.onclose = () => {
        setStatus('disconnected');
        socketRef.current = null;
      };
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to establish WebSocket');
      setStatus('error');
    }
  }, [channel]);

  const connect = useCallback(() => {
    if (!DEFAULT_WS_URL) {
      setStatus('standby');
      return;
    }
    setStatus('connecting');
    setError(null);
    openSocket();
  }, [openSocket]);

  const disconnect = useCallback(() => {
    if (socketRef.current) {
      socketRef.current.close();
      socketRef.current = null;
    }
    setStatus(DEFAULT_WS_URL ? 'disconnected' : 'standby');
  }, []);

  const sendMessage = useCallback((payload) => {
    if (!socketRef.current || socketRef.current.readyState !== WebSocket.OPEN) {
      return false;
    }
    socketRef.current.send(JSON.stringify(payload));
    return true;
  }, []);

  useEffect(() => {
    if (!autoConnect || !DEFAULT_WS_URL) {
      return undefined;
    }

    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) {
        openSocket();
      }
    });

    return () => {
      cancelled = true;
      if (socketRef.current) {
        socketRef.current.close();
        socketRef.current = null;
      }
    };
  }, [autoConnect, openSocket]);

  return {
    status,
    isConnected: status === 'connected',
    lastMessage,
    error,
    connect,
    disconnect,
    sendMessage,
  };
}

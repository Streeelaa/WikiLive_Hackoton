import { useEffect, useRef, useState, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';

interface UseCellWatchReturn {
  value: unknown;
  loading: boolean;
  error: string | null;
  refresh: () => void;
}

export default function useCellWatch(
  sheetId: string,
  rowId: string,
  columnId: string
): UseCellWatchReturn {
  const [value, setValue] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const socketRef = useRef<Socket | null>(null);
  const channelKey = `cell:${sheetId}:${rowId}:${columnId}`;

  const fetchInitialValue = useCallback(async () => {
    if (!sheetId || !rowId || !columnId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/v1/sheets/${sheetId}/rows/${rowId}/cells/${columnId}`
      );
      if (!res.ok) throw new Error('Failed to fetch cell value');
      const data = await res.json();
      setValue(data.value ?? data.displayValue ?? data);
      setLoading(false);
    } catch (err) {
      // Fallback: show placeholder for demo
      setValue('--');
      setError(err instanceof Error ? err.message : 'Failed to fetch cell');
      setLoading(false);
    }
  }, [sheetId, rowId, columnId]);

  // Initial fetch
  useEffect(() => {
    fetchInitialValue();
  }, [fetchInitialValue]);

  // WebSocket subscription for real-time updates
  useEffect(() => {
    if (!sheetId || !rowId || !columnId) return;

    const socket = io('/ws', {
      transports: ['websocket'],
      autoConnect: true,
    });

    socketRef.current = socket;

    socket.on('connect', () => {
      socket.emit('subscribe:cell', { sheetId, rowId, columnId });
    });

    socket.on(channelKey, (data: { value: unknown }) => {
      setValue(data.value);
      setLoading(false);
      setError(null);
    });

    socket.on('cell:update', (data: { sheetId: string; rowId: string; columnId: string; value: unknown }) => {
      if (
        data.sheetId === sheetId &&
        data.rowId === rowId &&
        data.columnId === columnId
      ) {
        setValue(data.value);
        setLoading(false);
        setError(null);
      }
    });

    socket.on('connect_error', () => {
      // Silent fail - we already have the HTTP fetched value
    });

    return () => {
      socket.emit('unsubscribe:cell', { sheetId, rowId, columnId });
      socket.disconnect();
      socketRef.current = null;
    };
  }, [sheetId, rowId, columnId, channelKey]);

  const refresh = useCallback(() => {
    fetchInitialValue();
  }, [fetchInitialValue]);

  return { value, loading, error, refresh };
}

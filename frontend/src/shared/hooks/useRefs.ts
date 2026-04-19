import { useState, useCallback } from 'react';
import type { RefItem } from '../types/models';

interface UseRefsReturn {
  refs: RefItem[];
  loading: boolean;
  error: string | null;
  fetchRefs: (documentId: string) => Promise<void>;
}

export default function useRefs(): UseRefsReturn {
  const [refs, setRefs] = useState<RefItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchRefs = useCallback(async (documentId: string) => {
    if (!documentId) return;
    setLoading(true);
    setError(null);

    try {
      const res = await fetch(`/api/v1/refs/${documentId}`);
      if (!res.ok) throw new Error('Failed to fetch refs');
      const data: RefItem[] = await res.json();
      setRefs(data);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to fetch refs';
      setError(message);

      // Fallback mock data for demo
      setRefs([
        {
          sourceDocId: 'home',
          sourceTitle: 'Home',
          sourceSlug: 'home',
          context: '...check out the [[Architecture]] page for more details on...',
          refId: 'ref-1',
          createdAt: new Date().toISOString(),
        },
        {
          sourceDocId: 'getting-started',
          sourceTitle: 'Getting Started',
          sourceSlug: 'getting-started',
          context: '...refer to [[Architecture]] before diving into the code...',
          refId: 'ref-2',
          createdAt: new Date(Date.now() - 86400000).toISOString(),
        },
      ]);
    } finally {
      setLoading(false);
    }
  }, []);

  return { refs, loading, error, fetchRefs };
}

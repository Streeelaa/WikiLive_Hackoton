import { useEffect, useCallback, useMemo } from 'react';
import { useAtom, useAtomValue, useSetAtom } from 'jotai';
import {
  docCacheAtom,
  loadingAtom,
  savingAtom,
  errorAtom,
  activeDocIdAtom,
  loadDocAtom,
  updateDocAtom,
  deleteDocAtom,
  setActiveDocIdAtom,
} from '../atoms/documentAtoms';
import type { Doc } from '../types/models';

interface UseDocLoaderReturn {
  doc: Doc | null;
  loading: boolean;
  saving: boolean;
  error: string | null;
  persistDoc: (updates: Partial<Doc>) => Promise<void>;
  deleteDocument: () => Promise<boolean>;
  refreshDocument: () => Promise<void>;
}

export default function useDocLoader(pageId: string): UseDocLoaderReturn {
  const docCache = useAtomValue(docCacheAtom);
  const loading = useAtomValue(loadingAtom);
  const saving = useAtomValue(savingAtom);
  const error = useAtomValue(errorAtom);
  const loadDoc = useSetAtom(loadDocAtom);
  const updateDoc = useSetAtom(updateDocAtom);
  const deleteDoc = useSetAtom(deleteDocAtom);
  const setActiveDocId = useSetAtom(setActiveDocIdAtom);

  // Fetch document on pageId change
  useEffect(() => {
    if (pageId) {
      loadDoc(pageId);
    }
  }, [pageId, loadDoc]);

  // Update current doc ID tracking
  useEffect(() => {
    setActiveDocId(pageId || null);
    return () => {
      setActiveDocId(null);
    };
  }, [pageId, setActiveDocId]);

  const doc = useMemo(() => {
    // Try to find by ID first, then by slug
    const byId = docCache.get(pageId);
    if (byId) return byId;

    // Search by slug
    for (const d of docCache.values()) {
      if (d.slug === pageId) return d;
    }
    return null;
  }, [docCache, pageId]);

  const persistDoc = useCallback(
    async (updates: Partial<Doc>) => {
      if (!doc) return;
      await updateDoc(doc.id, updates);
    },
    [doc, updateDoc]
  );

  const deleteDocument = useCallback(async () => {
    if (!doc) return false;
    return deleteDoc(doc.id);
  }, [doc, deleteDoc]);

  const refreshDocument = useCallback(async () => {
    if (pageId) {
      // Force re-fetch by loading again
      await loadDoc(pageId);
    }
  }, [pageId, loadDoc]);

  return {
    doc,
    loading,
    saving,
    error,
    persistDoc,
    deleteDocument,
    refreshDocument,
  };
}

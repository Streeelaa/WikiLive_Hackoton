import { useEffect, useRef, useCallback } from 'react';
import { useAtom, useSetAtom } from 'jotai';
import { savingAtom, errorAtom, updateDocAtom } from '../atoms/documentAtoms';
import type { Doc } from '../types/models';

const LS_PREFIX = 'wikilive_draft_';
const SAVE_DELAY_MS = 2000;

interface UseDraftSyncOptions {
  pageId: string;
  getContent: () => string | null;
  enabled?: boolean;
}

/**
 * Draft-sync hook: persists editor content to localStorage on every change,
 * then syncs to the backend after a debounce interval.
 *
 * On load, if localStorage has a newer draft than backend, it can be restored.
 */
export default function useDraftSync({ pageId, getContent, enabled = true }: UseDraftSyncOptions) {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSavedRef = useRef<string>('');
  const [saving] = useAtom(savingAtom);
  const [error] = useAtom(errorAtom);
  const updateDoc = useSetAtom(updateDocAtom);

  // Save to localStorage immediately
  const saveToLocal = useCallback(
    (content: string) => {
      try {
        localStorage.setItem(`${LS_PREFIX}${pageId}`, JSON.stringify({
          content,
          timestamp: Date.now(),
        }));
      } catch {
        // localStorage full or disabled -- ignore
      }
    },
    [pageId]
  );

  // Debounced save to backend via Jotai atom
  const scheduleSave = useCallback(
    (content: string) => {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(async () => {
        if (content === lastSavedRef.current) return;
        try {
          await updateDoc(pageId, { content } as Partial<Doc>);
          lastSavedRef.current = content;
          // Clear localStorage draft after successful backend save
          localStorage.removeItem(`${LS_PREFIX}${pageId}`);
        } catch {
          // Backend save failed -- draft stays in localStorage
        }
      }, SAVE_DELAY_MS);
    },
    [pageId, updateDoc]
  );

  // Call this on every editor update
  const syncContent = useCallback(() => {
    if (!enabled) return;
    const content = getContent();
    if (!content) return;
    saveToLocal(content);
    scheduleSave(content);
  }, [enabled, getContent, saveToLocal, scheduleSave]);

  // Load draft from localStorage on mount
  const restoreDraft = useCallback((): string | null => {
    try {
      const raw = localStorage.getItem(`${LS_PREFIX}${pageId}`);
      if (!raw) return null;
      const { content } = JSON.parse(raw);
      return content || null;
    } catch {
      return null;
    }
  }, [pageId]);

  // Clear draft
  const discardDraft = useCallback(() => {
    localStorage.removeItem(`${LS_PREFIX}${pageId}`);
  }, [pageId]);

  // Cleanup timer on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  return { syncContent, restoreDraft, discardDraft, saving, error };
}

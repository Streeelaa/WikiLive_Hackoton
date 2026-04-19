import { useState, useEffect, useRef, useCallback } from 'react';
import { useAtomValue, useSetAtom } from 'jotai';
import { docCacheAtom, queryDocsAtom } from '../../shared/atoms/documentAtoms';
import s from './LinkSuggest.module.css';

interface LinkSuggestProps {
  position: { top: number; left: number };
  filter: string;
  onSelect: (docId: string, title: string) => void;
  onClose: () => void;
}

interface DocHint {
  id: string;
  title: string;
  slug: string;
}

export default function LinkSuggest({ position, filter, onSelect, onClose }: LinkSuggestProps) {
  const [hints, setHints] = useState<DocHint[]>([]);
  const [activeIdx, setActiveIdx] = useState(0);
  const [searching, setSearching] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  const docCache = useAtomValue(docCacheAtom);
  const queryDocs = useSetAtom(queryDocsAtom);

  /* fetch suggestions */
  useEffect(() => {
    const load = async () => {
      if (!filter.trim()) {
        const cached = Array.from(docCache.values())
          .slice(0, 10)
          .map((d) => ({ id: d.id, title: d.title, slug: d.slug }));
        setHints(cached);
        return;
      }

      setSearching(true);
      try {
        const results = await queryDocs(filter);
        setHints(
          results.map((r: any) => ({ id: r.id, title: r.title, slug: r.slug })),
        );
      } catch {
        const local = Array.from(docCache.values())
          .filter((d) => d.title.toLowerCase().includes(filter.toLowerCase()))
          .slice(0, 10)
          .map((d) => ({ id: d.id, title: d.title, slug: d.slug }));
        setHints(local);
      } finally {
        setSearching(false);
      }
    };

    const debounce = setTimeout(load, 200);
    return () => clearTimeout(debounce);
  }, [filter, queryDocs, docCache]);

  /* reset on filter change */
  useEffect(() => {
    setActiveIdx(0);
  }, [filter]);

  /* keyboard nav */
  const onKeyDown = useCallback(
    (e: KeyboardEvent) => {
      switch (e.key) {
        case 'ArrowDown':
          e.preventDefault();
          setActiveIdx((prev) => Math.min(prev + 1, hints.length - 1));
          break;
        case 'ArrowUp':
          e.preventDefault();
          setActiveIdx((prev) => Math.max(prev - 1, 0));
          break;
        case 'Enter':
          e.preventDefault();
          if (hints[activeIdx]) {
            onSelect(hints[activeIdx].id, hints[activeIdx].title);
          } else if (filter.trim()) {
            onSelect(filter.toLowerCase().replace(/\s+/g, '-'), filter);
          }
          break;
        case 'Escape':
          e.preventDefault();
          onClose();
          break;
        case ']':
          break;
      }
    },
    [hints, activeIdx, onSelect, onClose, filter],
  );

  useEffect(() => {
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onKeyDown]);

  /* click outside */
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [onClose]);

  return (
    <div
      className={s.ilinkPanel}
      ref={panelRef}
      style={{ top: position.top, left: position.left }}
    >
      <div className={s.ilinkHeader}>
        {filter ? `Ссылка на \u00ab${filter}\u00bb` : 'Ссылка на страницу'}
      </div>

      {searching && <div className={s.ilinkLoading}>Поиск...</div>}

      {!searching && hints.length === 0 && filter.trim() && (
        <button
          className={`${s.ilinkRow} ${s.createNew}`}
          onClick={() => onSelect(filter.toLowerCase().replace(/\s+/g, '-'), filter)}
        >
          <span className={s.ilinkIcon}>+</span>
          <span className={s.ilinkTitle}>
            Создать страницу: <strong>{filter}</strong>
          </span>
        </button>
      )}

      {hints.map((hint, idx) => (
        <button
          key={hint.id}
          className={`${s.ilinkRow} ${idx === activeIdx ? s.selected : ''}`}
          onClick={() => onSelect(hint.id, hint.title)}
          onMouseEnter={() => setActiveIdx(idx)}
        >
          <span className={s.ilinkIcon}>{'\u{1F4C4}'}</span>
          <span className={s.ilinkTitle}>{hint.title}</span>
          <span className={s.ilinkSlug}>/{hint.slug}</span>
        </button>
      ))}
    </div>
  );
}

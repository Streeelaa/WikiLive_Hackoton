import { useState, useEffect, useCallback } from 'react';
import s from './Discussions.module.css';

interface DiscussionEntry {
  noteId: string;
  docId: string;
  authorId: string;
  authorName: string;
  body: string;
  excerpt: string;
  startPos: number;
  endPos: number;
  settled: boolean;
  settledBy: string | null;
  settledAt: string | null;
  parentNoteId: string | null;
  createdAt: string;
  updatedAt: string;
}

interface RawDiscussionEntry {
  noteId?: string;
  id?: string;
  docId?: string;
  document_id?: string;
  authorId?: string;
  author_id?: string;
  authorName?: string;
  author_name?: string;
  body?: string;
  content?: string;
  excerpt?: string;
  quote?: string;
  startPos?: number;
  from_pos?: number;
  endPos?: number;
  to_pos?: number;
  settled?: boolean;
  resolved?: boolean;
  settledBy?: string | null;
  resolved_by?: string | null;
  settledAt?: string | null;
  resolved_at?: string | null;
  parentNoteId?: string | null;
  parent_id?: string | null;
  createdAt?: string;
  created_at?: string;
  updatedAt?: string;
  updated_at?: string;
}

function normalizeDiscussion(entry: RawDiscussionEntry): DiscussionEntry {
  return {
    noteId: entry.noteId || entry.id || '',
    docId: entry.docId || entry.document_id || '',
    authorId: entry.authorId || entry.author_id || '',
    authorName: entry.authorName || entry.author_name || 'Вы',
    body: entry.body || entry.content || '',
    excerpt: entry.excerpt || entry.quote || '',
    startPos: entry.startPos ?? entry.from_pos ?? 0,
    endPos: entry.endPos ?? entry.to_pos ?? 0,
    settled: entry.settled ?? entry.resolved ?? false,
    settledBy: entry.settledBy ?? entry.resolved_by ?? null,
    settledAt: entry.settledAt ?? entry.resolved_at ?? null,
    parentNoteId: entry.parentNoteId ?? entry.parent_id ?? null,
    createdAt: entry.createdAt || entry.created_at || new Date().toISOString(),
    updatedAt: entry.updatedAt || entry.updated_at || new Date().toISOString(),
  };
}

export default function Discussions({ docId, editor }: { docId: string; editor: any }) {
  const [entries, setEntries] = useState<DiscussionEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [newBody, setNewBody] = useState('');
  const [showSettled, setShowSettled] = useState(false);

  const loadEntries = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/v1/discussions/doc/${docId}`);
      if (!res.ok) {
        throw new Error(`Discussions ${res.status}`);
      }

      const data = await res.json();
      const rawEntries = Array.isArray(data?.data) ? data.data : [];
      setEntries(rawEntries.map((entry: RawDiscussionEntry) => normalizeDiscussion(entry)));
    } catch {
      setEntries([]);
    } finally {
      setLoading(false);
    }
  }, [docId]);

  useEffect(() => {
    void loadEntries();
  }, [loadEntries]);

  const handleAddNote = useCallback(async () => {
    if (!newBody.trim() || !editor) return;

    const { from, to } = editor.state.selection;
    const excerpt = from !== to ? editor.state.doc.textBetween(from, to, '\n') : '';

    try {
      const res = await fetch(`/api/v1/discussions/doc/${docId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: newBody.trim(),
          quote: excerpt,
          fromPos: from,
          toPos: to,
        }),
      });

      if (!res.ok) {
        throw new Error(`Create discussion ${res.status}`);
      }

      const entry = normalizeDiscussion(await res.json());

      if (from !== to && entry.noteId) {
        editor
          .chain()
          .focus()
          .setTextSelection({ from, to })
          .setMark('annotation', { noteId: entry.noteId })
          .run();
      }

      setEntries((prev) => [...prev, entry]);
      setNewBody('');
    } catch {
      const mockId = `local-${Date.now()}`;
      const optimisticEntry: DiscussionEntry = {
        noteId: mockId,
        docId,
        authorId: 'local',
        authorName: 'Вы',
        body: newBody.trim(),
        excerpt,
        startPos: from,
        endPos: to,
        settled: false,
        settledBy: null,
        settledAt: null,
        parentNoteId: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      setEntries((prev) => [...prev, optimisticEntry]);

      if (from !== to) {
        editor
          .chain()
          .focus()
          .setTextSelection({ from, to })
          .setMark('annotation', { noteId: mockId })
          .run();
      }

      setNewBody('');
    }
  }, [newBody, editor, docId]);

  const handleSettle = useCallback(async (noteId: string) => {
    try {
      const res = await fetch(`/api/v1/discussions/${noteId}/resolve`, { method: 'POST' });
      if (!res.ok) {
        throw new Error(`Resolve discussion ${res.status}`);
      }
      setEntries((prev) =>
        prev.map((entry) =>
          entry.noteId === noteId
            ? { ...entry, settled: true, settledAt: new Date().toISOString() }
            : entry,
        ),
      );
    } catch {
      setEntries((prev) =>
        prev.map((entry) =>
          entry.noteId === noteId
            ? { ...entry, settled: true, settledAt: new Date().toISOString() }
            : entry,
        ),
      );
    }
  }, []);

  const handleDelete = useCallback(async (noteId: string) => {
    try {
      await fetch(`/api/v1/discussions/${noteId}`, { method: 'DELETE' });
    } finally {
      setEntries((prev) => prev.filter((entry) => entry.noteId !== noteId));
    }
  }, []);

  const activeEntries = entries.filter((entry) => !entry.settled);
  const settledEntries = entries.filter((entry) => entry.settled);
  const hasSelection = editor ? editor.state.selection.from !== editor.state.selection.to : false;

  return (
    <div className={s.notePanel}>
      <div className={s.noteHeader}>
        <h4 className={s.noteTitle}>
          Комментарии
          {activeEntries.length > 0 && <span className={s.noteCount}>{activeEntries.length}</span>}
        </h4>
      </div>

      <div className={s.noteNew}>
        <textarea
          className={s.noteNewInput}
          placeholder={hasSelection ? 'Комментарий к выделенному тексту...' : 'Добавить комментарий...'}
          value={newBody}
          onChange={(e) => setNewBody(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
              void handleAddNote();
            }
          }}
          rows={2}
        />
        <button
          className={s.noteSubmitBtn}
          onClick={() => void handleAddNote()}
          disabled={!newBody.trim()}
        >
          {hasSelection ? 'Комментировать' : 'Добавить'}
        </button>
      </div>

      {loading && (
        <div className={s.noteLoading}>
          <div className="loading-spinner small" />
          Загрузка...
        </div>
      )}

      {!loading && activeEntries.length === 0 && (
        <div className={s.noteEmpty}>Нет активных комментариев</div>
      )}

      <div className={s.noteList}>
        {activeEntries.map((entry) => (
          <div key={entry.noteId} className={s.noteItem}>
            <div className={s.noteItemHeader}>
              <span className={s.noteAuthor}>{entry.authorName}</span>
              <span className={s.noteTime}>
                {new Date(entry.createdAt).toLocaleString('ru-RU', {
                  day: 'numeric',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            </div>
            {entry.excerpt && (
              <div className={s.noteExcerpt}>
                {entry.excerpt.length > 80 ? `${entry.excerpt.slice(0, 80)}...` : entry.excerpt}
              </div>
            )}
            <div className={s.noteBody}>{entry.body}</div>
            <div className={s.noteActions}>
              <button className={s.noteSettleBtn} onClick={() => void handleSettle(entry.noteId)}>
                Решено
              </button>
              <button className={s.noteDeleteBtn} onClick={() => void handleDelete(entry.noteId)}>
                Удалить
              </button>
            </div>
          </div>
        ))}
      </div>

      {settledEntries.length > 0 && (
        <div className={s.noteSettledSection}>
          <button
            className={s.noteSettledToggle}
            onClick={() => setShowSettled((prev) => !prev)}
          >
            {showSettled ? 'Скрыть' : 'Показать'} решённые ({settledEntries.length})
          </button>
          {showSettled && (
            <div className={`${s.noteList} ${s.settled}`}>
              {settledEntries.map((entry) => (
                <div key={entry.noteId} className={`${s.noteItem} ${s.settled}`}>
                  <div className={s.noteItemHeader}>
                    <span className={s.noteAuthor}>{entry.authorName}</span>
                    <span className={s.noteTime}>
                      {new Date(entry.createdAt).toLocaleString('ru-RU', {
                        day: 'numeric',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  {entry.excerpt && <div className={`${s.noteExcerpt} ${s.settled}`}>{entry.excerpt}</div>}
                  <div className={s.noteBody}>{entry.body}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

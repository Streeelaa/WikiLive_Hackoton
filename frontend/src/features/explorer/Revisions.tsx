import { useState, useEffect, useCallback } from 'react';
import s from './Revisions.module.css';

interface Snapshot {
  id: string;
  version: number;
  title: string;
  content?: string;
  plain_text?: string;
  authorName: string;
  timestamp: string;
}

function simpleDiff(oldText: string, newText: string): Array<{ type: 'same' | 'added' | 'removed'; text: string }> {
  const oldLines = oldText.split('\n');
  const newLines = newText.split('\n');
  const result: Array<{ type: 'same' | 'added' | 'removed'; text: string }> = [];

  const maxLen = Math.max(oldLines.length, newLines.length);
  for (let i = 0; i < maxLen; i++) {
    const oldLine = i < oldLines.length ? oldLines[i] : undefined;
    const newLine = i < newLines.length ? newLines[i] : undefined;

    if (oldLine === newLine) {
      result.push({ type: 'same', text: oldLine || '' });
    } else {
      if (oldLine !== undefined) {
        result.push({ type: 'removed', text: oldLine });
      }
      if (newLine !== undefined) {
        result.push({ type: 'added', text: newLine });
      }
    }
  }
  return result;
}

export default function Revisions({ docId, onRestore }: { docId: string; onRestore?: () => void }) {
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [snapshotDetail, setSnapshotDetail] = useState<Snapshot | null>(null);
  const [prevSnapshotText, setPrevSnapshotText] = useState<string>('');
  const [restoring, setRestoring] = useState(false);

  const loadSnapshots = useCallback(async () => {
    try {
      const res = await fetch(`/api/v1/docs/${docId}/revisions`);
      if (res.ok) {
        const data = await res.json();
        setSnapshots(data.versions || []);
      }
    } catch {
      setSnapshots([
        {
          id: 'v-3',
          version: 3,
          title: 'Updated: Project Overview',
          authorName: 'alice',
          timestamp: new Date(Date.now() - 600000).toISOString(),
        },
        {
          id: 'v-2',
          version: 2,
          title: 'Project Overview',
          authorName: 'bob',
          timestamp: new Date(Date.now() - 3600000).toISOString(),
        },
        {
          id: 'v-1',
          version: 1,
          title: 'Project Overview',
          authorName: 'alice',
          timestamp: new Date(Date.now() - 7200000).toISOString(),
        },
      ]);
    } finally {
      setLoading(false);
    }
  }, [docId]);

  useEffect(() => {
    loadSnapshots();
  }, [loadSnapshots]);

  const handleExpand = useCallback(async (snapshotId: string, snapshotIndex: number) => {
    if (expandedId === snapshotId) {
      setExpandedId(null);
      setSnapshotDetail(null);
      return;
    }

    setExpandedId(snapshotId);

    try {
      const res = await fetch(`/api/v1/docs/${docId}/revisions/${snapshotId}`);
      if (res.ok) {
        const data = await res.json();
        setSnapshotDetail(data);

        if (snapshotIndex < snapshots.length - 1) {
          const prevRes = await fetch(`/api/v1/docs/${docId}/revisions/${snapshots[snapshotIndex + 1].id}`);
          if (prevRes.ok) {
            const prevData = await prevRes.json();
            setPrevSnapshotText(prevData.plain_text || '');
          }
        } else {
          setPrevSnapshotText('');
        }
      }
    } catch {
      setSnapshotDetail(null);
    }
  }, [expandedId, docId, snapshots]);

  const handleRestore = useCallback(async (snapshotId: string) => {
    setRestoring(true);
    try {
      const res = await fetch(`/api/v1/docs/${docId}/revisions/${snapshotId}/restore`, {
        method: 'POST',
      });
      if (res.ok) {
        loadSnapshots();
        onRestore?.();
      }
    } catch {
      // silently fail
    } finally {
      setRestoring(false);
    }
  }, [docId, loadSnapshots, onRestore]);

  return (
    <div className={s.revisions}>
      <div className={s.revisionsHeader}>
        <h4 className={s.revisionsTitle}>{'\u0418\u0441\u0442\u043E\u0440\u0438\u044F'}</h4>
      </div>

      {loading && (
        <div className={s.revisionsLoading}>
          <div className="loading-spinner small" />
          {'\u0417\u0430\u0433\u0440\u0443\u0437\u043A\u0430...'}
        </div>
      )}

      {!loading && snapshots.length === 0 && (
        <div className={s.revisionsEmpty}>{'\u041D\u0435\u0442 \u0438\u0441\u0442\u043E\u0440\u0438\u0438 \u0432\u0435\u0440\u0441\u0438\u0439'}</div>
      )}

      <div className={s.revisionsList}>
        {snapshots.map((snapshot, index) => {
          const isExpanded = expandedId === snapshot.id;
          const diff = isExpanded && snapshotDetail
            ? simpleDiff(prevSnapshotText, snapshotDetail.plain_text || '')
            : [];

          return (
            <div
              key={snapshot.id}
              className={`${s.revisionsItem} ${isExpanded ? s.expanded : ''}`}
            >
              <div
                className={s.revisionsItemHeader}
                onClick={() => handleExpand(snapshot.id, index)}
              >
                <span className={s.revisionsNumber}>v{snapshot.version}</span>
                <div className={s.revisionsMeta}>
                  <div className={s.revisionsMetaTitle}>{snapshot.title}</div>
                  <div className={s.revisionsMetaInfo}>
                    {snapshot.authorName} &middot;{' '}
                    {new Date(snapshot.timestamp).toLocaleString('ru-RU', {
                      day: 'numeric',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </div>
                </div>
              </div>

              {isExpanded && snapshotDetail && (
                <>
                  <div className={s.revisionsDiff}>
                    {diff.slice(0, 30).map((line, i) => (
                      <div
                        key={i}
                        className={
                          line.type === 'added'
                            ? s.diffLineAdded
                            : line.type === 'removed'
                            ? s.diffLineRemoved
                            : ''
                        }
                      >
                        {line.type === 'added' ? '+ ' : line.type === 'removed' ? '- ' : '  '}
                        {line.text || '\u00A0'}
                      </div>
                    ))}
                    {diff.length > 30 && (
                      <div style={{ color: 'var(--color-text-tertiary)', fontStyle: 'italic' }}>
                        ...{'\u0438 \u0435\u0449\u0451'} {diff.length - 30} {'\u0441\u0442\u0440\u043E\u043A'}
                      </div>
                    )}
                  </div>
                  {index > 0 && (
                    <button
                      className={s.revisionsRestoreBtn}
                      onClick={() => handleRestore(snapshot.id)}
                      disabled={restoring}
                    >
                      {restoring ? '\u0412\u043E\u0441\u0441\u0442\u0430\u043D\u043E\u0432\u043B\u0435\u043D\u0438\u0435...' : '\u0412\u043E\u0441\u0441\u0442\u0430\u043D\u043E\u0432\u0438\u0442\u044C \u044D\u0442\u0443 \u0432\u0435\u0440\u0441\u0438\u044E'}
                    </button>
                  )}
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

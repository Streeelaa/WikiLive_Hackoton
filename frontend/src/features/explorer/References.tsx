import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAtomValue } from 'jotai';
import { activeDocIdAtom } from '../../shared/atoms/documentAtoms';
import useRefs from '../../shared/hooks/useRefs';
import type { RefItem } from '../../shared/types/models';
import s from './References.module.css';

function highlightContext(context: string): string {
  return context.replace(
    /\[\[([^\]]+)\]\]/g,
    '<mark class="' + s.refsHighlight + '">[[$1]]</mark>'
  );
}

export default function References() {
  const navigate = useNavigate();
  const activeDocId = useAtomValue(activeDocIdAtom);
  const { refs, loading, fetchRefs } = useRefs();

  useEffect(() => {
    if (activeDocId) {
      fetchRefs(activeDocId);
    }
  }, [activeDocId, fetchRefs]);

  const handleClick = (item: RefItem) => {
    navigate(`/wiki/${item.sourceSlug}`);
  };

  if (!activeDocId) {
    return (
      <div className={s.refsPanel}>
        <div className={s.refsEmpty}>
          Выберите страницу, чтобы увидеть ссылки
        </div>
      </div>
    );
  }

  return (
    <div className={s.refsPanel}>
      <div className={s.refsHeader}>
        <h3 className={s.refsTitle}>
          Обратные ссылки
          {refs.length > 0 && (
            <span className={s.refsCount}>{refs.length}</span>
          )}
        </h3>
      </div>

      {loading && (
        <div className={s.refsLoading}>
          <div className="loading-spinner small" />
          <span>Загрузка ссылок...</span>
        </div>
      )}

      {!loading && refs.length === 0 && (
        <div className={s.refsEmpty}>
          На эту страницу пока никто не ссылается
        </div>
      )}

      <div className={s.refsList}>
        {refs.map((ref) => (
          <button
            key={ref.refId}
            className={s.refsItem}
            onClick={() => handleClick(ref)}
          >
            <div className={s.refsSource}>
              <span className={s.refsIcon}>{'\u{1F4C4}'}</span>
              <span className={s.refsSourceTitle}>{ref.sourceTitle}</span>
            </div>
            <div className={s.refsContext}>
              <span
                className={s.refsSnippet}
                dangerouslySetInnerHTML={{
                  __html: highlightContext(ref.context),
                }}
              />
            </div>
            <div className={s.refsDate}>
              {new Date(ref.createdAt).toLocaleDateString()}
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

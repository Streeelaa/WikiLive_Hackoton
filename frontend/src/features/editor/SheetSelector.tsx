import { useState, useEffect, useCallback } from 'react';
import {
  Workspace,
  SheetNode,
  getDefaultWorkspaceId,
  fetchWorkspaces,
  fetchNodes,
  flattenSheets,
  searchEntries,
} from '../../shared/services/sheetsClient';
import s from './SheetSelector.module.css';

interface SheetSelectorProps {
  onSelect: (sheetId: string, sheetName: string) => void;
  onClose: () => void;
}

export default function SheetSelector({ onSelect, onClose }: SheetSelectorProps) {
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [activeWorkspace, setActiveWorkspace] = useState('');
  const [sheets, setSheets] = useState<SheetNode[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  useEffect(() => {
    Promise.all([
      getDefaultWorkspaceId().catch(() => ''),
      fetchWorkspaces().catch(() => ({ spaces: [] })),
    ])
      .then(([defaultId, wsData]) => {
        const list = wsData.spaces ?? [];
        setWorkspaces(list);
        if (defaultId) {
          setActiveWorkspace(defaultId);
        } else if (list.length) {
          setActiveWorkspace(list[0].id);
        }
        setLoading(false);
      })
      .catch((err) => {
        setError(err.message);
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    if (!activeWorkspace) return;

    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setError(null);

      try {
        const data = search.trim()
          ? await searchEntries(activeWorkspace, search.trim())
          : await fetchNodes(activeWorkspace);

        if (!cancelled) {
          setSheets(flattenSheets(data.nodes ?? []));
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Ошибка загрузки таблиц');
          setSheets([]);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    const timer = setTimeout(load, search.trim() ? 220 : 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [activeWorkspace, search]);

  const filtered = sheets.filter((sh) =>
    sh.name.toLowerCase().includes(search.toLowerCase()) ||
    sh.id.toLowerCase().includes(search.toLowerCase()),
  );

  const handleSelect = useCallback(
    (node: SheetNode) => onSelect(node.id, node.name),
    [onSelect],
  );

  return (
    <div className={s.overlay} onClick={onClose}>
      <div className={s.dialog} onClick={(e) => e.stopPropagation()}>
        <div className={s.header}>
          <h3 className={s.title}>Вставить таблицу MWS</h3>
          <button className={s.close} onClick={onClose}>&times;</button>
        </div>

        {workspaces.length > 1 && (
          <div className={s.workspaces}>
            <select
              value={activeWorkspace}
              onChange={(e) => setActiveWorkspace(e.target.value)}
            >
              {workspaces.map((ws) => (
                <option key={ws.id} value={ws.id}>{ws.name}</option>
              ))}
            </select>
          </div>
        )}

        <div className={s.search}>
          <input
            type="text"
            placeholder="Поиск таблиц..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            autoFocus
          />
        </div>

        <div className={s.list}>
          {loading && <div className={s.loading}>Загрузка...</div>}

          {error && (
            <div className={s.error}>
              <p>{error}</p>
              <p className={s.errorHint}>Проверьте `.env`: `MWS_TABLES_API_TOKEN` и `MWS_TABLES_SPACE_ID`</p>
            </div>
          )}

          {!loading && !error && filtered.length === 0 && (
            <div className={s.empty}>Таблицы не найдены</div>
          )}

          {!loading &&
            !error &&
            filtered.map((sh) => (
              <button
                key={sh.id}
                className={s.item}
                onClick={() => handleSelect(sh)}
              >
                <span className={s.icon}>☷</span>
                <span className={s.name}>{sh.name}</span>
                <span className={s.id}>{sh.id}</span>
              </button>
            ))}
        </div>

        <div className={s.footer}>
          <span className={s.hint}>Или вставьте ID таблицы напрямую, например `dstXXXXXXX`</span>
          <input
            className={s.manual}
            type="text"
            placeholder="dstXXXXXXX"
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                const val = (e.target as HTMLInputElement).value.trim();
                if (val.startsWith('dst')) {
                  onSelect(val, val);
                }
              }
            }}
          />
        </div>
      </div>
    </div>
  );
}

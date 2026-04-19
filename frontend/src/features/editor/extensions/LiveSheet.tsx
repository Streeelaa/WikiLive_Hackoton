import React, { useState, useCallback, useEffect, useRef } from 'react';
import { Node, mergeAttributes } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer } from '@tiptap/react';
import type { NodeViewProps } from '@tiptap/react';
import {
  sheetCache,
  fetchColumns,
  fetchRows,
  insertRows,
  patchRows,
  removeRows,
} from '../../../shared/services/sheetsClient';
import type { SheetColumn, SheetRow } from '../../../shared/services/sheetsClient';

/* ========== Component ========== */

export default function LiveSheetView({ node, updateAttributes, selected }: NodeViewProps) {
  const { sheetId, perspectiveId, viewType } = node.attrs as {
    sheetId: string;
    perspectiveId?: string;
    viewType: 'grid' | 'kanban';
  };

  const [activeView, setActiveView] = useState<'grid' | 'kanban'>(viewType || 'grid');
  const [columns, setColumns] = useState<SheetColumn[]>([]);
  const [rows, setRows] = useState<SheetRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sheetLabel, setSheetLabel] = useState<string>(sheetId || 'Выберите таблицу');

  // Inline editing state
  const [editingCell, setEditingCell] = useState<{ rowId: string; columnName: string } | null>(null);
  const [editValue, setEditValue] = useState('');
  const [saving, setSaving] = useState(false);
  const editInputRef = useRef<HTMLInputElement>(null);

  // Live polling ref
  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Fetch data with caching
  const loadData = useCallback(async (bypassCache = false) => {
    if (!sheetId) return;
    setLoading(true);
    setError(null);

    try {
      let colResult: { fields: SheetColumn[] };
      let rowResult: { records: SheetRow[]; total: number };

      if (!bypassCache) {
        const cached = sheetCache.get(sheetId);
        if (cached) {
          colResult = { fields: cached.columns };
          rowResult = { records: cached.rows, total: cached.rows.length };
          setColumns(cached.columns);
          setRows(cached.rows);
          setLoading(false);
          // Background refresh
          Promise.all([
            fetchColumns(sheetId).catch(() => ({ fields: cached.columns })),
            fetchRows(sheetId, { perspectiveId, size: 50 }).catch(() => ({
              records: cached.rows,
              total: cached.rows.length,
            })),
          ]).then(([freshCols, freshRows]) => {
            setColumns(freshCols.fields || []);
            setRows(freshRows.records || []);
            sheetCache.set(sheetId, freshCols.fields || [], freshRows.records || []);
          });
          return;
        }
      }

      [colResult, rowResult] = await Promise.all([
        fetchColumns(sheetId).catch(() => ({ fields: [] as SheetColumn[] })),
        fetchRows(sheetId, { perspectiveId, size: 50 }).catch(() => ({
          records: [] as SheetRow[],
          total: 0,
        })),
      ]);

      setColumns(colResult.fields || []);
      setRows(rowResult.records || []);
      sheetCache.set(sheetId, colResult.fields || [], rowResult.records || []);
      setLoading(false);
    } catch (err: any) {
      setError(err.message);
      setLoading(false);
    }
  }, [sheetId, perspectiveId]);

  // Initial fetch
  useEffect(() => {
    loadData();
  }, [loadData]);

  // Live polling every 15s
  useEffect(() => {
    if (!sheetId) return;
    pollTimerRef.current = setInterval(() => {
      Promise.all([
        fetchColumns(sheetId).catch(() => null),
        fetchRows(sheetId, { perspectiveId, size: 50 }).catch(() => null),
      ]).then(([colData, rowData]) => {
        if (colData && rowData) {
          setColumns(colData.fields || []);
          setRows(rowData.records || []);
          sheetCache.set(sheetId, colData.fields || [], rowData.records || []);
        }
      });
    }, 15000);

    return () => {
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
    };
  }, [sheetId, perspectiveId]);

  const toggleView = useCallback(() => {
    const next = activeView === 'grid' ? 'kanban' : 'grid';
    setActiveView(next);
    updateAttributes({ viewType: next });
  }, [activeView, updateAttributes]);

  const handleOpenFull = useCallback(() => {
    window.open(`https://tables.mws.ru/workbench/${sheetId}`, '_blank');
  }, [sheetId]);

  const handleRefresh = useCallback(() => {
    loadData(true);
  }, [loadData]);

  // --- Inline editing ---
  const startEdit = useCallback((rowId: string, columnName: string, currentValue: string) => {
    setEditingCell({ rowId, columnName });
    setEditValue(currentValue);
    setTimeout(() => editInputRef.current?.focus(), 0);
  }, []);

  const cancelEdit = useCallback(() => {
    setEditingCell(null);
    setEditValue('');
  }, []);

  const saveEdit = useCallback(async () => {
    if (!editingCell || !sheetId) return;
    setSaving(true);
    try {
      await patchRows(sheetId, [{
        recordId: editingCell.rowId,
        fields: { [editingCell.columnName]: editValue },
      }]);
      // Optimistic local update
      setRows(prev => prev.map(r => {
        if (r.rowId === editingCell.rowId) {
          return { ...r, fields: { ...r.fields, [editingCell.columnName]: editValue } };
        }
        return r;
      }));
      // Update cache
      const updatedRows = rows.map(r => {
        if (r.rowId === editingCell.rowId) {
          return { ...r, fields: { ...r.fields, [editingCell.columnName]: editValue } };
        }
        return r;
      });
      sheetCache.set(sheetId, columns, updatedRows);
    } catch (err: any) {
      setError(`Ошибка сохранения: ${err.message}`);
    } finally {
      setSaving(false);
      setEditingCell(null);
      setEditValue('');
    }
  }, [editingCell, editValue, sheetId, columns, rows]);

  const handleEditKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      saveEdit();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      cancelEdit();
    }
  }, [saveEdit, cancelEdit]);

  // Add new row
  const handleAddRow = useCallback(async () => {
    if (!sheetId || columns.length === 0) return;
    setSaving(true);
    try {
      const emptyFields: Record<string, any> = {};
      const primaryCol = columns.find(c => c.isPrimary) || columns[0];
      if (primaryCol) {
        emptyFields[primaryCol.name] = 'Новая запись';
      }
      const result = await insertRows(sheetId, [{ fields: emptyFields }]);
      if (result.records && result.records.length > 0) {
        setRows(prev => [...prev, ...result.records]);
        sheetCache.set(sheetId, columns, [...rows, ...result.records]);
      }
    } catch (err: any) {
      setError(`Ошибка создания: ${err.message}`);
    } finally {
      setSaving(false);
    }
  }, [sheetId, columns, rows]);

  // Delete row
  const handleDeleteRow = useCallback(async (rowId: string) => {
    if (!sheetId) return;
    setSaving(true);
    try {
      await removeRows(sheetId, [rowId]);
      const updated = rows.filter(r => r.rowId !== rowId);
      setRows(updated);
      sheetCache.set(sheetId, columns, updated);
    } catch (err: any) {
      setError(`Ошибка удаления: ${err.message}`);
    } finally {
      setSaving(false);
    }
  }, [sheetId, columns, rows]);

  // Column header names
  const columnNames = columns.map(c => c.name);

  // Cell display value formatter
  const formatCell = (row: SheetRow, colName: string): string => {
    const val = row.fields[colName];
    if (val == null) return '';
    if (Array.isArray(val)) return val.map((v: any) => v.text || v.name || v).join(', ');
    if (typeof val === 'object') return JSON.stringify(val);
    return String(val);
  };

  // Kanban grouping
  const boardGroupCol = columns.find(c => c.type === 'SingleSelect' || c.type === 'Status') || columns[1];
  const boardGroups: Record<string, Array<{ name: string; rowId: string }>> = {};
  if (boardGroupCol) {
    const primaryIdx = columns.findIndex(c => c.isPrimary) || 0;
    rows.forEach(row => {
      const groupVal = String(row.fields[boardGroupCol.name] || 'Без статуса');
      const nameVal = String(row.fields[columns[primaryIdx]?.name] || '');
      if (!boardGroups[groupVal]) boardGroups[groupVal] = [];
      boardGroups[groupVal].push({ name: nameVal, rowId: row.rowId });
    });
  }

  const statusColor = (status: string): string => {
    const palette: Record<string, string> = {
      'Done': '#16A34A', 'Completed': '#16A34A', 'Готово': '#16A34A',
      'In Progress': '#2563EB', 'В работе': '#2563EB',
      'Review': '#D97706', 'На проверке': '#D97706',
      'To Do': '#6B7280', 'Запланировано': '#6B7280',
    };
    return palette[status] || '#6B7280';
  };

  return (
    <NodeViewWrapper className={`ls-wrapper ${selected ? 'selected' : ''}`}>
      <div className="ls-container" data-type="live-sheet" contentEditable={false}>
        <div className="ls-header">
          <span className="ls-title">
            {'\u2637'} {sheetLabel}
            {rows.length > 0 && <span className="ls-count"> ({rows.length})</span>}
            {saving && <span className="ls-saving"> Сохранение...</span>}
          </span>
          <div className="ls-actions">
            <button
              className="ls-action-btn"
              onClick={handleAddRow}
              title="Добавить запись"
              disabled={saving}
            >
              +
            </button>
            <button
              className="ls-refresh-btn"
              onClick={handleRefresh}
              title="Обновить данные"
            >
              {'\u21BB'}
            </button>
            <button
              className={`ls-view-toggle ${activeView === 'grid' ? 'active' : ''}`}
              onClick={toggleView}
              title="Переключить вид"
            >
              {activeView === 'grid' ? 'Таблица' : 'Канбан'}
            </button>
            <button
              className="ls-open-full"
              onClick={handleOpenFull}
              title="Открыть в MWS Tables"
            >
              {'\u2197'}
            </button>
          </div>
        </div>

        {loading && (
          <div className="ls-loading">Загрузка из MWS Tables...</div>
        )}

        {error && (
          <div className="ls-error">
            {error}
            <button onClick={handleRefresh} style={{ marginLeft: 8 }}>Повторить</button>
          </div>
        )}

        {!loading && !error && activeView === 'grid' && (
          <div className="ls-grid">
            {columnNames.length > 0 ? (
              <table className="ls-table">
                <thead>
                  <tr>
                    {columnNames.map(col => (
                      <th key={col}>{col}</th>
                    ))}
                    <th className="ls-actions-col"></th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(row => (
                    <tr key={row.rowId}>
                      {columns.map(col => {
                        const isEditing =
                          editingCell?.rowId === row.rowId &&
                          editingCell?.columnName === col.name;
                        const cellValue = formatCell(row, col.name);
                        return (
                          <td
                            key={col.id}
                            className={`ls-cell ${isEditing ? 'editing' : ''}`}
                            onDoubleClick={() => startEdit(row.rowId, col.name, cellValue)}
                          >
                            {isEditing ? (
                              <input
                                ref={editInputRef}
                                className="ls-cell-input"
                                value={editValue}
                                onChange={e => setEditValue(e.target.value)}
                                onKeyDown={handleEditKeyDown}
                                onBlur={saveEdit}
                                disabled={saving}
                              />
                            ) : (
                              <span className="ls-cell-value" title="Двойной клик для редактирования">
                                {cellValue.length > 100 ? cellValue.slice(0, 100) + '...' : cellValue || '\u00A0'}
                              </span>
                            )}
                          </td>
                        );
                      })}
                      <td className="ls-actions-col">
                        <button
                          className="ls-row-delete"
                          onClick={() => handleDeleteRow(row.rowId)}
                          title="Удалить запись"
                        >
                          {'\u2715'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="ls-empty">
                {sheetId ? 'Данные не найдены' : 'Выберите таблицу для встраивания'}
              </div>
            )}
          </div>
        )}

        {!loading && !error && activeView === 'kanban' && (
          <div className="ls-kanban">
            {Object.entries(boardGroups).map(([groupName, items]) => (
              <div key={groupName} className="board-column">
                <div className="board-column-header">
                  <span
                    className="board-dot"
                    style={{ backgroundColor: statusColor(groupName) }}
                  />
                  <span className="board-title">{groupName}</span>
                  <span className="board-count">{items.length}</span>
                </div>
                <div className="board-items">
                  {items.map((item, idx) => (
                    <div key={idx} className="board-card">
                      {item.name}
                    </div>
                  ))}
                </div>
              </div>
            ))}
            {Object.keys(boardGroups).length === 0 && (
              <div className="ls-empty">Нет данных для канбан</div>
            )}
          </div>
        )}

        <div className="ls-footer">
          <span className="ls-hint">
            Двойной клик по ячейке для редактирования | Данные обновляются автоматически
          </span>
        </div>
      </div>
    </NodeViewWrapper>
  );
}

/* ========== TipTap Node Extension ========== */

export const LiveSheetNode = Node.create({
  name: 'liveSheet',
  group: 'block',
  atom: true,
  draggable: true,

  addAttributes() {
    return {
      sheetId: { default: '' },
      perspectiveId: { default: '' },
      viewType: { default: 'grid' },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="live-sheet"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'div',
      mergeAttributes(HTMLAttributes, { 'data-type': 'live-sheet' }),
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(LiveSheetView);
  },
});

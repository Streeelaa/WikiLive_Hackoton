import React, { useState, useCallback, useEffect } from 'react';
import { Node, mergeAttributes } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer } from '@tiptap/react';
import type { NodeViewProps } from '@tiptap/react';
import type { DataViewMode, DataViewFilter } from '../../../shared/types/models';
import { fetchColumns, fetchRows } from '../../../shared/services/sheetsClient';
import type { SheetColumn, SheetRow } from '../../../shared/services/sheetsClient';

/* ========== Component ========== */

export default function DataViewBlock({ node, updateAttributes, selected }: NodeViewProps) {
  const attrs = node.attrs as {
    sheetId: string;
    sheetName: string;
    filters: string;
    displayMode: DataViewMode;
    limit: number;
    columns: string;
    sortField?: string;
    sortDirection?: string;
  };

  const [displayMode, setDisplayMode] = useState<DataViewMode>(attrs.displayMode || 'table');
  const [showFilterUI, setShowFilterUI] = useState(false);
  const [loading, setLoading] = useState(false);

  const filters: DataViewFilter[] = (() => {
    try {
      return JSON.parse(attrs.filters || '[]');
    } catch {
      return [];
    }
  })();

  const storedColumns: string[] = (() => {
    try {
      return JSON.parse(attrs.columns || '[]');
    } catch {
      return [];
    }
  })();

  // Real data state
  const [realColumns, setRealColumns] = useState<string[]>([]);
  const [realData, setRealData] = useState<Record<string, any>[]>([]);
  const [dataLoaded, setDataLoaded] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  // Fetch real data when sheetId changes
  useEffect(() => {
    if (!attrs.sheetId) {
      setDataLoaded(false);
      return;
    }

    let cancelled = false;
    const loadData = async () => {
      setLoading(true);
      setFetchError(null);
      try {
        const colResult = await fetchColumns(attrs.sheetId);
        const cols: SheetColumn[] = colResult.fields || [];

        const rowResult = await fetchRows(attrs.sheetId, { size: attrs.limit || 10 });
        const rowList: SheetRow[] = rowResult.records || [];

        if (!cancelled) {
          const colNames = cols.map(c => c.name);
          setRealColumns(colNames);

          const mapped = rowList.map(r => {
            const entry: Record<string, any> = {};
            cols.forEach(c => {
              const val = r.fields[c.id] ?? r.fields[c.name] ?? '-';
              entry[c.name] = Array.isArray(val)
                ? val.map((v: any) => (typeof v === 'object' ? v.text || v.title || v.name || JSON.stringify(v) : v)).join(', ')
                : val;
            });
            return entry;
          });
          setRealData(mapped);
          setDataLoaded(true);

          if (colNames.length > 0) {
            updateAttributes({ columns: JSON.stringify(colNames) });
          }
        }
      } catch (err) {
        if (!cancelled) {
          setFetchError(err instanceof Error ? err.message : 'Ошибка загрузки');
          setDataLoaded(false);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadData();
    return () => { cancelled = true; };
  }, [attrs.sheetId, attrs.limit]);

  const displayColumns = dataLoaded
    ? realColumns
    : storedColumns.length > 0
      ? storedColumns
      : ['Name', 'Status', 'Value', 'Date'];

  // Client-side filtering
  const filteredData = (() => {
    const baseData = dataLoaded ? realData : [];
    if (filters.length === 0) return baseData;
    return baseData.filter(row =>
      filters.every(f => {
        const val = String(row[f.field] || '');
        switch (f.operator) {
          case 'eq': return val === f.value;
          case 'neq': return val !== f.value;
          case 'contains': return val.toLowerCase().includes((f.value || '').toLowerCase());
          case 'gt': return parseFloat(val) > parseFloat(f.value);
          case 'lt': return parseFloat(val) < parseFloat(f.value);
          case 'empty': return !val || val === '-';
          case 'notEmpty': return !!val && val !== '-';
          default: return true;
        }
      })
    );
  })();

  const displayData = filteredData.slice(0, attrs.limit || 10);

  const [localFilters, setLocalFilters] = useState<DataViewFilter[]>(filters);
  const [editingSheetId, setEditingSheetId] = useState(attrs.sheetId || '');

  const handleModeChange = useCallback(
    (mode: DataViewMode) => {
      setDisplayMode(mode);
      updateAttributes({ displayMode: mode });
    },
    [updateAttributes]
  );

  const addFilter = useCallback(() => {
    setLocalFilters(prev => [
      ...prev,
      { field: displayColumns[0] || '', operator: 'eq', value: '' },
    ]);
  }, [displayColumns]);

  const removeFilter = useCallback((index: number) => {
    setLocalFilters(prev => prev.filter((_, i) => i !== index));
  }, []);

  const updateFilter = useCallback(
    (index: number, key: string, value: string) => {
      setLocalFilters(prev =>
        prev.map((f, i) => (i === index ? { ...f, [key]: value } : f))
      );
    },
    []
  );

  const applyFilters = useCallback(() => {
    updateAttributes({ filters: JSON.stringify(localFilters) });
    setShowFilterUI(false);
  }, [localFilters, updateAttributes]);

  const handleSetSheet = useCallback(() => {
    if (editingSheetId.trim()) {
      updateAttributes({ sheetId: editingSheetId.trim(), sheetName: editingSheetId.trim() });
    }
  }, [editingSheetId, updateAttributes]);

  const renderTable = () => (
    <div className="dv-table-view">
      <table className="dv-result-table">
        <thead>
          <tr>
            {displayColumns.map(col => (
              <th key={col}>{col}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {displayData.length === 0 ? (
            <tr>
              <td colSpan={displayColumns.length} style={{ textAlign: 'center', color: 'var(--color-text-secondary)' }}>
                {filters.length > 0 ? 'Нет результатов по фильтру' : 'Нет данных'}
              </td>
            </tr>
          ) : (
            displayData.map((row, i) => (
              <tr key={i}>
                {displayColumns.map(col => (
                  <td key={col}>{String(row[col] ?? '-')}</td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );

  const renderList = () => (
    <div className="dv-list-view">
      {displayData.length === 0 ? (
        <div style={{ padding: 12, color: 'var(--color-text-secondary)', textAlign: 'center' }}>Нет данных</div>
      ) : (
        displayData.map((row, i) => (
          <div key={i} className="dv-list-item">
            <span className="dv-list-primary">{row[displayColumns[0]] || '-'}</span>
            <span className="dv-list-secondary">
              {displayColumns.slice(1, 3).map(col => row[col] || '-').join(' | ')}
            </span>
          </div>
        ))
      )}
    </div>
  );

  const renderCards = () => (
    <div className="dv-cards-view">
      {displayData.length === 0 ? (
        <div style={{ padding: 12, color: 'var(--color-text-secondary)', textAlign: 'center' }}>Нет данных</div>
      ) : (
        displayData.map((row, i) => (
          <div key={i} className="dv-card">
            <div className="dv-card-title">{row[displayColumns[0]] || '-'}</div>
            <div className="dv-card-meta">
              {displayColumns.slice(1, 4).map(col => (
                <span key={col} className="dv-card-status">{row[col] || '-'}</span>
              ))}
            </div>
          </div>
        ))
      )}
    </div>
  );

  const renderCount = () => (
    <div className="dv-count-view">
      <span className="dv-count-number">{filteredData.length}</span>
      <span className="dv-count-label">результатов</span>
    </div>
  );

  // No sheet selected -- show input
  if (!attrs.sheetId) {
    return (
      <NodeViewWrapper className={`dv-wrapper ${selected ? 'selected' : ''}`}>
        <div className="dv-block" contentEditable={false}>
          <div className="dv-header">
            <span className="dv-title">
              {'\u{1F50D}'} Запрос: Настройте таблицу
            </span>
          </div>
          <div style={{ padding: '16px 20px', display: 'flex', gap: 8, alignItems: 'center' }}>
            <input
              type="text"
              value={editingSheetId}
              onChange={e => setEditingSheetId(e.target.value)}
              placeholder="Введите ID таблицы (dst...)"
              className="filter-input"
              style={{ flex: 1 }}
              onKeyDown={e => { if (e.key === 'Enter') handleSetSheet(); }}
            />
            <button className="btn btn-primary btn-sm" onClick={handleSetSheet}>
              Загрузить
            </button>
          </div>
        </div>
      </NodeViewWrapper>
    );
  }

  return (
    <NodeViewWrapper className={`dv-wrapper ${selected ? 'selected' : ''}`}>
      <div className="dv-block" contentEditable={false}>
        <div className="dv-header">
          <span className="dv-title">
            {'\u{1F50D}'} Запрос: {attrs.sheetName || attrs.sheetId}
            {fetchError && <span style={{ color: 'var(--color-primary)', fontSize: 12, marginLeft: 8 }}>({fetchError})</span>}
          </span>
          <div className="dv-controls">
            <div className="dv-mode-tabs">
              {(['table', 'list', 'cards', 'count'] as DataViewMode[]).map(mode => (
                <button
                  key={mode}
                  className={`dv-mode-btn ${displayMode === mode ? 'active' : ''}`}
                  onClick={() => handleModeChange(mode)}
                >
                  {mode.charAt(0).toUpperCase() + mode.slice(1)}
                </button>
              ))}
            </div>
            <button
              className="dv-filter-btn"
              onClick={() => setShowFilterUI(!showFilterUI)}
            >
              Фильтры {filters.length > 0 && `(${filters.length})`}
            </button>
          </div>
        </div>

        {showFilterUI && (
          <div className="dv-filter-panel">
            <div className="dv-filter-header">
              <span>Фильтры</span>
              <button className="filter-add-btn" onClick={addFilter}>
                + Добавить фильтр
              </button>
            </div>
            {localFilters.map((f, idx) => (
              <div key={idx} className="dv-filter-row">
                <select
                  value={f.field}
                  onChange={e => updateFilter(idx, 'field', e.target.value)}
                  className="filter-select"
                >
                  {displayColumns.map(col => (
                    <option key={col} value={col}>
                      {col}
                    </option>
                  ))}
                </select>
                <select
                  value={f.operator}
                  onChange={e => updateFilter(idx, 'operator', e.target.value)}
                  className="filter-select"
                >
                  <option value="eq">равно</option>
                  <option value="neq">не равно</option>
                  <option value="contains">содержит</option>
                  <option value="gt">больше чем</option>
                  <option value="lt">меньше чем</option>
                  <option value="empty">пусто</option>
                  <option value="notEmpty">не пусто</option>
                </select>
                <input
                  type="text"
                  value={f.value}
                  onChange={e => updateFilter(idx, 'value', e.target.value)}
                  className="filter-input"
                  placeholder="Значение..."
                />
                <button
                  className="filter-remove-btn"
                  onClick={() => removeFilter(idx)}
                >
                  {'\u2715'}
                </button>
              </div>
            ))}
            <div className="dv-filter-actions">
              <button className="btn btn-primary btn-sm" onClick={applyFilters}>
                Применить фильтры
              </button>
            </div>
          </div>
        )}

        <div className="dv-body">
          {loading ? (
            <div className="dv-loading">
              <div className="loading-spinner" />
              <span>Загрузка данных...</span>
            </div>
          ) : (
            <>
              {displayMode === 'table' && renderTable()}
              {displayMode === 'list' && renderList()}
              {displayMode === 'cards' && renderCards()}
              {displayMode === 'count' && renderCount()}
            </>
          )}
        </div>

        <div className="dv-footer">
          Показано {displayData.length} из{' '}
          {filteredData.length} результатов
        </div>
      </div>
    </NodeViewWrapper>
  );
}

/* ========== TipTap Node Extension ========== */

export const DataViewNode = Node.create({
  name: 'dataView',
  group: 'block',
  atom: true,
  draggable: true,

  addAttributes() {
    return {
      sheetId: { default: '' },
      sheetName: { default: '' },
      filters: { default: '[]' },
      displayMode: { default: 'table' },
      limit: { default: 10 },
      columns: { default: '[]' },
      sortField: { default: '' },
      sortDirection: { default: 'asc' },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="data-view"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'div',
      mergeAttributes(HTMLAttributes, { 'data-type': 'data-view' }),
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(DataViewBlock);
  },
});

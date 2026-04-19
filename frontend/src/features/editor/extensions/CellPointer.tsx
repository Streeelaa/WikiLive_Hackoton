import React, { useState, useCallback } from 'react';
import { Node, mergeAttributes } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer } from '@tiptap/react';
import type { NodeViewProps } from '@tiptap/react';
import useCellWatch from '../../../shared/hooks/useCellWatch';

/* ========== Component ========== */

export default function CellPointerView({ node, selected, updateAttributes }: NodeViewProps) {
  const { sheetId, rowId, columnId, displayValue } = node.attrs as {
    sheetId: string;
    rowId: string;
    columnId: string;
    displayValue: string;
  };

  const { value, loading, error } = useCellWatch(sheetId, rowId, columnId);
  const [showTooltip, setShowTooltip] = useState(false);
  const [editing, setEditing] = useState(false);
  const [localSheetId, setLocalSheetId] = useState(sheetId);
  const [localRowId, setLocalRowId] = useState(rowId);
  const [localColumnId, setLocalColumnId] = useState(columnId);

  const isEmpty = !sheetId && !rowId && !columnId;
  const display = isEmpty
    ? displayValue || 'Ячейка'
    : loading
      ? '...'
      : error
        ? 'Ошибка'
        : value ?? displayValue;

  const handleDoubleClick = useCallback(() => {
    setEditing(true);
    setLocalSheetId(sheetId);
    setLocalRowId(rowId);
    setLocalColumnId(columnId);
  }, [sheetId, rowId, columnId]);

  const handleSave = useCallback(() => {
    updateAttributes({
      sheetId: localSheetId,
      rowId: localRowId,
      columnId: localColumnId,
    });
    setEditing(false);
  }, [localSheetId, localRowId, localColumnId, updateAttributes]);

  const handleCancel = useCallback(() => {
    setEditing(false);
    setLocalSheetId(sheetId);
    setLocalRowId(rowId);
    setLocalColumnId(columnId);
  }, [sheetId, rowId, columnId]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleSave();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        handleCancel();
      }
    },
    [handleSave, handleCancel]
  );

  if (editing) {
    return (
      <NodeViewWrapper as="span" className="cptr-wrapper">
        <span className="cptr-chip selected" contentEditable={false}>
          <span className="cptr-icon">{'\u29C9'}</span>
          <span className="cptr-edit" onKeyDown={handleKeyDown}>
            <input
              type="text"
              placeholder="sheetId (dst...)"
              value={localSheetId}
              onChange={e => setLocalSheetId(e.target.value)}
              className="cptr-input"
              autoFocus
            />
            <input
              type="text"
              placeholder="rowId (rec...)"
              value={localRowId}
              onChange={e => setLocalRowId(e.target.value)}
              className="cptr-input"
            />
            <input
              type="text"
              placeholder="columnId (fld...)"
              value={localColumnId}
              onChange={e => setLocalColumnId(e.target.value)}
              className="cptr-input"
            />
            <button className="cptr-save-btn" onClick={handleSave}>OK</button>
            <button className="cptr-cancel-btn" onClick={handleCancel}>{'\u2715'}</button>
          </span>
        </span>
      </NodeViewWrapper>
    );
  }

  return (
    <NodeViewWrapper as="span" className="cptr-wrapper">
      <span
        className={`cptr-chip ${selected ? 'selected' : ''} ${error && !isEmpty ? 'error' : ''} ${loading ? 'loading' : ''}`}
        contentEditable={false}
        onMouseEnter={() => setShowTooltip(true)}
        onMouseLeave={() => setShowTooltip(false)}
        onDoubleClick={handleDoubleClick}
      >
        <span className="cptr-icon">{'\u29C9'}</span>
        <span className="cptr-value">{String(display)}</span>
        {loading && <span className="cptr-spinner" />}

        {showTooltip && (
          <span className="cptr-tooltip">
            <span className="tooltip-row">
              Таблица: <strong>{sheetId || '—'}</strong>
            </span>
            <span className="tooltip-row">
              Строка: {rowId || '—'} / Столбец: {columnId || '—'}
            </span>
            <span className="tooltip-row" style={{ fontSize: 10, opacity: 0.7 }}>
              Двойной клик для редактирования
            </span>
            {error && <span className="tooltip-error">{error}</span>}
          </span>
        )}
      </span>
    </NodeViewWrapper>
  );
}

/* ========== TipTap Node Extension ========== */

export const CellPointerNode = Node.create({
  name: 'cellPointer',
  group: 'inline',
  inline: true,
  atom: true,

  addAttributes() {
    return {
      sheetId: { default: '' },
      rowId: { default: '' },
      columnId: { default: '' },
      displayValue: { default: '' },
    };
  },

  parseHTML() {
    return [{ tag: 'span[data-type="cell-pointer"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'span',
      mergeAttributes(HTMLAttributes, { 'data-type': 'cell-pointer' }),
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(CellPointerView);
  },
});

import React, { useState, useCallback, useRef, useEffect } from 'react';
import { Node, mergeAttributes } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer } from '@tiptap/react';
import type { NodeViewProps } from '@tiptap/react';

/* ========== Component ========== */

export default function ExpressionView({ node, updateAttributes, selected }: NodeViewProps) {
  const { expression, result, error } = node.attrs as {
    expression: string;
    result: string;
    error?: string;
  };

  const [editing, setEditing] = useState(!expression);
  const [localFormula, setLocalFormula] = useState(expression);
  const [evaluating, setEvaluating] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing && inputRef.current) {
      inputRef.current.focus();
      const len = inputRef.current.value.length;
      inputRef.current.setSelectionRange(len, len);
    }
  }, [editing]);

  const evaluate = useCallback(
    async (expr: string) => {
      if (!expr.trim()) return;
      setEvaluating(true);
      try {
        const res = await fetch('/api/v1/expressions/eval', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ expression: expr }),
        });
        if (!res.ok) throw new Error('Computation failed');
        const data = await res.json();
        updateAttributes({
          expression: expr,
          result: String(data.result ?? ''),
          error: data.error || '',
        });
      } catch {
        // Fallback: local formula evaluation with function support
        try {
          let processed = expr.trim();

          // SUM(a, b, c, ...) -> (a + b + c + ...)
          processed = processed.replace(
            /SUM\(([^)]+)\)/gi,
            (_: string, args: string) => {
              const nums = args.split(',').map((s: string) => s.trim()).filter(Boolean);
              return `(${nums.join(' + ')})`;
            }
          );

          // AVERAGE(a, b, c) -> ((a + b + c) / count)
          processed = processed.replace(
            /AVERAGE\(([^)]+)\)/gi,
            (_: string, args: string) => {
              const nums = args.split(',').map((s: string) => s.trim()).filter(Boolean);
              return `((${nums.join(' + ')}) / ${nums.length})`;
            }
          );

          // COUNT(a, b, c) -> number of arguments
          processed = processed.replace(
            /COUNT\(([^)]+)\)/gi,
            (_: string, args: string) => {
              const nums = args.split(',').map((s: string) => s.trim()).filter(Boolean);
              return String(nums.length);
            }
          );

          // MIN(a, b, c) -> Math.min(a, b, c)
          processed = processed.replace(
            /MIN\(([^)]+)\)/gi,
            (_: string, args: string) => `Math.min(${args})`
          );

          // MAX(a, b, c) -> Math.max(a, b, c)
          processed = processed.replace(
            /MAX\(([^)]+)\)/gi,
            (_: string, args: string) => `Math.max(${args})`
          );

          // IF(cond, then, else) -> (cond ? then : else)
          processed = processed.replace(
            /IF\(([^,]+),([^,]+),([^)]+)\)/gi,
            (_: string, cond: string, then_: string, else_: string) =>
              `(${cond.trim()} ? ${then_.trim()} : ${else_.trim()})`
          );

          // Safe eval: allow numbers, operators, parens, ternary, comparison, Math
          const safeExpr = processed.replace(/[^0-9+\-*/().%\s?:><=!Math.min,ax]/g, '');
          if (safeExpr.trim()) {
            const evalResult = Function(`"use strict"; return (${safeExpr})`)();
            updateAttributes({
              expression: expr,
              result: String(evalResult),
              error: '',
            });
          } else {
            updateAttributes({
              expression: expr,
              result: '',
              error: 'Invalid expression',
            });
          }
        } catch {
          updateAttributes({
            expression: expr,
            result: '',
            error: 'Computation failed',
          });
        }
      } finally {
        setEvaluating(false);
      }
    },
    [updateAttributes]
  );

  const handleSubmit = useCallback(() => {
    setEditing(false);
    evaluate(localFormula);
  }, [localFormula, evaluate]);

  const handleDoubleClick = useCallback(() => {
    setEditing(true);
    setLocalFormula(expression);
  }, [expression]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleSubmit();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        setEditing(false);
        setLocalFormula(expression);
      }
    },
    [handleSubmit, expression]
  );

  return (
    <NodeViewWrapper as="span" className="expr-wrapper">
      <span
        className={`expr-chip ${selected ? 'selected' : ''} ${error ? 'error' : ''} ${evaluating ? 'evaluating' : ''}`}
        contentEditable={false}
      >
        {editing ? (
          <span className="expr-edit">
            <span className="expr-fx">fx</span>
            <input
              ref={inputRef}
              type="text"
              className="expr-input"
              value={localFormula}
              onChange={e => setLocalFormula(e.target.value)}
              onKeyDown={handleKeyDown}
              onBlur={handleSubmit}
              placeholder="Введите формулу..."
            />
          </span>
        ) : (
          <span className="expr-display" onDoubleClick={handleDoubleClick}>
            <span className="expr-fx">fx</span>
            {evaluating ? (
              <span className="expr-evaluating">Вычисление...</span>
            ) : error ? (
              <span className="expr-error" title={error}>
                #ERR
              </span>
            ) : (
              <span className="expr-result">{result || '...'}</span>
            )}
          </span>
        )}
      </span>
    </NodeViewWrapper>
  );
}

/* ========== TipTap Node Extension ========== */

export const ExpressionNode = Node.create({
  name: 'expression',
  group: 'inline',
  inline: true,
  atom: true,

  addAttributes() {
    return {
      expression: { default: '' },
      result: { default: '' },
      error: { default: '' },
    };
  },

  parseHTML() {
    return [{ tag: 'span[data-type="expression"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'span',
      mergeAttributes(HTMLAttributes, { 'data-type': 'expression' }),
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(ExpressionView);
  },
});

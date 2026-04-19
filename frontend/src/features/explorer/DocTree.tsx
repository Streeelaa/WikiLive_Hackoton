import { useState, useEffect, useCallback } from 'react';
import type { MouseEvent as ReactMouseEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAtomValue, useSetAtom } from 'jotai';
import { activeDocIdAtom, createDocAtom } from '../../shared/atoms/documentAtoms';
import type { DocTreeNode } from '../../shared/types/models';
import s from './DocTree.module.css';

const EMPTY_DOC_CONTENT = {
  type: 'doc',
  content: [{ type: 'paragraph' }],
};

interface DocTreeEntryProps {
  node: DocTreeNode;
  level: number;
  activeDocId: string | null;
  onNavigate: (slug: string) => void;
  onCreateSibling: (node: DocTreeNode) => void;
  onCreateChild: (node: DocTreeNode) => void;
  forceExpanded?: boolean;
}

function toSlug(title: string): string {
  return title
    .trim()
    .toLowerCase()
    .replace(/[^a-zа-яё0-9]+/gi, '-')
    .replace(/^-+|-+$/g, '');
}

function DocTreeEntry({
  node,
  level,
  activeDocId,
  onNavigate,
  onCreateSibling,
  onCreateChild,
  forceExpanded = false,
}: DocTreeEntryProps) {
  const hasChildren = node.hasChildren || node.children.length > 0;
  const [expanded, setExpanded] = useState(level === 0 || forceExpanded);
  const isActive = activeDocId === node.slug || activeDocId === node.id;

  useEffect(() => {
    if (forceExpanded) {
      setExpanded(true);
    }
  }, [forceExpanded]);

  const toggleExpand = useCallback(
    (e: ReactMouseEvent) => {
      e.stopPropagation();
      if (hasChildren) {
        setExpanded((prev) => !prev);
      }
    },
    [hasChildren],
  );

  const handleCreateSibling = useCallback(
    (e: ReactMouseEvent) => {
      e.stopPropagation();
      onCreateSibling(node);
    },
    [node, onCreateSibling],
  );

  const handleCreateChild = useCallback(
    (e: ReactMouseEvent) => {
      e.stopPropagation();
      if (hasChildren && !expanded) {
        setExpanded(true);
      }
      onCreateChild(node);
    },
    [expanded, hasChildren, node, onCreateChild],
  );

  return (
    <div className={s.docTreeNode}>
      <div
        className={`${s.docTreeNodeRow} ${isActive ? s.active : ''}`}
        style={{ paddingLeft: `${12 + level * 16}px` }}
        onClick={() => onNavigate(node.slug)}
      >
        {hasChildren ? (
          <button className={s.docTreeExpandBtn} onClick={toggleExpand}>
            <span className={`${s.docTreeExpandIcon} ${expanded ? s.expanded : ''}`}>▶</span>
          </button>
        ) : (
          <span className={s.docTreeExpandSpacer} />
        )}

        <span className={s.docTreeNodeIcon}>{hasChildren ? (expanded ? '📂' : '📁') : '📄'}</span>
        <span className={s.docTreeNodeTitle}>{node.title}</span>

        <div className={s.docTreeActions}>
          <button
            className={s.docTreeActionBtn}
            onClick={handleCreateSibling}
            title="Новый файл рядом"
            aria-label="Новый файл рядом"
          >
            ＋
          </button>
          <button
            className={s.docTreeActionBtn}
            onClick={handleCreateChild}
            title="Новая ветка"
            aria-label="Новая ветка"
          >
            ↳
          </button>
        </div>
      </div>

      {expanded && node.children.length > 0 && (
        <div className={s.docTreeNodeChildren}>
          {node.children.map((child) => (
            <DocTreeEntry
              key={child.id}
              node={child}
              level={level + 1}
              activeDocId={activeDocId}
              onNavigate={onNavigate}
              onCreateSibling={onCreateSibling}
              onCreateChild={onCreateChild}
              forceExpanded={forceExpanded}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export default function DocTree() {
  const navigate = useNavigate();
  const activeDocId = useAtomValue(activeDocIdAtom);
  const createDoc = useSetAtom(createDocAtom);
  const [docTree, setDocTree] = useState<DocTreeNode[]>([]);
  const [filterText, setFilterText] = useState('');
  const [loading, setLoading] = useState(true);

  const loadTree = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/v1/docs/tree');
      if (!res.ok) {
        throw new Error(`Tree ${res.status}`);
      }

      const data = await res.json();
      setDocTree(Array.isArray(data) ? data : []);
    } catch {
      setDocTree([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTree();
  }, [loadTree]);

  const handleNavigate = useCallback(
    (slug: string) => {
      navigate(`/wiki/${slug}`);
    },
    [navigate],
  );

  const createTreeDoc = useCallback(
    async (options: { parentId: string | null; workspaceId: string; promptLabel: string }) => {
      const title = window.prompt(options.promptLabel);
      if (!title?.trim()) return;

      const doc = await createDoc({
        title: title.trim(),
        slug: toSlug(title),
        workspaceId: options.workspaceId,
        parentId: options.parentId,
        content: EMPTY_DOC_CONTENT as any,
      });

      if (doc) {
        await loadTree();
        navigate(`/wiki/${doc.slug}`);
      }
    },
    [createDoc, loadTree, navigate],
  );

  const handleCreateRootDoc = useCallback(() => {
    void createTreeDoc({
      parentId: null,
      workspaceId: 'default',
      promptLabel: 'Название нового файла:',
    });
  }, [createTreeDoc]);

  const handleCreateSibling = useCallback(
    (node: DocTreeNode) => {
      void createTreeDoc({
        parentId: node.parentId,
        workspaceId: node.workspaceId || 'default',
        promptLabel: `Новый файл рядом с "${node.title}":`,
      });
    },
    [createTreeDoc],
  );

  const handleCreateChild = useCallback(
    (node: DocTreeNode) => {
      void createTreeDoc({
        parentId: node.id,
        workspaceId: node.workspaceId || 'default',
        promptLabel: `Новая ветка от "${node.title}":`,
      });
    },
    [createTreeDoc],
  );

  const filterNodes = useCallback((nodes: DocTreeNode[], query: string): DocTreeNode[] => {
    if (!query.trim()) return nodes;

    return nodes
      .map((node) => {
        const filteredChildren = filterNodes(node.children, query);
        const matchesTitle = node.title.toLowerCase().includes(query.toLowerCase());

        if (!matchesTitle && filteredChildren.length === 0) {
          return null;
        }

        return {
          ...node,
          children: filteredChildren,
          hasChildren: filteredChildren.length > 0 || node.hasChildren,
        };
      })
      .filter((node): node is DocTreeNode => node !== null);
  }, []);

  const displayTree = filterText.trim() ? filterNodes(docTree, filterText) : docTree;

  return (
    <div className={s.docTree}>
      <div className={s.docTreeHeader}>
        <input
          type="text"
          className={s.docTreeSearch}
          placeholder="Поиск страниц..."
          value={filterText}
          onChange={(e) => setFilterText(e.target.value)}
        />
        <button
          className={s.docTreeNewBtn}
          onClick={handleCreateRootDoc}
          title="Новый файл"
        >
          +
        </button>
      </div>

      <div className={s.docTreeList}>
        {loading && <div className={s.docTreeEmpty}>Загрузка дерева...</div>}

        {!loading &&
          displayTree.map((node) => (
            <DocTreeEntry
              key={node.id}
              node={node}
              level={0}
              activeDocId={activeDocId}
              onNavigate={handleNavigate}
              onCreateSibling={handleCreateSibling}
              onCreateChild={handleCreateChild}
              forceExpanded={Boolean(filterText.trim())}
            />
          ))}

        {!loading && displayTree.length === 0 && (
          <div className={s.docTreeEmpty}>
            {filterText ? 'Страницы не найдены' : 'Пока нет документов. Создайте первый файл.'}
          </div>
        )}
      </div>
    </div>
  );
}

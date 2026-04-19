import React, { useCallback } from 'react';
import { Node, mergeAttributes } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer } from '@tiptap/react';
import type { NodeViewProps } from '@tiptap/react';
import { useNavigate } from 'react-router-dom';

/* ========== Component ========== */

export default function InternalLinkView({ node, selected }: NodeViewProps) {
  const { docId, title, slug } = node.attrs as {
    docId: string;
    title: string;
    slug: string;
  };

  const navigate = useNavigate();

  const handleClick = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      navigate(`/wiki/${slug || docId}`);
    },
    [navigate, slug, docId]
  );

  return (
    <NodeViewWrapper as="span" className="ilink-wrapper">
      <a
        href={`/wiki/${slug || docId}`}
        className={`ilink-node ${selected ? 'selected' : ''}`}
        contentEditable={false}
        onClick={handleClick}
        title={`Go to: ${title}`}
      >
        <span className="ilink-bracket">[[</span>
        <span className="ilink-text">{title || slug || docId}</span>
        <span className="ilink-bracket">]]</span>
      </a>
    </NodeViewWrapper>
  );
}

/* ========== TipTap Node Extension ========== */

export const InternalLinkNode = Node.create({
  name: 'internalLink',
  group: 'inline',
  inline: true,
  atom: true,

  addAttributes() {
    return {
      docId: { default: '' },
      title: { default: '' },
      slug: { default: '' },
    };
  },

  parseHTML() {
    return [{ tag: 'span[data-type="internal-link"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'span',
      mergeAttributes(HTMLAttributes, { 'data-type': 'internal-link' }),
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(InternalLinkView);
  },
});

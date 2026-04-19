/**
 * Annotation -- TipTap Mark extension for inline note highlights.
 *
 * Renders as a <span> with a highlight background that can be clicked
 * to navigate to the corresponding note in the sidebar.
 */

import { Mark, mergeAttributes } from '@tiptap/core';

export const AnnotationMark = Mark.create({
  name: 'annotation',

  addAttributes() {
    return {
      noteId: {
        default: null,
        parseHTML: (element: HTMLElement) => element.getAttribute('data-note-id'),
        renderHTML: (attributes: Record<string, any>) => ({
          'data-note-id': attributes.noteId,
        }),
      },
      resolved: {
        default: false,
        parseHTML: (element: HTMLElement) => element.getAttribute('data-resolved') === 'true',
        renderHTML: (attributes: Record<string, any>) => ({
          'data-resolved': String(attributes.resolved),
        }),
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'span[data-note-id]',
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    const resolved = HTMLAttributes['data-resolved'] === 'true';
    return [
      'span',
      mergeAttributes(HTMLAttributes, {
        class: `note-highlight ${resolved ? 'resolved' : ''}`,
      }),
      0,
    ];
  },
});

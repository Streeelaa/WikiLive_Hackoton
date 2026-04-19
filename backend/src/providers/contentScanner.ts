/**
 * contentScanner — walks a ProseMirror JSON document tree and
 * scans for all wiki-link references.
 *
 * A wikiLink node is expected to look like:
 *   { type: "wikiLink", attrs: { target: "page-slug-or-id", ... }, ... }
 *
 * Alternatively links may be encoded as marks on text nodes:
 *   { type: "text", text: "Page Title", marks: [{ type: "wikiLink", attrs: { target: "..." } }] }
 */

export interface ScannedLink {
  /** Target document slug or UUID. */
  target: string;
  /** Surrounding plain-text context (up to 120 chars). */
  context: string;
}

interface PMNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: PMNode[];
  text?: string;
  marks?: Array<{ type: string; attrs?: Record<string, unknown> }>;
}

/**
 * Scan all wiki links from a ProseMirror JSON document.
 */
export function scanLinks(doc: PMNode): ScannedLink[] {
  const found: ScannedLink[] = [];
  const visited = new Set<string>();

  traverse(doc, [], found, visited);

  return found;
}

// ---- internals ----

function traverse(
  node: PMNode,
  textBuffer: string[],
  found: ScannedLink[],
  visited: Set<string>,
): void {
  // Case 1: The node itself is a wikiLink
  if (node.type === 'wikiLink') {
    const dest = String(node.attrs?.target ?? '');
    if (dest && !visited.has(dest)) {
      visited.add(dest);
      const surrounding = buildSurrounding(textBuffer);
      found.push({ target: dest, context: surrounding });
    }
    return;
  }

  // Case 2: Text node with wikiLink mark
  if (node.type === 'text' && node.marks) {
    const wikiMark = node.marks.find((m) => m.type === 'wikiLink');
    if (wikiMark) {
      const dest = String(wikiMark.attrs?.target ?? node.text ?? '');
      if (dest && !visited.has(dest)) {
        visited.add(dest);
        const surrounding = buildSurrounding(textBuffer);
        found.push({ target: dest, context: surrounding });
      }
    }
    // Accumulate text regardless
    if (node.text) {
      textBuffer.push(node.text);
    }
    return;
  }

  // Accumulate plain text from text nodes (for context)
  if (node.type === 'text' && node.text) {
    textBuffer.push(node.text);
  }

  // Recurse into children
  if (node.content) {
    for (const child of node.content) {
      traverse(child, textBuffer, found, visited);
    }
  }
}

function buildSurrounding(fragments: string[]): string {
  const combined = fragments.join(' ').trim();
  if (combined.length <= 120) return combined;
  return combined.slice(combined.length - 120);
}

/**
 * Utility: scan all plain text from a ProseMirror JSON tree.
 * Useful for populating the `plain_text` column for full-text search.
 */
export function scanText(doc: PMNode): string {
  const pieces: string[] = [];
  gatherText(doc, pieces);
  return pieces.join(' ').replace(/\s+/g, ' ').trim();
}

function gatherText(node: PMNode, pieces: string[]): void {
  if (node.text) {
    pieces.push(node.text);
  }
  if (node.content) {
    for (const child of node.content) {
      gatherText(child, pieces);
    }
  }
}

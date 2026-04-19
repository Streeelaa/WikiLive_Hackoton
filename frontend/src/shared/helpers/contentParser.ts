/**
 * Content parser utilities.
 * Extracts [[internal links]], expression markup, and cell pointers from text.
 */

export interface ParsedInternalLink {
  fullMatch: string;
  target: string;
  displayText: string;
  startIndex: number;
  endIndex: number;
}

export interface ParsedExpression {
  fullMatch: string;
  expression: string;
  startIndex: number;
  endIndex: number;
}

export interface ParsedCellPointer {
  fullMatch: string;
  sheetId: string;
  rowId: string;
  columnId: string;
  startIndex: number;
  endIndex: number;
}

/**
 * Scan [[internal links]] from text.
 * Supports:
 *   [[Page Title]]
 *   [[Page Title|Display Text]]
 *   [[page-slug]]
 */
export function scanInternalLinks(text: string): ParsedInternalLink[] {
  const links: ParsedInternalLink[] = [];
  const regex = /\[\[([^\]|]+?)(?:\|([^\]]+?))?\]\]/g;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    const target = match[1].trim();
    const displayText = match[2]?.trim() || target;
    links.push({
      fullMatch: match[0],
      target,
      displayText,
      startIndex: match.index,
      endIndex: match.index + match[0].length,
    });
  }

  return links;
}

/**
 * Scan expression markup from text.
 * Supports:
 *   =SUM(table.column)
 *   =FORMULA(expression)
 *   ={{expression}}
 */
export function scanExpressions(text: string): ParsedExpression[] {
  const expressions: ParsedExpression[] = [];

  // Pattern: ={{expression}}
  const doubleBraceRegex = /=\{\{(.+?)\}\}/g;
  let match: RegExpExecArray | null;

  while ((match = doubleBraceRegex.exec(text)) !== null) {
    expressions.push({
      fullMatch: match[0],
      expression: match[1].trim(),
      startIndex: match.index,
      endIndex: match.index + match[0].length,
    });
  }

  // Pattern: =FUNC(args)
  const funcRegex = /=([A-Z_]+)\(([^)]*)\)/g;
  while ((match = funcRegex.exec(text)) !== null) {
    expressions.push({
      fullMatch: match[0],
      expression: `${match[1]}(${match[2]})`,
      startIndex: match.index,
      endIndex: match.index + match[0].length,
    });
  }

  return expressions;
}

/**
 * Scan cell pointers from text.
 * Supports:
 *   @[sheetId:rowId:columnId]
 *   @[SheetName.ColumnName.RowRef]
 */
export function scanCellPointers(text: string): ParsedCellPointer[] {
  const pointers: ParsedCellPointer[] = [];
  const regex = /@\[([^:\]]+):([^:\]]+):([^\]]+)\]/g;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    pointers.push({
      fullMatch: match[0],
      sheetId: match[1].trim(),
      rowId: match[2].trim(),
      columnId: match[3].trim(),
      startIndex: match.index,
      endIndex: match.index + match[0].length,
    });
  }

  return pointers;
}

/**
 * Convert a title to a URL-safe slug.
 */
export function titleToSlug(title: string): string {
  return title
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

/**
 * Extract all markup from a text block.
 * Returns a combined result of all parsed elements.
 */
export function parseContent(text: string) {
  return {
    links: scanInternalLinks(text),
    expressions: scanExpressions(text),
    cellPointers: scanCellPointers(text),
  };
}

/**
 * Replace internal links in text with rendered HTML.
 */
export function renderLinksToHTML(text: string): string {
  return text.replace(
    /\[\[([^\]|]+?)(?:\|([^\]]+?))?\]\]/g,
    (_match, target: string, display?: string) => {
      const slug = titleToSlug(target);
      const label = display?.trim() || target.trim();
      return `<a href="/wiki/${slug}" class="wiki-link-inline" data-wiki-target="${target.trim()}">${label}</a>`;
    }
  );
}

/**
 * Strip all markup from text, leaving plain text.
 */
export function stripMarkup(text: string): string {
  let result = text;
  // Remove internal links, keeping display text
  result = result.replace(
    /\[\[([^\]|]+?)(?:\|([^\]]+?))?\]\]/g,
    (_match, target: string, display?: string) => display?.trim() || target.trim()
  );
  // Remove expressions
  result = result.replace(/=\{\{(.+?)\}\}/g, '$1');
  result = result.replace(/=([A-Z_]+)\(([^)]*)\)/g, '$1($2)');
  // Remove cell pointers
  result = result.replace(/@\[([^:\]]+):([^:\]]+):([^\]]+)\]/g, '[$3]');
  return result;
}

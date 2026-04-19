/* ========== Doc ========== */
export interface Doc {
  id: string;
  title: string;
  slug: string;
  content: string;
  workspaceId: string;
  parentId: string | null;
  createdBy: string;
  updatedBy: string;
  createdAt: string;
  updatedAt: string;
  tags: string[];
  blueprintId: string | null;
  locked: boolean;
  version: number;
}

/* ========== CrossRef ========== */
export interface CrossRef {
  id: string;
  sourceDocId: string;
  targetDocId: string;
  targetSlug: string;
  anchorText: string;
  context: string;
}

/* ========== Network ========== */
export type NetworkNodeKind = 'doc' | 'sheet' | 'row' | 'tag';

export interface NetworkNode {
  id: string;
  label: string;
  kind: NetworkNodeKind;
  degree: number;
  meta?: Record<string, unknown>;
  x?: number;
  y?: number;
  fx?: number | null;
  fy?: number | null;
  vx?: number;
  vy?: number;
}

export type NetworkEdgeKind = 'internal-link' | 'sheet-ref' | 'tag' | 'embed';

export interface NetworkEdge {
  id: string;
  source: string | NetworkNode;
  target: string | NetworkNode;
  kind: NetworkEdgeKind;
  weight: number;
}

/* ========== Blueprint (template) ========== */
export interface Blueprint {
  id: string;
  name: string;
  description: string;
  content: string;
  icon: string;
  workspaceId: string | null;
  variables: BlueprintVariable[];
}

export interface BlueprintVariable {
  key: string;
  label: string;
  type: 'text' | 'number' | 'date' | 'select' | 'multi-select';
  defaultValue?: string;
  options?: string[];
}

/* ========== Presence ========== */
export interface Participant {
  id: string;
  name: string;
  color: string;
  avatarUrl?: string;
  cursor?: { anchor: number; head: number };
  lastSeen: number;
  docId: string;
}

/* ========== Expressions & Cell Pointers ========== */
export interface ExpressionResult {
  expressionId: string;
  formula: string;
  output: string | number | boolean | null;
  error?: string;
  evaluatedAt: string;
}

export interface CellPointerData {
  sheetId: string;
  sheetName: string;
  rowId: string;
  columnId: string;
  columnName: string;
  value: unknown;
  displayValue: string;
  columnType: string;
}

/* ========== Search ========== */
export interface SearchHit {
  id: string;
  title: string;
  slug: string;
  snippet: string;
  highlights: string[];
  score: number;
  kind: 'doc' | 'sheet' | 'row';
  updatedAt: string;
}

/* ========== Refs (backlinks) ========== */
export interface RefItem {
  sourceDocId: string;
  sourceTitle: string;
  sourceSlug: string;
  context: string;
  refId: string;
  createdAt: string;
}

/* ========== Workspace ========== */
export interface Workspace {
  id: string;
  name: string;
  icon: string;
  description: string;
}

/* ========== Doc tree ========== */
export interface DocTreeNode {
  id: string;
  title: string;
  slug: string;
  parentId: string | null;
  workspaceId: string;
  children: DocTreeNode[];
  hasChildren: boolean;
}

/* ========== Activity ========== */
export interface ActivityEntry {
  id: string;
  docId: string;
  docTitle: string;
  docSlug: string;
  userId: string;
  userName: string;
  action: 'created' | 'updated' | 'deleted' | 'renamed';
  summary: string;
  timestamp: string;
}

/* ========== Command palette ========== */
export interface CommandEntry {
  id: string;
  label: string;
  description: string;
  icon: string;
  category: string;
  action: () => void;
}

/* ========== Data View (query) ========== */
export type DataViewMode = 'table' | 'list' | 'cards' | 'count';

export interface DataViewFilter {
  field: string;
  operator: 'eq' | 'neq' | 'contains' | 'gt' | 'lt' | 'gte' | 'lte' | 'in' | 'empty' | 'notEmpty';
  value: string;
}

export interface DataViewConfig {
  sheetId: string;
  sheetName: string;
  filters: DataViewFilter[];
  sortColumn?: string;
  sortDir?: 'asc' | 'desc';
  mode: DataViewMode;
  limit: number;
  columns: string[];
}

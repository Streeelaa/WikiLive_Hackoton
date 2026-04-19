/**
 * expressionEngine — lightweight formula DAG engine.
 *
 * Supports:
 *   SUM(values...), AVERAGE(values...), COUNT(values...),
 *   IF(condition, then, else),
 *   LINKED_COUNT(docId)  — # of backlinks,
 *   ROLLUP(tableId, fieldId, fn)
 *
 * The resolver works on a simple expression AST and topologically sorts
 * dependencies before resolution to handle inter-cell references.
 */

// ---- Types ----

export interface ExpressionContext {
  /** Resolve a cell reference: tables.<tableId>.<recordId>.<fieldId> */
  getCellValue?: (tableId: string, recordId: string, fieldId: string) => Promise<unknown>;
  /** Count backlinks for a document. */
  getLinkedCount?: (docId: string) => Promise<number>;
  /** Rollup: aggregate a field across all records of a table. */
  getRollup?: (tableId: string, fieldId: string, fn: string) => Promise<number>;
}

export type ExpressionResult = number | string | boolean | null;

// ---- DAG helpers ----

interface DagEntry {
  id: string;
  expression: string;
  deps: string[];          // ids of entries this one depends on
  result?: ExpressionResult;
}

/**
 * Topological sort (Kahn's algorithm) of DAG entries.
 * Returns entry ids in evaluation order.
 * Throws on cycles.
 */
export function topologicalOrder(entries: DagEntry[]): string[] {
  const adjacency = new Map<string, string[]>();    // id -> deps
  const incoming = new Map<string, number>();
  const lookup = new Map<string, DagEntry>();

  for (const entry of entries) {
    lookup.set(entry.id, entry);
    adjacency.set(entry.id, entry.deps);
    incoming.set(entry.id, entry.deps.length);
  }

  const ready: string[] = [];
  for (const [entryId, deg] of incoming) {
    if (deg === 0) ready.push(entryId);
  }

  const sequence: string[] = [];
  while (ready.length > 0) {
    const entryId = ready.shift()!;
    sequence.push(entryId);

    for (const entry of entries) {
      if (entry.deps.includes(entryId)) {
        const updated = (incoming.get(entry.id) ?? 1) - 1;
        incoming.set(entry.id, updated);
        if (updated === 0) ready.push(entry.id);
      }
    }
  }

  if (sequence.length !== entries.length) {
    throw new Error('Cycle detected in formula dependency graph');
  }

  return sequence;
}

// ---- Lexer (tokeniser) ----

type Lexeme =
  | { type: 'number'; value: number }
  | { type: 'string'; value: string }
  | { type: 'bool'; value: boolean }
  | { type: 'ident'; value: string }
  | { type: 'lparen' }
  | { type: 'rparen' }
  | { type: 'comma' }
  | { type: 'op'; value: string };

function lexify(raw: string): Lexeme[] {
  const lexemes: Lexeme[] = [];
  let cursor = 0;
  const src = raw.trim();

  while (cursor < src.length) {
    const ch = src[cursor];

    // Whitespace
    if (/\s/.test(ch)) { cursor++; continue; }

    // Number
    if (/[0-9]/.test(ch) || (ch === '-' && cursor + 1 < src.length && /[0-9]/.test(src[cursor + 1]) && (lexemes.length === 0 || lexemes[lexemes.length - 1].type === 'lparen' || lexemes[lexemes.length - 1].type === 'comma' || lexemes[lexemes.length - 1].type === 'op'))) {
      let digits = '';
      if (ch === '-') { digits += '-'; cursor++; }
      while (cursor < src.length && /[0-9.]/.test(src[cursor])) { digits += src[cursor]; cursor++; }
      lexemes.push({ type: 'number', value: Number(digits) });
      continue;
    }

    // String literal
    if (ch === '"' || ch === "'") {
      const delimiter = ch;
      cursor++;
      let accumulated = '';
      while (cursor < src.length && src[cursor] !== delimiter) { accumulated += src[cursor]; cursor++; }
      cursor++; // closing delimiter
      lexemes.push({ type: 'string', value: accumulated });
      continue;
    }

    // Parentheses, comma
    if (ch === '(') { lexemes.push({ type: 'lparen' }); cursor++; continue; }
    if (ch === ')') { lexemes.push({ type: 'rparen' }); cursor++; continue; }
    if (ch === ',') { lexemes.push({ type: 'comma' }); cursor++; continue; }

    // Operators
    if ('+-*/><=!'.includes(ch)) {
      let symbol = ch;
      cursor++;
      if (cursor < src.length && (src[cursor] === '=' || (ch === '!' && src[cursor] === '='))) {
        symbol += src[cursor]; cursor++;
      }
      lexemes.push({ type: 'op', value: symbol });
      continue;
    }

    // Identifier (function name, TRUE, FALSE, cell ref with dots)
    if (/[a-zA-Z_]/.test(ch)) {
      let word = '';
      while (cursor < src.length && /[a-zA-Z0-9_.:-]/.test(src[cursor])) { word += src[cursor]; cursor++; }
      if (word.toUpperCase() === 'TRUE') {
        lexemes.push({ type: 'bool', value: true });
      } else if (word.toUpperCase() === 'FALSE') {
        lexemes.push({ type: 'bool', value: false });
      } else {
        lexemes.push({ type: 'ident', value: word });
      }
      continue;
    }

    // Skip unknown chars
    cursor++;
  }

  return lexemes;
}

// ---- AST ----

type ASTNode =
  | { kind: 'literal'; value: number | string | boolean }
  | { kind: 'ref'; path: string }
  | { kind: 'call'; fn: string; args: ASTNode[] }
  | { kind: 'binop'; op: string; left: ASTNode; right: ASTNode };

function buildAST(lexemes: Lexeme[]): ASTNode {
  let pos = 0;

  function peek(): Lexeme | undefined { return lexemes[pos]; }
  function advance(): Lexeme { return lexemes[pos++]; }

  function parseExpression(): ASTNode {
    let left = parseAtom();

    while (peek()?.type === 'op') {
      const operator = (advance() as { type: 'op'; value: string }).value;
      const right = parseAtom();
      left = { kind: 'binop', op: operator, left, right };
    }

    return left;
  }

  function parseAtom(): ASTNode {
    const tok = peek();
    if (!tok) throw new Error('Unexpected end of expression');

    if (tok.type === 'number') { advance(); return { kind: 'literal', value: tok.value }; }
    if (tok.type === 'string') { advance(); return { kind: 'literal', value: tok.value }; }
    if (tok.type === 'bool')   { advance(); return { kind: 'literal', value: tok.value }; }

    if (tok.type === 'lparen') {
      advance();
      const inner = parseExpression();
      if (peek()?.type === 'rparen') advance();
      return inner;
    }

    if (tok.type === 'ident') {
      advance();
      // Function call?
      if (peek()?.type === 'lparen') {
        advance(); // consume '('
        const params: ASTNode[] = [];
        while (peek() && peek()!.type !== 'rparen') {
          params.push(parseExpression());
          if (peek()?.type === 'comma') advance();
        }
        if (peek()?.type === 'rparen') advance();
        return { kind: 'call', fn: tok.value.toUpperCase(), args: params };
      }
      // Otherwise it's a reference (e.g. tables.xxx.yyy.zzz)
      return { kind: 'ref', path: tok.value };
    }

    throw new Error(`Unexpected token: ${JSON.stringify(tok)}`);
  }

  const tree = parseExpression();
  return tree;
}

// ---- Evaluator ----

async function computeNode(node: ASTNode, ctx: ExpressionContext): Promise<ExpressionResult> {
  switch (node.kind) {
    case 'literal':
      return node.value;

    case 'ref': {
      // Format: tables.<tableId>.<recordId>.<fieldId>
      const segments = node.path.split('.');
      if (segments.length === 4 && segments[0] === 'tables' && ctx.getCellValue) {
        const val = await ctx.getCellValue(segments[1], segments[2], segments[3]);
        return val as ExpressionResult;
      }
      return null;
    }

    case 'binop': {
      const lhs = await computeNode(node.left, ctx);
      const rhs = await computeNode(node.right, ctx);
      return computeBinop(node.op, lhs, rhs);
    }

    case 'call':
      return computeCall(node.fn, node.args, ctx);
  }
}

function computeBinop(op: string, lhs: ExpressionResult, rhs: ExpressionResult): ExpressionResult {
  const a = Number(lhs);
  const b = Number(rhs);
  switch (op) {
    case '+':  return a + b;
    case '-':  return a - b;
    case '*':  return a * b;
    case '/':  return b === 0 ? null : a / b;
    case '>':  return a > b;
    case '<':  return a < b;
    case '>=': return a >= b;
    case '<=': return a <= b;
    case '==': return lhs === rhs;
    case '!=': return lhs !== rhs;
    default: return null;
  }
}

async function computeCall(fn: string, args: ASTNode[], ctx: ExpressionContext): Promise<ExpressionResult> {
  switch (fn) {
    case 'SUM': {
      const nums = await gatherNumericArgs(args, ctx);
      return nums.reduce((acc, v) => acc + v, 0);
    }
    case 'AVERAGE': {
      const nums = await gatherNumericArgs(args, ctx);
      return nums.length === 0 ? 0 : nums.reduce((acc, v) => acc + v, 0) / nums.length;
    }
    case 'COUNT': {
      const vals = await Promise.all(args.map((a) => computeNode(a, ctx)));
      return vals.filter((v) => v !== null && v !== undefined).length;
    }
    case 'IF': {
      if (args.length < 3) throw new Error('IF requires 3 arguments: IF(cond, then, else)');
      const condition = await computeNode(args[0], ctx);
      return condition ? computeNode(args[1], ctx) : computeNode(args[2], ctx);
    }
    case 'LINKED_COUNT': {
      if (args.length < 1) throw new Error('LINKED_COUNT requires 1 argument (docId)');
      const docId = await computeNode(args[0], ctx);
      if (ctx.getLinkedCount) return ctx.getLinkedCount(String(docId));
      return 0;
    }
    case 'ROLLUP': {
      if (args.length < 3) throw new Error('ROLLUP requires 3 arguments (tableId, fieldId, fn)');
      const tblId = await computeNode(args[0], ctx);
      const fldId = await computeNode(args[1], ctx);
      const rollupFn = await computeNode(args[2], ctx);
      if (ctx.getRollup) return ctx.getRollup(String(tblId), String(fldId), String(rollupFn));
      return 0;
    }
    default:
      throw new Error(`Unknown function: ${fn}`);
  }
}

async function gatherNumericArgs(args: ASTNode[], ctx: ExpressionContext): Promise<number[]> {
  const outcomes = await Promise.all(args.map((a) => computeNode(a, ctx)));
  return outcomes.map((v) => Number(v)).filter((n) => !Number.isNaN(n));
}

// ---- Public API ----

/**
 * Resolve a formula expression string with the given context.
 */
export async function resolve(
  expression: string,
  context: ExpressionContext = {},
): Promise<ExpressionResult> {
  const lexemes = lexify(expression);
  const tree = buildAST(lexemes);
  return computeNode(tree, context);
}

/**
 * Batch-resolve a DAG of formula cells.
 * Each cell has { id, expression, deps }.
 * Returns a map of id -> result.
 */
export async function resolveDAG(
  cells: Array<{ id: string; expression: string; deps: string[] }>,
  context: ExpressionContext = {},
): Promise<Map<string, ExpressionResult>> {
  const dagEntries: DagEntry[] = cells.map((c) => ({ ...c }));
  const sequence = topologicalOrder(dagEntries);
  const outcomes = new Map<string, ExpressionResult>();

  for (const entryId of sequence) {
    const cell = dagEntries.find((e) => e.id === entryId)!;
    const outcome = await resolve(cell.expression, context);
    outcomes.set(entryId, outcome);
  }

  return outcomes;
}

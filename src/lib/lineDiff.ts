/** Changed-line markers: which lines of the editor differ from the last
 *  commit, grouped the way a gutter shows them. */

export type HunkKind = 'add' | 'mod' | 'del'

export interface LineHunk {
  kind: HunkKind
  /** First line of the hunk in the current text, 1-based. For 'del' it is the
   *  line the removed text stood above (the last line when `atEnd`). */
  start: number
  /** Last line in the current text, inclusive; equals `start` for 'del'. */
  end: number
  /** 'del' at the very end of the text: the removed lines followed `start`. */
  atEnd: boolean
  /** The committed lines this hunk replaced or removed; empty for 'add'. */
  oldLines: string[]
}

export interface LineDiff {
  hunks: LineHunk[]
  /** Lines added and removed, counted like `git diff --numstat`. */
  added: number
  removed: number
}

/** Larger middles are not compared line by line; the whole middle counts as
 *  one changed block, which keeps a huge rewrite from stalling the editor. */
const MAX_CELLS = 2_000_000

export function splitLines(text: string): string[] {
  return text.split(/\r\n|\r|\n/)
}

export function diffLines(oldText: string, newText: string): LineDiff {
  const a = splitLines(oldText)
  const b = splitLines(newText)
  // An empty base is a new file: every line is added.
  if (oldText === '') {
    return newText === '' ? { hunks: [], added: 0, removed: 0 } : group([{ op: 'ins', count: b.length }], [], b.length)
  }

  let prefix = 0
  while (prefix < a.length && prefix < b.length && a[prefix] === b[prefix]) prefix++
  let suffix = 0
  while (
    suffix < a.length - prefix && suffix < b.length - prefix &&
    a[a.length - 1 - suffix] === b[b.length - 1 - suffix]
  ) suffix++

  const midA = a.slice(prefix, a.length - suffix)
  const midB = b.slice(prefix, b.length - suffix)
  const ops: Op[] = []
  if (prefix) ops.push({ op: 'eq', count: prefix })
  ops.push(...middleOps(midA, midB))
  if (suffix) ops.push({ op: 'eq', count: suffix })
  return group(ops, a, b.length)
}

interface Op { op: 'eq' | 'ins' | 'del'; count: number }

function middleOps(a: string[], b: string[]): Op[] {
  if (!a.length && !b.length) return []
  if (!a.length) return [{ op: 'ins', count: b.length }]
  if (!b.length) return [{ op: 'del', count: a.length }]
  if (a.length * b.length > MAX_CELLS) return [{ op: 'del', count: a.length }, { op: 'ins', count: b.length }]
  // Longest common subsequence, table read back from the start.
  const width = b.length + 1
  const table = new Uint32Array((a.length + 1) * width)
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      table[i * width + j] = a[i] === b[j]
        ? table[(i + 1) * width + j + 1] + 1
        : Math.max(table[(i + 1) * width + j], table[i * width + j + 1])
    }
  }
  const ops: Op[] = []
  const push = (op: Op['op']): void => {
    const last = ops[ops.length - 1]
    if (last?.op === op) last.count++
    else ops.push({ op, count: 1 })
  }
  let i = 0
  let j = 0
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { push('eq'); i++; j++ }
    else if (table[(i + 1) * width + j] >= table[i * width + j + 1]) { push('del'); i++ }
    else { push('ins'); j++ }
  }
  while (i < a.length) { push('del'); i++ }
  while (j < b.length) { push('ins'); j++ }
  return ops
}

function group(ops: Op[], a: string[], newLength: number): LineDiff {
  const hunks: LineHunk[] = []
  let added = 0
  let removed = 0
  let oldIndex = 0
  let newIndex = 0
  let k = 0
  while (k < ops.length) {
    if (ops[k].op === 'eq') {
      oldIndex += ops[k].count
      newIndex += ops[k].count
      k++
      continue
    }
    let deleted = 0
    let inserted = 0
    while (k < ops.length && ops[k].op !== 'eq') {
      if (ops[k].op === 'del') deleted += ops[k].count
      else inserted += ops[k].count
      k++
    }
    const oldLines = a.slice(oldIndex, oldIndex + deleted)
    if (inserted) {
      hunks.push({ kind: deleted ? 'mod' : 'add', start: newIndex + 1, end: newIndex + inserted, atEnd: false, oldLines })
    } else {
      const atEnd = newIndex >= newLength
      const line = atEnd ? Math.max(1, newLength) : newIndex + 1
      hunks.push({ kind: 'del', start: line, end: line, atEnd, oldLines })
    }
    added += inserted
    removed += deleted
    oldIndex += deleted
    newIndex += inserted
  }
  return { hunks, added, removed }
}

/** The hunk a click on `line` of the gutter belongs to. */
export function hunkAtLine(hunks: readonly LineHunk[], line: number): LineHunk | null {
  return hunks.find((hunk) => line >= hunk.start && line <= hunk.end) ?? null
}

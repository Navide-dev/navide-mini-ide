import { describe, expect, it } from 'vitest'
import { diffLines, hunkAtLine } from '../lineDiff'

const text = (...lines: string[]): string => lines.join('\n')

describe('diffLines', () => {
  it('finds nothing in an unchanged file', () => {
    expect(diffLines(text('a', 'b'), text('a', 'b'))).toEqual({ hunks: [], added: 0, removed: 0 })
  })

  it('tells added, modified and removed lines apart and counts like git', () => {
    const before = text('export function title(t) {', '  return t.trim()', '}')
    const after = text('export function title(t) {', '  const s = t.trim()', '  if (!s) return ""', '  return s.slice(0, 60)', '}')
    const diff = diffLines(before, after)
    expect(diff.added).toBe(3)
    expect(diff.removed).toBe(1)
    expect(diff.hunks).toEqual([
      { kind: 'mod', start: 2, end: 4, atEnd: false, oldLines: ['  return t.trim()'] },
    ])
  })

  it('marks a pure insertion as added and a pure removal on the line below it', () => {
    expect(diffLines(text('a', 'c'), text('a', 'b', 'c')).hunks).toEqual([
      { kind: 'add', start: 2, end: 2, atEnd: false, oldLines: [] },
    ])
    expect(diffLines(text('a', 'b', 'c'), text('a', 'c')).hunks).toEqual([
      { kind: 'del', start: 2, end: 2, atEnd: false, oldLines: ['b'] },
    ])
  })

  it('puts a removal at the end of the file on the last line', () => {
    expect(diffLines(text('a', 'b', 'c'), text('a')).hunks).toEqual([
      { kind: 'del', start: 1, end: 1, atEnd: true, oldLines: ['b', 'c'] },
    ])
  })

  it('treats a file Git does not have yet as all added', () => {
    expect(diffLines('', text('x', 'y'))).toMatchObject({ added: 2, removed: 0, hunks: [{ kind: 'add', start: 1, end: 2 }] })
    expect(diffLines('', '')).toEqual({ hunks: [], added: 0, removed: 0 })
  })

  it('keeps separate hunks apart and ignores CRLF against LF', () => {
    const diff = diffLines(text('a', 'b', 'c', 'd', 'e'), 'a\r\nB\r\nc\r\nd\r\nE')
    expect(diff.hunks.map((hunk) => [hunk.kind, hunk.start, hunk.end])).toEqual([['mod', 2, 2], ['mod', 5, 5]])
  })

  it('does not stall on a huge rewrite', () => {
    const before = Array.from({ length: 3000 }, (_, i) => `old ${i}`).join('\n')
    const after = Array.from({ length: 3000 }, (_, i) => `new ${i}`).join('\n')
    const diff = diffLines(before, after)
    expect(diff).toMatchObject({ added: 3000, removed: 3000 })
    expect(diff.hunks).toHaveLength(1)
  })

  it('finds the hunk under a gutter click', () => {
    const { hunks } = diffLines(text('a', 'b', 'c'), text('a', 'x', 'y', 'c'))
    expect(hunkAtLine(hunks, 3)?.kind).toBe('mod')
    expect(hunkAtLine(hunks, 1)).toBeNull()
  })
})

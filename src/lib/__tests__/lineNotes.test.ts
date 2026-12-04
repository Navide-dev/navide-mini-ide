import { describe, expect, it } from 'vitest'
import { buildNotesPrompt, cleanLine, cleanNoteText, MAX_PROMPT_LINES, type LineNote } from '../lineNotes'

const strings = {
  lead: 'Please change the code as these notes ask:',
  where: (path: string, line: number) => `${path} line ${line}`,
}
const note = (overrides: Partial<LineNote> = {}): LineNote => ({
  id: 'n1', path: 'src/app.js', line: 3, lineText: '  if (!s) return "Write a title"', text: 'Blank titles count too.', ...overrides,
})

// The rules aiCli.dispatch applies before it shows the dialog.
function hostAccepts(prompt: string): boolean {
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u2028\u2029]/.test(prompt)) return false
  if (/\n[ \t]*\n[ \t]*\n/.test(prompt)) return false
  if (/[^\S \t\n]/u.test(prompt)) return false
  if (/[\p{Cf}\p{Default_Ignorable_Code_Point}]|(?:^|[ \t\n])\p{M}/u.test(prompt)) return false
  if (/^[!/]/.test(prompt.trimStart())) return false
  if ((prompt.match(/[ \t]+/g) ?? []).some((gap) => gap.length > 8)) return false
  return prompt.length <= 4000 && prompt.split('\n').length <= 40
}

describe('line notes prompt', () => {
  it('carries the file, line, that line and the note', () => {
    const prompt = buildNotesPrompt([note()], strings)
    expect(prompt).toBe([
      'Please change the code as these notes ask:',
      '',
      '1. src/app.js line 3',
      '   `if (!s) return "Write a title"`',
      '   Blank titles count too.',
    ].join('\n'))
    expect(hostAccepts(prompt!)).toBe(true)
  })

  it('makes text the Host would refuse plain', () => {
    const prompt = buildNotesPrompt([note({
      lineText: '\t\t\t\tconst x = 1\u200b //\u001b[31m red',
      text: '/model opus\n\n\n\nkeep\u00a0this\u202e\n   \u0301x',
    })], strings)!
    expect(hostAccepts(prompt)).toBe(true)
    expect(prompt).toContain('`const x = 1 //[31m red`')
    expect(prompt).toContain('   /model opus\n\n   keep this\n   x')
  })

  it('keeps one blank line at most inside a note', () => {
    expect(cleanNoteText('a\n\n\n\nb\n\n')).toEqual(['a', '', 'b'])
    expect(cleanLine('  a   b  ')).toBe('a b')
  })

  it('answers null when the notes do not fit one message', () => {
    const many = Array.from({ length: MAX_PROMPT_LINES }, (_, i) => note({ id: `n${i}`, line: i + 1 }))
    expect(buildNotesPrompt(many, strings)).toBeNull()
    expect(buildNotesPrompt([note({ text: 'x'.repeat(4100) })], strings)).toBeNull()
  })
})

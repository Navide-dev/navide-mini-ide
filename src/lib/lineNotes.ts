/** Line notes: what the user wrote next to a line, and the text that carries
 *  them to an agent pane. */

export interface LineNote {
  id: string
  /** Workspace-relative path, as the tab shows it. */
  path: string
  line: number
  /** The line's text when the note was written. */
  lineText: string
  text: string
}

/** The Host refuses a dispatch past these; the same text also goes to the
 *  window's own AI pane, so one limit fits both. */
export const MAX_PROMPT_CHARS = 4000
export const MAX_PROMPT_LINES = 40
const MAX_CODE_CHARS = 160

// The Host types the text into a terminal and shows it in full first: only
// visible text, single spaces and line breaks may pass (see aiCli.dispatch).
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u2028\u2029]/gu
const INVISIBLE = /[\p{Cf}\p{Default_Ignorable_Code_Point}\u2800\u{1D159}\p{Cn}]/gu
const OTHER_SPACE = /[^\S\n]+/gu

/** One line of plain text: no control or invisible characters, no runs of
 *  spaces, no leading combining mark. */
export function cleanLine(text: string): string {
  return text
    .replace(/\r\n?|\n/g, ' ')
    .replace(CONTROL, '')
    .replace(INVISIBLE, '')
    .replace(OTHER_SPACE, ' ')
    .replace(/(^|\s)\p{M}+/gu, '$1')
    .trim()
}

/** A note keeps its own line breaks, never two blank lines in a row. */
export function cleanNoteText(text: string): string[] {
  const lines = text.split(/\r\n?|\n/).map(cleanLine)
  const out: string[] = []
  for (const line of lines) {
    if (!line && (!out.length || !out[out.length - 1])) continue
    out.push(line)
  }
  while (out.length && !out[out.length - 1]) out.pop()
  return out
}

export interface PromptStrings {
  /** First line, e.g. "Please make these changes in the code:". */
  lead: string
  /** "{path} line {line}" heading of one note. */
  where: (path: string, line: number) => string
}

/** The message an agent receives: a lead line, then each note with its file,
 *  line and that line's code. Null when the notes do not fit one message. */
export function buildNotesPrompt(notes: readonly LineNote[], strings: PromptStrings): string | null {
  const lines: string[] = [cleanLine(strings.lead)]
  notes.forEach((note, index) => {
    lines.push('')
    lines.push(`${index + 1}. ${cleanLine(strings.where(note.path, note.line))}`)
    const code = cleanLine(note.lineText)
    if (code) lines.push(`   \`${code.length > MAX_CODE_CHARS ? `${code.slice(0, MAX_CODE_CHARS)}…` : code}\``)
    for (const textLine of cleanNoteText(note.text)) lines.push(textLine ? `   ${textLine}` : '')
  })
  const prompt = lines.join('\n')
  if (prompt.length > MAX_PROMPT_CHARS || lines.length > MAX_PROMPT_LINES) return null
  return prompt
}

/** Gutter additions to the shared text editor: changed-line bars against the
 *  last commit, and the "+" that starts a line note. The shared EditorPane
 *  owns its Monaco editor; this package bundles the same monaco-editor module,
 *  so it finds that editor by where it sits in the page and adds its own
 *  decorations next to the pane's. */
import type * as Monaco from 'monaco-editor'
import { diffLines, hunkAtLine, type LineHunk } from '../lib/lineDiff'
import './editorExtras.css'

export interface ExtrasFile {
  /** Tab key: one per open file. */
  key: string
  relPath: string
  name: string
}

export interface ExtrasHost {
  /** The committed text of the file; '' for a file Git does not have yet,
   *  null when there is nothing to compare with (no repository, no access). */
  loadBase(file: ExtrasFile): Promise<string | null>
  onStats(key: string, stats: { added: number; removed: number } | null): void
  onPeek(request: { key: string; hunk: LineHunk; x: number; y: number }): void
  onCompose(request: { key: string; line: number; lineText: string; x: number; y: number }): void
  /** Lines of this file that carry a note. */
  noteLines(key: string): Array<{ id: string; line: number }>
}

type MonacoApi = typeof Monaco

const RECOMPUTE_MS = 250
const PEEK_MARGIN = 4

class Attachment {
  private base: string | null = null
  private hunks: LineHunk[] = []
  private timer: ReturnType<typeof setTimeout> | undefined
  private readonly changes: Monaco.editor.IEditorDecorationsCollection
  private readonly notes: Monaco.editor.IEditorDecorationsCollection
  private readonly hover: Monaco.editor.IEditorDecorationsCollection
  private noteIds = new Map<string, string>()
  private hoverLine = 0
  private readonly disposables: Monaco.IDisposable[] = []

  constructor(
    private readonly monaco: MonacoApi,
    readonly editor: Monaco.editor.ICodeEditor,
    public file: ExtrasFile,
    private readonly host: ExtrasHost,
    private readonly onGone: () => void,
  ) {
    this.changes = editor.createDecorationsCollection([])
    this.notes = editor.createDecorationsCollection([])
    this.hover = editor.createDecorationsCollection([])
    this.disposables.push(
      editor.onDidChangeModelContent(() => this.schedule()),
      editor.onDidChangeModel(() => { void this.reloadBase() }),
      editor.onMouseMove((event) => this.onMouseMove(event)),
      editor.onMouseLeave(() => this.setHover(0)),
      editor.onMouseDown((event) => this.onMouseDown(event)),
      editor.onDidDispose(() => this.dispose()),
    )
    void this.reloadBase()
    this.renderNotes()
  }

  async reloadBase(): Promise<void> {
    const file = this.file
    const base = await this.host.loadBase(file).catch(() => null)
    if (file !== this.file) return
    this.base = base
    this.recompute()
  }

  private schedule(): void {
    clearTimeout(this.timer)
    this.timer = setTimeout(() => this.recompute(), RECOMPUTE_MS)
  }

  private recompute(): void {
    const model = this.editor.getModel()
    if (!model || this.base === null) {
      this.hunks = []
      this.changes.clear()
      this.host.onStats(this.file.key, null)
      return
    }
    const diff = diffLines(this.base, model.getValue())
    this.hunks = diff.hunks
    this.changes.set(diff.hunks.map((hunk) => ({
      range: new this.monaco.Range(hunk.start, 1, hunk.end, 1),
      options: {
        isWholeLine: true,
        linesDecorationsClassName: `mi-chg mi-chg-${hunk.kind}${hunk.atEnd ? ' mi-chg-del-end' : ''}`,
        overviewRuler: {
          color: hunk.kind === 'add' ? '#3fb950' : hunk.kind === 'mod' ? '#58a6ff' : '#f85149',
          position: this.monaco.editor.OverviewRulerLane.Left,
        },
      },
    })))
    this.host.onStats(this.file.key, { added: diff.added, removed: diff.removed })
  }

  renderNotes(): void {
    const lines = this.host.noteLines(this.file.key)
    const ids = this.notes.set(lines.map(({ line }) => ({
      range: new this.monaco.Range(line, 1, line, 1),
      options: {
        glyphMarginClassName: 'mi-note-mark',
        stickiness: this.monaco.editor.TrackedRangeStickiness.NeverGrowsWhenTypingAtEdges,
      },
    })))
    this.noteIds = new Map(lines.map(({ id }, index) => [id, ids[index]]))
  }

  /** Where a note's line is now, after edits above it. */
  noteLine(noteId: string): number | null {
    const id = this.noteIds.get(noteId)
    const range = id ? this.editor.getModel()?.getDecorationRange(id) : null
    return range ? range.startLineNumber : null
  }

  revert(hunk: LineHunk): void {
    const model = this.editor.getModel()
    if (!model) return
    const eol = model.getEOL()
    const old = hunk.oldLines.join(eol)
    const lastLine = model.getLineCount()
    let range: Monaco.Range
    let text: string
    if (hunk.kind === 'del') {
      if (hunk.atEnd) {
        range = new this.monaco.Range(lastLine, model.getLineMaxColumn(lastLine), lastLine, model.getLineMaxColumn(lastLine))
        text = eol + old
      } else {
        range = new this.monaco.Range(hunk.start, 1, hunk.start, 1)
        text = old + eol
      }
    } else if (hunk.kind === 'mod') {
      range = new this.monaco.Range(hunk.start, 1, hunk.end, model.getLineMaxColumn(hunk.end))
      text = old
    } else if (hunk.end < lastLine) {
      range = new this.monaco.Range(hunk.start, 1, hunk.end + 1, 1)
      text = ''
    } else if (hunk.start > 1) {
      range = new this.monaco.Range(hunk.start - 1, model.getLineMaxColumn(hunk.start - 1), hunk.end, model.getLineMaxColumn(hunk.end))
      text = ''
    } else {
      range = new this.monaco.Range(1, 1, lastLine, model.getLineMaxColumn(lastLine))
      text = ''
    }
    this.editor.pushUndoStop()
    this.editor.executeEdits('mini-ide-revert-change', [{ range, text, forceMoveMarkers: true }])
    this.editor.pushUndoStop()
  }

  private gutterLine(event: Monaco.editor.IEditorMouseEvent): number {
    const type = event.target.type
    const gutter = type === this.monaco.editor.MouseTargetType.GUTTER_GLYPH_MARGIN ||
      type === this.monaco.editor.MouseTargetType.GUTTER_LINE_NUMBERS ||
      type === this.monaco.editor.MouseTargetType.GUTTER_LINE_DECORATIONS
    return gutter ? event.target.position?.lineNumber ?? 0 : 0
  }

  private onMouseMove(event: Monaco.editor.IEditorMouseEvent): void {
    this.setHover(this.gutterLine(event))
  }

  private setHover(line: number): void {
    if (line === this.hoverLine) return
    this.hoverLine = line
    this.hover.set(line ? [{ range: new this.monaco.Range(line, 1, line, 1), options: { glyphMarginClassName: 'mi-note-plus' } }] : [])
  }

  private onMouseDown(event: Monaco.editor.IEditorMouseEvent): void {
    if (!event.event.leftButton) return
    const line = event.target.position?.lineNumber ?? 0
    if (!line) return
    const { x, y } = this.belowLine(line)
    if (event.target.type === this.monaco.editor.MouseTargetType.GUTTER_LINE_DECORATIONS) {
      const hunk = hunkAtLine(this.hunks, line)
      if (!hunk) return
      event.event.preventDefault()
      this.host.onPeek({ key: this.file.key, hunk, x, y })
    } else if (event.target.type === this.monaco.editor.MouseTargetType.GUTTER_GLYPH_MARGIN) {
      event.event.preventDefault()
      this.host.onCompose({ key: this.file.key, line, lineText: this.editor.getModel()?.getLineContent(line) ?? '', x, y })
    }
  }

  /** Page coordinates just under `line`, at the start of its text. */
  private belowLine(line: number): { x: number; y: number } {
    const box = this.editor.getContainerDomNode().getBoundingClientRect()
    const at = this.editor.getScrolledVisiblePosition({ lineNumber: line, column: 1 })
    const layout = this.editor.getLayoutInfo()
    return {
      x: box.left + layout.contentLeft,
      y: box.top + (at ? at.top + at.height : 0) + PEEK_MARGIN,
    }
  }

  dispose(): void {
    clearTimeout(this.timer)
    for (const disposable of this.disposables.splice(0)) disposable.dispose()
    this.changes.clear()
    this.notes.clear()
    this.hover.clear()
    this.host.onStats(this.file.key, null)
    this.onGone()
  }
}

/** Keeps one Attachment per editor of a registered pane. A pane registers its
 *  root element; its editor may be created before or after that. */
export function createEditorExtras(host: ExtrasHost) {
  const panes = new Map<string, { el: HTMLElement; file: ExtrasFile }>()
  const attached = new Map<Monaco.editor.ICodeEditor, Attachment>()
  // Loaded once the shared EditorPane has drawn its first editor, so this adds
  // no module the window had not loaded already.
  let monaco: MonacoApi | null = null
  let loading: Promise<void> | null = null
  let created: Monaco.IDisposable | null = null
  let disposed = false
  const watchers = new Map<HTMLElement, MutationObserver>()

  function loadWhenDrawn(el: HTMLElement): void {
    if (el.querySelector('.monaco-editor')) { load(); return }
    if (watchers.has(el)) return
    const watcher = new MutationObserver(() => {
      if (!el.querySelector('.monaco-editor')) return
      watcher.disconnect()
      watchers.delete(el)
      load()
    })
    watcher.observe(el, { childList: true, subtree: true })
    watchers.set(el, watcher)
  }

  function load(): void {
    for (const watcher of watchers.values()) watcher.disconnect()
    watchers.clear()
    loading ??= import('monaco-editor').then((api) => {
      if (disposed) return
      monaco = api
      created = api.editor.onDidCreateEditor(() => setTimeout(scan, 0))
      scan()
    }).catch(() => {})
  }

  function scan(): void {
    if (!monaco) return
    for (const editor of monaco.editor.getEditors()) {
      const node = editor.getContainerDomNode()
      for (const pane of panes.values()) {
        if (!pane.el.contains(node)) continue
        const current = attached.get(editor)
        if (current) {
          if (current.file.key !== pane.file.key || current.file.relPath !== pane.file.relPath) {
            current.file = pane.file
            void current.reloadBase()
            current.renderNotes()
          }
        } else {
          attached.set(editor, new Attachment(monaco, editor, pane.file, host, () => attached.delete(editor)))
        }
        break
      }
    }
  }

  function forKey(key: string): Attachment | undefined {
    for (const attachment of attached.values()) if (attachment.file.key === key) return attachment
    return undefined
  }

  return {
    register(file: ExtrasFile, el: HTMLElement): void {
      // A renamed file keeps its pane: drop the entry under its old key.
      for (const [key, pane] of panes) if (pane.el === el && key !== file.key) panes.delete(key)
      panes.set(file.key, { el, file })
      if (monaco) scan()
      else loadWhenDrawn(el)
    },
    unregister(key: string): void {
      const pane = panes.get(key)
      panes.delete(key)
      if (pane) { watchers.get(pane.el)?.disconnect(); watchers.delete(pane.el) }
    },
    /** The committed text may have changed (a commit, a checkout). */
    refreshBases(): void {
      for (const attachment of attached.values()) void attachment.reloadBase()
    },
    renderNotes(): void {
      for (const attachment of attached.values()) attachment.renderNotes()
    },
    noteLine(key: string, noteId: string): number | null {
      return forKey(key)?.noteLine(noteId) ?? null
    },
    revert(key: string, hunk: LineHunk): void {
      forKey(key)?.revert(hunk)
    },
    dispose(): void {
      disposed = true
      for (const watcher of watchers.values()) watcher.disconnect()
      watchers.clear()
      created?.dispose()
      for (const attachment of [...attached.values()]) attachment.dispose()
      panes.clear()
    },
  }
}

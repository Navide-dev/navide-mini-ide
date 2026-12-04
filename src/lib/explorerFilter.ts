/** The file tree while the Explorer filter has text: only the matching files
 *  and the folders above them, every folder open. Built from the workspace
 *  file query, not from the folders loaded so far, so it covers folders the
 *  tree has not listed (or listed only in part) yet. */

export interface FilterRow {
  /** Workspace-relative path. */
  path: string
  name: string
  isDir: boolean
  depth: number
  /** Where the filter text sits in `name`, or null when it does not. */
  match: [number, number] | null
}

export function matchSpan(name: string, query: string): [number, number] | null {
  const needle = query.trim().toLowerCase()
  if (!needle) return null
  const at = name.toLowerCase().indexOf(needle)
  return at < 0 ? null : [at, at + needle.length]
}

/** Folders first, then files, each by name, like the tree itself. */
export function buildFilterRows(paths: readonly string[], query: string): FilterRow[] {
  interface Node { name: string; path: string; dirs: Map<string, Node>; files: string[] }
  const root: Node = { name: '', path: '', dirs: new Map(), files: [] }
  for (const path of paths) {
    const parts = path.split('/').filter(Boolean)
    if (!parts.length) continue
    let node = root
    for (const part of parts.slice(0, -1)) {
      let next = node.dirs.get(part)
      if (!next) {
        next = { name: part, path: node.path ? `${node.path}/${part}` : part, dirs: new Map(), files: [] }
        node.dirs.set(part, next)
      }
      node = next
    }
    const file = parts[parts.length - 1]
    if (!node.files.includes(file)) node.files.push(file)
  }
  const byName = (x: string, y: string): number => x.toLowerCase().localeCompare(y.toLowerCase())
  const rows: FilterRow[] = []
  const walk = (node: Node, depth: number): void => {
    for (const dir of [...node.dirs.values()].sort((x, y) => byName(x.name, y.name))) {
      rows.push({ path: dir.path, name: dir.name, isDir: true, depth, match: matchSpan(dir.name, query) })
      walk(dir, depth + 1)
    }
    for (const file of [...node.files].sort(byName)) {
      rows.push({ path: node.path ? `${node.path}/${file}` : file, name: file, isDir: false, depth, match: matchSpan(file, query) })
    }
  }
  walk(root, 0)
  return rows
}

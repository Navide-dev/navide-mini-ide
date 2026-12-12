# Mini IDE

Edit workspace files, review changes and run AI CLI sessions in an independent
IDE window.

## What's new

### 1.1.1

Updating no longer asks for a new permission. Notes now go to a CLI (an idle
pane of it or a new one) or to the AI in this window; picking one particular
pane from a list is gone.

### 1.1.0

Updating asks you to allow one new permission: listing your panes, so a note
can go to the pane you choose.

- **See what you changed.** Bars beside the line numbers show lines you added
  (green), changed (blue) or removed (red) since your last commit, and each tab
  shows how many. Click a bar to see the earlier lines and put them back.
- **Leave notes on lines.** Hover a line number and click **+** to write a
  note. Your notes collect above the editor; send them to a pane of your choice
  with the file, line and code attached.
- **A starting point in an empty editor.** Open a file, search the project or
  see problems, with their shortcuts, or reopen a file you just closed.
- **Filter the Explorer.** Type at the top of the Explorer to show only
  matching files and their folders. Use the arrow keys and Enter to open one;
  Esc brings the tree back as it was.

Requires Navide 0.2.53 or later.

### 1.0.11

- Quitting Navide no longer stops at a window showing an image, a binary file
  or a file that could not be opened.

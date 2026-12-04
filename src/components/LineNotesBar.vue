<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { vTruncate } from '@navide/plugin-ui/foundation'
import type { LineNote } from '../lib/lineNotes'
import { loadNoteTargets, type NoteTargets } from '../composables/paneTargets'

export type NoteTarget =
  | { kind: 'pane'; paneId: string; agentKey: string; name: string }
  | { kind: 'cli'; agentKey: string; name: string }
  | { kind: 'dock' }

defineProps<{ notes: LineNote[]; dockReady: boolean; sending: boolean }>()
const emit = defineEmits<{
  (e: 'send', target: NoteTarget): void
  (e: 'remove', id: string): void
  (e: 'open-note', note: LineNote): void
}>()

const open = ref<'' | 'notes' | 'targets'>('')
const targets = ref<NoteTargets | null>(null)
const root = ref<HTMLElement | null>(null)

async function toggle(which: 'notes' | 'targets'): Promise<void> {
  open.value = open.value === which ? '' : which
  if (open.value === 'targets') {
    targets.value = null
    targets.value = await loadNoteTargets()
  }
}
function pick(target: NoteTarget): void {
  open.value = ''
  emit('send', target)
}
function statusKey(status: string): string {
  return ['idle', 'running', 'awaiting', 'starting'].includes(status) ? `miniIde.notes.status-${status}` : ''
}
function onDocMouseDown(event: MouseEvent): void {
  if (open.value && root.value && !root.value.contains(event.target as Node)) open.value = ''
}
onMounted(() => document.addEventListener('mousedown', onDocMouseDown, true))
onUnmounted(() => document.removeEventListener('mousedown', onDocMouseDown, true))
</script>

<template>
  <div ref="root" class="lnb" data-testid="line-notes-bar">
    <button class="lnb-chip" :class="{ on: open === 'notes' }" @click="toggle('notes')">
      {{ $t('miniIde.notes.count', { n: notes.length }, notes.length) }}
    </button>
    <button class="lnb-send" :disabled="sending" data-testid="line-notes-send" @click="toggle('targets')">
      {{ $t('miniIde.notes.send') }} ▾
    </button>

    <div v-if="open === 'notes'" class="lnb-menu" @click.stop>
      <div v-for="note in notes" :key="note.id" class="lnb-note">
        <button class="lnb-note-body" @click="open = ''; emit('open-note', note)">
          <span class="lnb-note-where" v-truncate>{{ $t('miniIde.notes.where', { name: note.path, line: note.line }) }}</span>
          <span class="lnb-note-text" v-truncate>{{ note.text }}</span>
        </button>
        <button class="lnb-note-remove" :title="$t('miniIde.notes.remove')" @click="emit('remove', note.id)">✕</button>
      </div>
    </div>

    <div v-if="open === 'targets'" class="lnb-menu" @click.stop>
      <div class="lnb-title">{{ $t('miniIde.notes.send-title') }}</div>
      <div v-if="!targets" class="lnb-empty">{{ $t('miniIde.notes.loading') }}</div>
      <template v-else>
        <button
          v-for="pane in targets.panes"
          :key="pane.paneId"
          class="lnb-item"
          :disabled="pane.status === 'awaiting'"
          :title="pane.status === 'awaiting' ? $t('miniIde.notes.awaiting-hint') : ''"
          @click="pick({ kind: 'pane', paneId: pane.paneId, agentKey: pane.agentKey, name: pane.name })"
        >
          <span class="lnb-dot" :class="pane.status" />
          <span class="lnb-name" v-truncate>{{ pane.name }}</span>
          <span class="lnb-meta" v-truncate>{{ pane.agentLabel }}<template v-if="statusKey(pane.status)"> · {{ $t(statusKey(pane.status)) }}</template></span>
        </button>
        <button v-if="dockReady" class="lnb-item" @click="pick({ kind: 'dock' })">
          <span class="lnb-dot idle" />
          <span class="lnb-name" v-truncate>{{ $t('miniIde.notes.dock') }}</span>
        </button>
        <div v-if="targets.clis.length" class="lnb-sub">{{ $t('miniIde.notes.new-pane') }}</div>
        <button
          v-for="cli in targets.clis"
          :key="cli.agentKey"
          class="lnb-item lnb-item--cli"
          @click="pick({ kind: 'cli', agentKey: cli.agentKey, name: cli.label })"
        >
          <span class="lnb-plus">＋</span>
          <span class="lnb-name" v-truncate>{{ cli.label }}</span>
        </button>
        <div v-if="!targets.panes.length && !targets.clis.length && !dockReady" class="lnb-empty">{{ $t('miniIde.notes.no-targets') }}</div>
      </template>
      <div class="lnb-foot">{{ $t('miniIde.notes.send-hint') }}</div>
    </div>
  </div>
</template>

<style scoped>
.lnb { position: relative; display: flex; align-items: center; gap: 6px; padding: 0 8px; flex-shrink: 0; }
.lnb-chip {
  padding: 2px 8px;
  font-size: var(--font-xs, 12px);
  color: var(--text-bright, var(--text-primary));
  background: var(--accent-subtle, var(--bg-muted));
  border: 0;
  border-radius: 10px;
  cursor: pointer;
}
.lnb-send {
  padding: 2px 10px;
  font-size: var(--font-xs, 12px);
  color: #fff;
  background: var(--accent-btn, #1f6feb);
  border: 0;
  border-radius: 6px;
  cursor: pointer;
}
.lnb-send:disabled { opacity: 0.6; cursor: default; }
.lnb-menu {
  position: absolute;
  top: calc(100% + 4px);
  right: 8px;
  z-index: 800;
  width: 300px;
  max-height: 360px;
  overflow-y: auto;
  padding: 8px;
  background: var(--bg-overlay);
  border: 1px solid var(--border-default);
  border-radius: 8px;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.4);
  font-size: var(--font-sm, 13px);
}
.lnb-title { padding: 2px 6px 6px; font-weight: 600; color: var(--text-bright, var(--text-primary)); }
.lnb-sub { padding: 8px 6px 4px; font-size: var(--font-xs, 12px); color: var(--text-muted); }
.lnb-item {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 6px 8px;
  text-align: left;
  color: var(--text-primary);
  background: none;
  border: 0;
  border-radius: 6px;
  cursor: pointer;
}
.lnb-item:hover:not(:disabled) { background: var(--accent-subtle, var(--bg-muted)); }
.lnb-item:disabled { opacity: 0.5; cursor: default; }
.lnb-dot { width: 8px; height: 8px; flex-shrink: 0; border-radius: 50%; background: var(--text-muted); }
.lnb-dot.idle { background: var(--success-fg, #3fb950); }
.lnb-dot.running, .lnb-dot.starting { background: var(--accent-fg, #58a6ff); }
.lnb-dot.awaiting { background: var(--attention-fg, #d29922); }
.lnb-plus { width: 8px; flex-shrink: 0; color: var(--text-muted); text-align: center; }
.lnb-name { min-width: 0; flex-shrink: 1; }
.lnb-meta { min-width: 0; margin-left: auto; font-size: var(--font-xs, 12px); color: var(--text-muted); }
.lnb-empty { padding: 6px 8px; color: var(--text-muted); }
.lnb-foot { padding: 8px 6px 2px; font-size: 11.5px; color: var(--text-muted); }
.lnb-note { display: flex; align-items: flex-start; gap: 4px; border-radius: 6px; }
.lnb-note:hover { background: var(--bg-muted); }
.lnb-note-body {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  flex: 1;
  padding: 6px 8px;
  text-align: left;
  color: var(--text-primary);
  background: none;
  border: 0;
  cursor: pointer;
}
.lnb-note-where { font-size: var(--font-xs, 12px); color: var(--text-muted); }
.lnb-note-text { min-width: 0; }
.lnb-note-remove { padding: 6px; color: var(--text-muted); background: none; border: 0; cursor: pointer; }
.lnb-note-remove:hover { color: var(--danger-fg); }
</style>

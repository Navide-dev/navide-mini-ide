<script setup lang="ts">
import { computed, onMounted, onUnmounted } from 'vue'
import type { LineHunk } from '../lib/lineDiff'

const props = defineProps<{ hunk: LineHunk; x: number; y: number }>()
const emit = defineEmits<{ (e: 'revert'): void; (e: 'close'): void }>()

const style = computed(() => ({
  left: `${Math.max(8, Math.min(props.x, window.innerWidth - 380))}px`,
  top: `${Math.max(8, Math.min(props.y, window.innerHeight - 220))}px`,
}))

function onKey(event: KeyboardEvent): void {
  if (event.key === 'Escape') { event.stopPropagation(); emit('close') }
}
onMounted(() => window.addEventListener('keydown', onKey, true))
onUnmounted(() => window.removeEventListener('keydown', onKey, true))
</script>

<template>
  <div class="cp-overlay" @mousedown.self="emit('close')">
    <div class="cp" :style="style" data-testid="change-peek">
      <div class="cp-head">
        {{ hunk.kind === 'add'
          ? $t('miniIde.changes.peek-added', { line: hunk.start })
          : $t('miniIde.changes.peek-before', { line: hunk.start }) }}
      </div>
      <pre v-if="hunk.oldLines.length" class="cp-old">{{ hunk.oldLines.map((line) => `- ${line}`).join('\n') }}</pre>
      <div class="cp-actions">
        <button class="cp-btn" data-testid="change-peek-revert" @click="emit('revert')">{{ $t('miniIde.changes.revert') }}</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.cp-overlay { position: fixed; inset: 0; z-index: 900; }
.cp {
  position: fixed;
  width: 360px;
  max-height: 260px;
  display: flex;
  flex-direction: column;
  background: var(--bg-overlay);
  border: 1px solid var(--border-default);
  border-radius: 8px;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.4);
  overflow: hidden;
}
.cp-head { padding: 8px 12px; font-size: var(--font-xs, 12px); color: var(--text-muted); }
.cp-old {
  margin: 0;
  padding: 6px 12px 10px;
  overflow: auto;
  font: 12.5px/1.5 ui-monospace, Menlo, Consolas, monospace;
  background: var(--diff-del-bg, rgba(248, 81, 73, 0.1));
  color: var(--diff-del-fg, #ffa198);
  white-space: pre;
}
.cp-actions { display: flex; gap: 6px; padding: 6px 12px; border-top: 1px solid var(--border-default); }
.cp-btn {
  padding: 3px 10px;
  font-size: var(--font-xs, 12px);
  color: var(--text-primary);
  background: var(--bg-muted);
  border: 1px solid var(--border-default);
  border-radius: 6px;
  cursor: pointer;
}
.cp-btn:hover { background: var(--bg-emphasis, var(--bg-muted)); }
</style>

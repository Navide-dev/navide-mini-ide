<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'

const props = defineProps<{ name: string; line: number; x: number; y: number }>()
const emit = defineEmits<{ (e: 'add', text: string): void; (e: 'close'): void }>()

const text = ref('')
const input = ref<HTMLTextAreaElement | null>(null)
const style = computed(() => ({
  left: `${Math.max(8, Math.min(props.x, window.innerWidth - 400))}px`,
  top: `${Math.max(8, Math.min(props.y, window.innerHeight - 190))}px`,
}))

function add(): void {
  if (text.value.trim()) emit('add', text.value)
}
function onKey(event: KeyboardEvent): void {
  if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); emit('close') }
  else if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) { event.preventDefault(); add() }
}
onMounted(() => { void nextTick(() => input.value?.focus()) })
</script>

<template>
  <div class="nc-overlay" @mousedown.self="emit('close')">
    <div class="nc" :style="style" data-testid="note-composer">
      <div class="nc-head">{{ $t('miniIde.notes.where', { name, line }) }}</div>
      <textarea
        ref="input"
        v-model="text"
        class="nc-input"
        rows="3"
        :placeholder="$t('miniIde.notes.placeholder')"
        @keydown="onKey"
      />
      <div class="nc-actions">
        <button class="nc-btn" @click="emit('close')">{{ $t('action.cancel') }} <span class="nc-kbd">Esc</span></button>
        <button class="nc-btn primary" :disabled="!text.trim()" data-testid="note-composer-add" @click="add">{{ $t('miniIde.notes.add') }}</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.nc-overlay { position: fixed; inset: 0; z-index: 900; }
.nc {
  position: fixed;
  width: 380px;
  background: var(--bg-overlay);
  border: 1px solid var(--border-default);
  border-radius: 8px;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.4);
}
.nc-head { padding: 9px 12px 6px; font-size: var(--font-xs, 12px); color: var(--text-muted); }
.nc-input {
  display: block;
  box-sizing: border-box;
  width: calc(100% - 24px);
  margin: 0 12px;
  min-height: 58px;
  padding: 8px 10px;
  resize: vertical;
  font: inherit;
  font-size: var(--font-sm, 13px);
  color: var(--text-primary);
  background: var(--bg-canvas, var(--bg-base));
  border: 1px solid var(--border-default);
  border-radius: 6px;
  outline: none;
}
.nc-input:focus { border-color: var(--accent-focus, var(--accent-fg)); }
.nc-actions { display: flex; justify-content: flex-end; gap: 8px; padding: 10px 12px; }
.nc-btn {
  padding: 3px 10px;
  font-size: var(--font-xs, 12px);
  color: var(--text-primary);
  background: var(--bg-muted);
  border: 1px solid var(--border-default);
  border-radius: 6px;
  cursor: pointer;
}
.nc-btn.primary { background: var(--accent-btn, #1f6feb); border-color: transparent; color: #fff; }
.nc-btn:disabled { opacity: 0.5; cursor: default; }
.nc-kbd { margin-left: 4px; opacity: 0.6; font-size: 11px; }
</style>

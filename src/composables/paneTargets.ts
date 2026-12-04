/** Where line notes can go: an agent pane of this workspace in the main
 *  window, a CLI (an idle pane of it or a new one), or this window's own AI
 *  pane. The Host asks the user before anything reaches the main window. */
import { createPluginCapabilityClient } from '@navide/plugin-sdk'

const client = createPluginCapabilityClient()
// aiCli.dispatch is newer than the contracts package this build pins; the
// Host checks every call against its own catalog either way.
const invokeAny = client.capabilities.invoke as unknown as (method: string, params: Record<string, unknown>) => Promise<unknown>

export interface PaneTarget {
  paneId: string
  name: string
  agentKey: string
  agentLabel: string
  /** idle | running | awaiting | starting | … as Navide shows it. */
  status: string
}

export interface CliTarget {
  agentKey: string
  label: string
}

export interface NoteTargets {
  panes: PaneTarget[]
  clis: CliTarget[]
}

export async function loadNoteTargets(): Promise<NoteTargets> {
  const profiles = await client.capabilities.invoke('aiCli.listProfiles', {})
    .then((result) => (result as { profiles?: Array<{ id: string; label: string }> }).profiles ?? [])
    .catch(() => [])
  const labels = new Map(profiles.map((profile) => [profile.id, profile.label]))
  const panes = await invokeAny('agents.listPanes', {})
    .then((result) => (result as { panes?: Array<Record<string, unknown>> }).panes ?? [])
    .catch(() => [])
  return {
    panes: panes
      .filter((pane) => pane.offline !== true && pane.realized !== false && typeof pane.paneId === 'string' &&
        typeof pane.agentKey === 'string' && labels.has(pane.agentKey))
      .map((pane) => ({
        paneId: String(pane.paneId),
        name: String(pane.name ?? ''),
        agentKey: String(pane.agentKey),
        agentLabel: labels.get(String(pane.agentKey)) ?? String(pane.agentKey),
        status: String(pane.displayStatus ?? ''),
      })),
    clis: profiles.map((profile) => ({ agentKey: profile.id, label: profile.label })),
  }
}

export type DispatchOutcome =
  | { ok: true }
  | { ok: false; reason: string }

function errorCode(error: unknown): string {
  const code = (error as { code?: unknown } | null)?.code
  return typeof code === 'string' ? code : 'error'
}

/** Sends `prompt` to one pane, or to a CLI when `paneId` is absent. A Host
 *  that cannot address one pane refuses the field before asking the user;
 *  the CLI's own pane is then the next best target, and the Host's dialog
 *  says which pane it will use. */
export async function dispatchNotes(prompt: string, agentKey: string, paneId?: string): Promise<DispatchOutcome> {
  const send = (withPane: boolean): Promise<DispatchOutcome> =>
    invokeAny('aiCli.dispatch', { agentKey, prompt, ...(withPane && paneId ? { paneId } : {}) })
      .then((result) => {
        const outcome = result as { ok?: boolean; reason?: string }
        return outcome.ok ? { ok: true as const } : { ok: false as const, reason: outcome.reason ?? 'error' }
      })
  try {
    return await send(true)
  } catch (error) {
    const code = errorCode(error)
    if (paneId && code === 'INVALID_ARGUMENT') {
      try { return await send(false) } catch (retryError) { return { ok: false, reason: errorCode(retryError) } }
    }
    return { ok: false, reason: code }
  }
}

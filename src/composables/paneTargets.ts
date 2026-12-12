/** Where line notes can go: a CLI (an idle pane of it or a new one), or this
 *  window's own AI pane. The Host asks the user before anything reaches the
 *  main window. */
import { createPluginCapabilityClient } from '@navide/plugin-sdk'

const client = createPluginCapabilityClient()
// aiCli.dispatch is newer than the contracts package this build pins; the
// Host checks every call against its own catalog either way.
const invokeAny = client.capabilities.invoke as unknown as (method: string, params: Record<string, unknown>) => Promise<unknown>

export interface CliTarget {
  agentKey: string
  label: string
}

export interface NoteTargets {
  clis: CliTarget[]
}

export async function loadNoteTargets(): Promise<NoteTargets> {
  const profiles = await client.capabilities.invoke('aiCli.listProfiles', {})
    .then((result) => (result as { profiles?: Array<{ id: string; label: string }> }).profiles ?? [])
    .catch(() => [])
  return {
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

/** Sends `prompt` to a CLI; the Host's dialog says which pane it will use. */
export async function dispatchNotes(prompt: string, agentKey: string): Promise<DispatchOutcome> {
  try {
    const outcome = await invokeAny('aiCli.dispatch', { agentKey, prompt }) as { ok?: boolean; reason?: string }
    return outcome.ok ? { ok: true } : { ok: false, reason: outcome.reason ?? 'error' }
  } catch (error) {
    return { ok: false, reason: errorCode(error) }
  }
}

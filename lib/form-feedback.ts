import type { ActionState } from "@/lib/server/action-result";

/**
 * Helpers for hiding stale server field errors once the user edits the
 * related value. The next submit returns a fresh ActionState object, so the
 * edited-key set resets automatically for the new state.
 */
export function visibleFieldErrors(
  fieldErrors: Record<string, string> | undefined,
  editedKeys: ReadonlySet<string>,
): Record<string, string> | undefined {
  if (!fieldErrors) return undefined;
  const entries = Object.entries(fieldErrors).filter(
    ([key]) => !editedKeys.has(key),
  );
  if (entries.length === 0) return undefined;
  return Object.fromEntries(entries);
}

export function shouldShowActionMessage(
  state: ActionState,
  editedKeys: ReadonlySet<string>,
): boolean {
  if (state.status === "idle" || !state.message) return false;
  if (state.status !== "error") return true;
  const hasFieldErrors = Boolean(
    state.fieldErrors && Object.keys(state.fieldErrors).length > 0,
  );
  if (!hasFieldErrors) return true;
  const remaining = visibleFieldErrors(state.fieldErrors, editedKeys);
  // All field errors were edited away, or the user is fixing something:
  // hide the stale summary alert while inline errors stay scoped per field.
  return Boolean(remaining) && editedKeys.size === 0;
}

/**
 * True when another mutation just succeeded and should replace the banner.
 * The save flow itself never calls this, so its success message stays visible.
 */
export function shouldClearSuccessForAction(
  state: ActionState,
  handled: ActionState | null,
): boolean {
  return state.status === "success" && state !== handled;
}

export interface WriteSuccessEntry {
  contextKey: string | undefined;
  message: string;
}

/** Store the context (book tab / KK filter) a save banner belongs to. */
export function makeWriteSuccessEntry(
  message: string,
  contextKey: string | undefined,
): WriteSuccessEntry {
  return { contextKey, message };
}

/** Only show a save banner while the page is still on the same context. */
export function activeWriteSuccess(
  entry: WriteSuccessEntry | null,
  contextKey: string | undefined,
): string | null {
  if (!entry || entry.contextKey !== contextKey) return null;
  return entry.message;
}

/** True when a context switch must drop the previous save banner for good. */
export function shouldResetWriteSuccess(
  entry: WriteSuccessEntry | null,
  contextKey: string | undefined,
): boolean {
  return Boolean(entry && entry.contextKey !== contextKey);
}

export interface MutationFeedbackPair {
  update: ActionState;
  delete: ActionState;
  latest: ActionState | null;
}

/**
 * Keeps only the newest mutation result in a list/row that has separate
 * edit and delete action states, so two success messages (one possibly with
 * an old saldo) never render side by side.
 */
export function latestMutationFeedback(
  previous: MutationFeedbackPair,
  next: { update: ActionState; delete: ActionState },
): MutationFeedbackPair {
  const updateChanged =
    next.update !== previous.update && next.update.status !== "idle";
  const deleteChanged =
    next.delete !== previous.delete && next.delete.status !== "idle";
  let latest = previous.latest;
  if (deleteChanged) latest = next.delete;
  else if (updateChanged) latest = next.update;
  return { update: next.update, delete: next.delete, latest };
}

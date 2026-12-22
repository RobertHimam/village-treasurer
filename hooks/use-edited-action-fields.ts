"use client";

import { useCallback, useMemo, useState } from "react";
import type { ActionState } from "@/lib/server/action-result";
import {
  shouldShowActionMessage,
  visibleFieldErrors,
} from "@/lib/form-feedback";

const EMPTY: ReadonlySet<string> = new Set();

/**
 * Tracks which fields changed since the latest server ActionState so stale
 * field errors and the old alert disappear as soon as the user edits them.
 */
export function useEditedActionFields(state: ActionState) {
  const [tracked, setTracked] = useState<{
    state: ActionState;
    keys: ReadonlySet<string>;
  } | null>(null);

  const editedKeys =
    tracked && tracked.state === state ? tracked.keys : EMPTY;

  const markEdited = useCallback(
    (...keys: string[]) => {
      setTracked((current) => {
        const base = current && current.state === state ? current.keys : EMPTY;
        if (keys.every((key) => base.has(key))) return current;
        const next = new Set(base);
        for (const key of keys) next.add(key);
        return { state, keys: next };
      });
    },
    [state],
  );

  const fieldErrors = useMemo(
    () => visibleFieldErrors(state.fieldErrors, editedKeys),
    [state, editedKeys],
  );
  const showMessage = shouldShowActionMessage(state, editedKeys);

  return { editedKeys, markEdited, fieldErrors, showMessage };
}

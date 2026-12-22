"use client";

import { useEffect, useState } from "react";
import type { ActionState } from "@/lib/server/action-result";

/**
 * Changes after every non-idle action result. Components use it as a key on
 * controlled radios/checkboxes so React 19's automatic form reset cannot
 * leave their DOM state out of sync with React state.
 */
export function useActionSyncKey(state: ActionState): number {
  const [syncKey, setSyncKey] = useState(0);
  useEffect(() => {
    if (state.status === "idle") return;
    setSyncKey((value) => value + 1);
  }, [state]);
  return syncKey;
}

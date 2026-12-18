"use client";

import { useEffect, useRef, useState } from "react";
import type { ActionState } from "@/lib/server/action-result";

/**
 * One uuid per submit. It stays the same when a save fails (so a retry is
 * idempotent) and is replaced after a successful save — or after an
 * "unverified" result, where the row may already exist and the user must reload
 * instead of resubmitting (Nanami #4).
 */
export function useIdempotencyKey(state: ActionState): string {
  const [key, setKey] = useState("");
  const previous = useRef<ActionState | null>(null);

  useEffect(() => {
    setKey((current) => current || crypto.randomUUID());
  }, []);

  useEffect(() => {
    if (previous.current !== state) {
      previous.current = state;
      if (state.status === "success" || state.status === "unverified") {
        setKey(crypto.randomUUID());
      }
    }
  }, [state]);

  return key;
}

"use client";

import {
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  TriangleAlert,
} from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { ActionState } from "@/lib/server/action-result";

export function FormMessage({ state }: { state: ActionState }) {
  if (state.status === "idle" || !state.message) return null;

  if (state.status === "success") {
    return (
      <Alert variant="success">
        <CheckCircle2 />
        <AlertDescription>{state.message}</AlertDescription>
      </Alert>
    );
  }

  if (state.status === "warning") {
    return (
      <Alert variant="warning">
        <TriangleAlert />
        <AlertDescription>{state.message}</AlertDescription>
      </Alert>
    );
  }

  if (state.status === "unverified") {
    return (
      <Alert variant="warning">
        <TriangleAlert />
        <AlertDescription>
          <p>{state.message}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-2"
            onClick={() => window.location.reload()}
          >
            <RefreshCw /> Muat ulang halaman
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <Alert variant="destructive">
      <AlertCircle />
      <AlertDescription>
        {state.message}
        {state.code ? (
          <span className="ml-1 text-xs opacity-80">({state.code})</span>
        ) : null}
      </AlertDescription>
    </Alert>
  );
}

export function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="text-sm text-destructive">{message}</p>;
}

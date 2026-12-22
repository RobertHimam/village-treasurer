"use client";

import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Print the receipt that is open on screen. */
export function PrintButton({ compact = false }: { compact?: boolean }) {
  if (compact) {
    return (
      <Button
        type="button"
        variant="outline"
        size="icon"
        aria-label="Cetak"
        onClick={() => window.print()}
        className="rounded-full"
      >
        <Printer aria-hidden="true" />
      </Button>
    );
  }
  return (
    <Button type="button" onClick={() => window.print()} className="min-h-11">
      <Printer aria-hidden="true" /> Cetak
    </Button>
  );
}

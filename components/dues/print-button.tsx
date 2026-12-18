"use client";

import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Print the receipt that is open on screen (ADR 0016: plain, no decoration). */
export function PrintButton() {
  return (
    <Button type="button" variant="outline" onClick={() => window.print()}>
      <Printer aria-hidden="true" /> Cetak
    </Button>
  );
}

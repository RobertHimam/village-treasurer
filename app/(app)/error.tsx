"use client";

import { useEffect } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Halaman gagal dimuat:", error);
  }, [error]);

  return (
    <div className="mx-auto max-w-md space-y-3 py-8 text-center">
      <AlertTriangle className="mx-auto size-8 text-amber-600" />
      <h1 className="text-lg font-semibold">Halaman gagal dimuat</h1>
      <p className="text-sm text-muted-foreground">
        Data mungkin sedang tidak bisa diambil. Coba lagi; bila tetap gagal,
        hubungi admin dengan kode di bawah.
      </p>
      <p className="text-xs text-muted-foreground">
        Kode: {error.digest ?? "H-000"}
      </p>
      <Button onClick={reset} className="min-h-11">
        Coba lagi
      </Button>
    </div>
  );
}

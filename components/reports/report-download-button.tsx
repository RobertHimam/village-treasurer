"use client";

import { useEffect, useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * Downloads the server-generated PDF (ADR 0028). Keeps the user on /laporan
 * when the route refuses (401/409/5xx JSON) and announces the message.
 */
export function ReportDownloadButton({
  href,
  disabledReason,
}: {
  href: string;
  disabledReason?: string;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // A failure belongs to the report that was requested. Moving to another
  // tab, period or book must not carry the old message into the new report.
  useEffect(() => {
    setError(null);
  }, [href]);

  async function download() {
    if (loading || disabledReason) return;
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(href, {
        credentials: "same-origin",
        cache: "no-store",
      });
      if (!response.ok) {
        let message =
          "PDF laporan gagal dibuat. Coba lagi beberapa saat lagi.";
        try {
          const body = (await response.json()) as {
            error?: string;
            code?: string;
          };
          if (body && typeof body.error === "string" && body.error.trim()) {
            message = body.error;
          }
        } catch {
          // Keep the friendly fallback when the body is not JSON.
        }
        setError(message);
        return;
      }
      const contentType = response.headers.get("Content-Type") ?? "";
      if (!contentType.toLowerCase().includes("application/pdf")) {
        // A proxy may redirect an expired session to the login page; never save
        // HTML as if it were the report.
        setError(
          "Sesi mungkin sudah berakhir atau PDF tidak tersedia. Muat ulang halaman lalu coba lagi.",
        );
        return;
      }
      const blob = await response.blob();
      const disposition = response.headers.get("Content-Disposition") ?? "";
      const match = /filename="([^"]+)"/i.exec(disposition);
      const filename = match?.[1] ?? "laporan.pdf";
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setError(
        "Tidak bisa mengunduh PDF. Periksa koneksi internet lalu coba lagi.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col gap-2 sm:items-end">
      <Button
        type="button"
        onClick={download}
        disabled={loading || Boolean(disabledReason)}
        aria-busy={loading}
        aria-label="Unduh PDF"
        title={disabledReason ?? "Unduh PDF"}
        className="min-h-11"
      >
        {loading ? (
          <Loader2 className="animate-spin" aria-hidden="true" />
        ) : (
          <Download aria-hidden="true" />
        )}
        <span className="hidden sm:inline">
          {loading ? "Menyiapkan PDF..." : "Unduh PDF"}
        </span>
      </Button>
      {error ? (
        <p role="alert" className="max-w-sm text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

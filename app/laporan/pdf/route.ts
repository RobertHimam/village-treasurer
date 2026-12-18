import type { NextRequest } from "next/server";
import {
  reportPdfBlockReason,
  reportPdfFilename,
  type RawReportParams,
} from "@/lib/domain/reports";
import { renderReportPdf } from "@/lib/reports/pdf";
import { toActionState } from "@/lib/server/action-result";
import { isDemoMode } from "@/lib/server/demo";
import { isGoogleConfigured } from "@/lib/server/env";
import { getSheetServiceDeps } from "@/lib/server/sheets";
import { getReportData } from "@/lib/sheets/service";
import { getSession } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function jsonError(status: number, error: string, code: string): Response {
  return new Response(JSON.stringify({ error, code }), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "private, no-store",
    },
  });
}

function paramsFromRequest(request: NextRequest): RawReportParams {
  const search = request.nextUrl.searchParams;
  return {
    laporan: search.get("laporan") ?? undefined,
    periode: search.get("periode") ?? undefined,
    tahun: search.get("tahun") ?? undefined,
    bulan: search.get("bulan") ?? undefined,
    dari: search.get("dari") ?? undefined,
    sampai: search.get("sampai") ?? undefined,
    buku: search.get("buku") ?? undefined,
  };
}

/**
 * GET /laporan/pdf — server-generated report download (ADR 0028, 0030, 0036).
 * Both signed-in roles may download; anonymous callers get 401 JSON. Heavy
 * data problems refuse the PDF with JSON { error, code }; light warnings stay
 * inside the PDF notes.
 */
export async function GET(request: NextRequest): Promise<Response> {
  try {
    const session = await getSession();
    if (session.status === "anonymous") {
      return jsonError(
        401,
        "Sesi tidak ditemukan. Silakan masuk terlebih dahulu.",
        "unauthorized",
      );
    }
    if (session.status === "no_profile") {
      return jsonError(
        403,
        "Akun ini belum memiliki peran yang diizinkan untuk membuka laporan.",
        "forbidden",
      );
    }

    if (!isGoogleConfigured() && !isDemoMode()) {
      return jsonError(
        503,
        "Layanan laporan belum dikonfigurasi. Hubungi admin.",
        "not_configured",
      );
    }

    const deps = getSheetServiceDeps();
    const data = await getReportData(deps, paramsFromRequest(request));
    const blocked = reportPdfBlockReason(data.report);
    if (blocked) {
      return jsonError(
        blocked.code === "no_books" ? 404 : 409,
        blocked.message,
        blocked.code,
      );
    }

    let bytes: Uint8Array;
    try {
      bytes = await renderReportPdf(data.report);
    } catch (error) {
      console.error("Report PDF generation failed:", error);
      return jsonError(
        500,
        "PDF laporan gagal dibuat. Coba lagi beberapa saat lagi.",
        "pdf_failed",
      );
    }

    const filename = reportPdfFilename(
      data.report.kind,
      data.query.period,
      data.report.kind === "tunggakan" ? data.report.year : undefined,
    );

    return new Response(new Uint8Array(bytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "private, no-store",
        "Content-Length": String(bytes.byteLength),
      },
    });
  } catch (error) {
    const state = toActionState(error);
    const code = state.code ?? "report_failed";
    const status = code.startsWith("S-")
      ? 502
      : code === "configuration" || code.startsWith("K-")
        ? 503
        : 500;
    return jsonError(status, state.message ?? "Gagal membuat laporan.", code);
  }
}

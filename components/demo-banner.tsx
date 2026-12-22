import { FlaskConical } from "lucide-react";
import { setDemoRoleAction } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import type { Role } from "@/lib/domain/types";

/**
 * Visible only while LOCAL_DEMO is on. Compact single line: it must not push
 * the app content down on a phone. Also lets you switch roles without Supabase.
 */
export function DemoBanner({ role }: { role: Role }) {
  return (
    <div
      data-demo-banner
      className="border-b border-amber/20 border-l-4 border-l-amber bg-amber-soft text-amber print-hide"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 px-2 py-1 sm:gap-x-3 sm:px-6">
        <p className="flex min-w-0 items-center gap-2 text-[11px] leading-snug sm:text-[11.5px]">
          <FlaskConical
            className="hidden size-4 shrink-0 sm:block"
            aria-hidden="true"
          />
          <span className="whitespace-nowrap sm:hidden">
            Mode demo: data sementara
          </span>
          <span className="hidden sm:inline">
            <span className="font-semibold">Mode demo</span> — data hanya di
            memori dan hilang saat server dimatikan.
          </span>
        </p>
        <form
          action={setDemoRoleAction}
          className="flex items-center gap-1 sm:gap-1.5"
        >
          <span className="hidden text-[11.5px] font-medium sm:inline">
            Masuk sebagai:
          </span>
          <Button
            type="submit"
            name="role"
            value="bendahara"
            variant={role === "bendahara" ? "default" : "outline"}
            className="min-h-11 px-2 text-xs sm:px-2.5"
          >
            Bendahara
          </Button>
          <Button
            type="submit"
            name="role"
            value="ketua_rt"
            variant={role === "ketua_rt" ? "default" : "outline"}
            className="min-h-11 px-2 text-xs sm:px-2.5"
          >
            Ketua RT
          </Button>
        </form>
      </div>
    </div>
  );
}

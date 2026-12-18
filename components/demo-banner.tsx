import { FlaskConical } from "lucide-react";
import { setDemoRoleAction } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import type { Role } from "@/lib/domain/types";

/**
 * Visible only while LOCAL_DEMO is on. Compact single line: it must not push
 * the app content down on a phone. It also lets the user check the read-only
 * Ketua RT view without Supabase accounts.
 */
export function DemoBanner({ role }: { role: Role }) {
  return (
    <div className="border-b border-amber-200 border-l-4 border-l-accent bg-amber-50 text-amber-950">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-1.5 sm:px-6">
        <p className="flex min-w-0 items-center gap-2 text-xs leading-snug">
          <FlaskConical className="size-4 shrink-0" aria-hidden="true" />
          <span className="truncate">
            <span className="font-semibold">Mode demo</span> — data hanya di
            memori dan hilang saat server dimatikan.
          </span>
        </p>
        <form action={setDemoRoleAction} className="flex items-center gap-1.5">
          <span className="text-xs font-medium">Masuk sebagai:</span>
          <Button
            type="submit"
            name="role"
            value="bendahara"
            variant={role === "bendahara" ? "default" : "outline"}
            className="min-h-11 px-2.5 text-xs"
          >
            Bendahara
          </Button>
          <Button
            type="submit"
            name="role"
            value="ketua_rt"
            variant={role === "ketua_rt" ? "default" : "outline"}
            className="min-h-11 px-2.5 text-xs"
          >
            Ketua RT
          </Button>
        </form>
      </div>
    </div>
  );
}

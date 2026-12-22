import { LogOut } from "lucide-react";
import { logoutAction } from "@/app/actions/auth";
import { OnboardingHelpButton } from "@/components/onboarding/onboarding-help-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { Role } from "@/lib/domain/types";

/** Avatar, email, role badge, Panduan and sign-out at the bottom of the nav. */
export function SidebarFooter({
  email,
  role,
  roleLabel,
  onNavigate,
}: {
  email: string;
  role: Role;
  roleLabel: string;
  onNavigate?: () => void;
}) {
  const initial = email.trim().charAt(0).toUpperCase() || "B";

  return (
    <div className="space-y-3 border-t border-line-soft pt-4">
      <div className="flex items-center gap-3 px-1">
        <span
          aria-hidden="true"
          className="flex size-9 shrink-0 items-center justify-center rounded-full bg-blue-soft text-[13px] font-bold text-blue"
        >
          {initial}
        </span>
        <div className="min-w-0 space-y-1">
          <p
            className="truncate text-[11px] font-medium text-ink-soft"
            title={email}
          >
            {email}
          </p>
          <Badge variant="default" className="px-2 py-0 text-[10px]">
            {roleLabel}
          </Badge>
        </div>
      </div>
      <OnboardingHelpButton role={role} onNavigate={onNavigate} />
      <form action={logoutAction}>
        <Button type="submit" variant="outline" className="min-h-11 w-full">
          <LogOut aria-hidden="true" />
          Keluar
        </Button>
      </form>
    </div>
  );
}

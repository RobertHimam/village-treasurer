import { logoutAction } from "@/app/actions/auth";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { Role } from "@/lib/domain/types";

/** Email, role badge and sign-out, at the bottom of the sidebar and drawer. */
export function SidebarFooter({
  email,
  role,
  roleLabel,
}: {
  email: string;
  role: Role;
  roleLabel: string;
}) {
  return (
    <div className="space-y-3 border-t border-border pt-3">
      <div className="min-w-0 space-y-1 px-1">
        <p className="truncate text-xs font-medium" title={email}>
          {email}
        </p>
        <Badge variant={role === "bendahara" ? "default" : "secondary"}>
          {roleLabel}
        </Badge>
      </div>
      <form action={logoutAction}>
        <Button type="submit" variant="outline" className="w-full">
          Keluar
        </Button>
      </form>
    </div>
  );
}

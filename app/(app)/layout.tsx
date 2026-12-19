import { DemoBanner } from "@/components/demo-banner";
import { OnboardingProvider } from "@/components/onboarding/onboarding-provider";
import { MobileNav } from "@/components/shell/mobile-nav";
import { SidebarFooter } from "@/components/shell/sidebar-footer";
import { SidebarBrand, SidebarNav } from "@/components/shell/sidebar-nav";
import { requireUser } from "@/lib/server/auth";
import { isDemoMode } from "@/lib/server/demo";
import { roleLabel } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

/**
 * App shell (ADR 0018): fixed 240px sidebar from 1024px, app bar + drawer below
 * it, and the page content as the only scrolling column.
 */
export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireUser();
  const demo = isDemoMode();
  const role = roleLabel(user.role);

  return (
    <OnboardingProvider userId={user.id} role={user.role}>
      <div
        className={cn(
          "min-h-dvh bg-background",
          // The demo banner sits above the shell; the sidebar must not extend
          // past the viewport because of it.
          demo ? "[--shell-offset:3.0625rem]" : "[--shell-offset:0px]",
        )}
      >
        {demo ? <DemoBanner role={user.role} /> : null}

        <div className="lg:flex">
          <aside className="sticky top-0 hidden w-60 shrink-0 flex-col border-r border-border bg-card p-3 lg:flex lg:h-[calc(100dvh-var(--shell-offset))]">
            <div
              data-sidebar-scroll
              className="min-h-0 flex-1 space-y-4 overflow-y-auto"
            >
              <SidebarBrand />
              <SidebarNav id="tour-sidebar-nav" />
            </div>
            <div className="shrink-0 pt-3">
              <SidebarFooter email={user.email} role={user.role} roleLabel={role} />
            </div>
          </aside>

          <div className="min-w-0 flex-1">
            <MobileNav
              email={user.email}
              role={user.role}
              roleLabel={role}
            />
            <main className="mx-auto w-full max-w-6xl px-4 py-5 sm:px-6 sm:py-6">
              {children}
            </main>
          </div>
        </div>
      </div>
    </OnboardingProvider>
  );
}

import { DemoBanner } from "@/components/demo-banner";
import { OnboardingProvider } from "@/components/onboarding/onboarding-provider";
import { MobileNav } from "@/components/shell/mobile-nav";
import { SidebarFooter } from "@/components/shell/sidebar-footer";
import { SidebarBrand, SidebarNav } from "@/components/shell/sidebar-nav";
import { Topbar } from "@/components/shell/topbar";
import { formatDateLongID, todayISO } from "@/lib/domain/date";
import { requireUser } from "@/lib/server/auth";
import { isDemoMode } from "@/lib/server/demo";
import { roleLabel } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

/**
 * App shell: 240px white sidebar from 1024px, topbar + mobile app bar/drawer
 * and bottom tab bar below it, with the page content as the only scrolling area.
 */
export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireUser();
  const demo = isDemoMode();
  const role = roleLabel(user.role);
  const todayLabel = formatDateLongID(todayISO());

  return (
    <OnboardingProvider userId={user.id} role={user.role}>
      <div
        className={cn(
          "min-h-dvh bg-background",
          // The demo banner sits above the shell; the sidebar must not extend
          // past the viewport because of it.
          demo ? "[--shell-offset:3.3125rem]" : "[--shell-offset:0px]",
        )}
      >
        {demo ? <DemoBanner role={user.role} /> : null}

        <div className="lg:flex">
          <aside
            data-shell-sidebar
            className="sticky top-0 hidden w-60 shrink-0 flex-col border-r border-line/80 bg-card p-4 lg:flex lg:h-[calc(100dvh-var(--shell-offset))]"
          >
            <div
              data-sidebar-scroll
              className="min-h-0 flex-1 space-y-5 overflow-y-auto"
            >
              <SidebarBrand />
              <SidebarNav id="tour-sidebar-nav" />
            </div>
            <div className="shrink-0 pt-4">
              <SidebarFooter email={user.email} role={user.role} roleLabel={role} />
            </div>
          </aside>

          <div className="min-w-0 flex-1">
            <MobileNav
              email={user.email}
              role={user.role}
              roleLabel={role}
            />
            <Topbar dateLabel={todayLabel} demo={demo} />
            <main className="mx-auto w-full max-w-6xl px-4 pt-5 pb-28 sm:px-6 sm:pt-6 sm:pb-28 lg:pb-8">
              {children}
            </main>
          </div>
        </div>
      </div>
    </OnboardingProvider>
  );
}

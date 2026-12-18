import { redirect } from "next/navigation";
import { Wallet } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { isSupabaseConfigured } from "@/lib/server/env";
import { isDemoMode } from "@/lib/server/demo";
import { SetupNotice } from "@/components/setup-notice";
import { LoginForm } from "./login-form";

export const dynamic = "force-dynamic";

export default function LoginPage() {
  if (isDemoMode()) redirect("/transaksi");

  return (
    <main className="grid min-h-dvh place-items-center bg-background p-4">
      <div className="w-full max-w-sm space-y-6">
        <div className="flex items-center gap-3">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <Wallet className="size-6" aria-hidden="true" />
          </div>
          <div>
            <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              RW 06 · Perum Surya Residence
            </p>
            <h1 className="text-xl font-semibold tracking-tight">
              Kas RT 31
            </h1>
          </div>
        </div>
        <Card>
          <CardHeader>
            <CardTitle>Masuk</CardTitle>
            <CardDescription>
              Hubungi pengurus RT bila belum punya akun atau lupa kata sandi.
              Tidak ada pendaftaran mandiri.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {isSupabaseConfigured() ? (
              <LoginForm />
            ) : (
              <SetupNotice detail="Layanan masuk belum dikonfigurasi." />
            )}
          </CardContent>
        </Card>
        <p className="text-center text-xs text-muted-foreground">
          Aplikasi pencatatan kas internal RT.
        </p>
      </div>
    </main>
  );
}

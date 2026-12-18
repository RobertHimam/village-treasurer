import { logoutAction } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getSession } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function AccessDeniedPage() {
  const session = await getSession();
  if (session.status === "anonymous") redirect("/login");
  if (session.status === "ok") redirect("/transaksi");

  return (
    <main className="grid min-h-dvh place-items-center bg-muted/40 p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>Akun belum punya akses</CardTitle>
          <CardDescription>
            Akun <span className="font-medium">{session.email}</span> sudah masuk
            tetapi belum diberi peran oleh admin. Hubungi pengurus RT untuk
            mengaktifkan akses Bendahara atau Ketua RT.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form action={logoutAction}>
            <Button type="submit" variant="outline" className="min-h-11 w-full">
              Keluar dan coba akun lain
            </Button>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}

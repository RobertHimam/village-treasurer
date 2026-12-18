import "server-only";
import { redirect } from "next/navigation";
import { getSession, type SessionUser } from "@/lib/supabase/server";
import { AppError } from "./errors";

/** Signed in with a known role; otherwise redirect to login or the no-role page. */
export async function requireUser(): Promise<SessionUser> {
  const session = await getSession();
  if (session.status === "anonymous") redirect("/login");
  if (session.status === "no_profile") redirect("/akses-ditolak");
  return session.user;
}

/**
 * Write guard for every mutating server action (ADR 0002).
 * Authorization is decided on the server; hiding buttons in the UI is only a
 * convenience.
 */
export async function requireBendahara(): Promise<SessionUser> {
  const user = await requireUser();
  if (user.role !== "bendahara") {
    throw new AppError(
      "forbidden",
      "Hanya Bendahara yang boleh mengubah data. Ketua RT hanya dapat membaca.",
    );
  }
  return user;
}

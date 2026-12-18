/**
 * Session cookie hardening shared by the server client and the proxy (S2).
 * 30 days, httpOnly, SameSite=Lax, secure in production.
 */
export const SESSION_COOKIE_MAX_AGE = 60 * 60 * 24 * 30;

export function hardenCookieOptions(
  options: Record<string, unknown> | undefined,
) {
  const expires = options?.expires;
  const isDeletion =
    options?.maxAge === 0 ||
    (expires instanceof Date && expires.getTime() <= Date.now());
  // Sign-out clears cookies by setting maxAge 0; keep that intact.
  if (isDeletion) return { ...options };

  return {
    ...options,
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    maxAge: SESSION_COOKIE_MAX_AGE,
  };
}

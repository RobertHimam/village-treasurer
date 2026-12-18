/**
 * Server-only configuration. Nothing in this file may be imported by a client
 * component: the values are secrets and must never reach the browser.
 */
import "server-only";

export interface GoogleConfig {
  serviceAccountEmail: string;
  privateKey: string;
  spreadsheetId: string;
}

export interface SupabaseConfig {
  url: string;
  anonKey: string;
  serviceRoleKey: string;
}

function clean(value: string | undefined): string {
  return (value ?? "").trim();
}

export function getGoogleConfig(): GoogleConfig | null {
  const serviceAccountEmail = clean(process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL);
  const privateKey = clean(process.env.GOOGLE_PRIVATE_KEY).replace(/\\n/g, "\n");
  const spreadsheetId = clean(process.env.GOOGLE_SPREADSHEET_ID);
  if (!serviceAccountEmail || !privateKey || !spreadsheetId) return null;
  return { serviceAccountEmail, privateKey, spreadsheetId };
}

export function requireGoogleConfig(): GoogleConfig {
  const config = getGoogleConfig();
  if (!config) {
    throw new Error(
      "Penyimpanan data belum dikonfigurasi. Hubungi admin untuk melengkapi pengaturan aplikasi. (K-101)",
    );
  }
  return config;
}

export function isGoogleConfigured(): boolean {
  return getGoogleConfig() !== null;
}

export function getSupabaseConfig(): SupabaseConfig | null {
  const url = clean(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const anonKey = clean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  const serviceRoleKey = clean(process.env.SUPABASE_SERVICE_ROLE_KEY);
  if (!url || !anonKey) return null;
  return { url, anonKey, serviceRoleKey };
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseConfig() !== null;
}

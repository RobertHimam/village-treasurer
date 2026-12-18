/**
 * Server-only Google service-account authentication.
 * Mints a short-lived OAuth2 access token from a signed JWT. The browser never
 * sees these credentials (ADR 0014).
 */
import { createSign } from "node:crypto";

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const SCOPE = "https://www.googleapis.com/auth/spreadsheets";

export interface ServiceAccountCredentials {
  clientEmail: string;
  privateKey: string;
}

export interface TokenProvider {
  getToken(): Promise<string>;
  /** Drop the cached token (used by tests and after a 401). */
  reset(): void;
}

function base64Url(input: string | Buffer): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

export function buildSignedJwt(
  credentials: ServiceAccountCredentials,
  nowSeconds: number,
): string {
  const header = base64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = base64Url(
    JSON.stringify({
      iss: credentials.clientEmail,
      scope: SCOPE,
      aud: TOKEN_URL,
      iat: nowSeconds,
      exp: nowSeconds + 3600,
    }),
  );
  const unsigned = `${header}.${claims}`;
  const signer = createSign("RSA-SHA256");
  signer.update(unsigned);
  signer.end();
  const signature = signer.sign(credentials.privateKey);
  return `${unsigned}.${base64Url(signature)}`;
}

export function createTokenProvider(
  credentials: ServiceAccountCredentials,
  options: {
    fetchImpl?: typeof fetch;
    clock?: () => number;
  } = {},
): TokenProvider {
  const fetchImpl = options.fetchImpl ?? fetch;
  const clock = options.clock ?? Date.now;
  let cached: { token: string; expiresAt: number } | null = null;

  return {
    reset() {
      cached = null;
    },
    async getToken(): Promise<string> {
      const now = clock();
      if (cached && cached.expiresAt - 60_000 > now) return cached.token;

      const assertion = buildSignedJwt(
        credentials,
        Math.floor(now / 1000),
      );
      const response = await fetchImpl(TOKEN_URL, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
          assertion,
        }).toString(),
      });

      if (!response.ok) {
        const body = await response.text();
        throw new Error(
          `Gagal mengambil token Google (${response.status}): ${body.slice(0, 300)}`,
        );
      }

      const data = (await response.json()) as {
        access_token?: string;
        expires_in?: number;
      };
      if (!data.access_token) {
        throw new Error("Respons token Google tidak berisi access_token.");
      }

      cached = {
        token: data.access_token,
        expiresAt: now + (data.expires_in ?? 3600) * 1000,
      };
      return cached.token;
    },
  };
}

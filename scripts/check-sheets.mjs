// Cek koneksi ke spreadsheet kas RT.
// Pakai: npm i googleapis dotenv && node scripts/check-sheets.mjs
import { google } from "googleapis";
import "dotenv/config";

const missing = [
  "GOOGLE_SERVICE_ACCOUNT_EMAIL",
  "GOOGLE_PRIVATE_KEY",
  "GOOGLE_SPREADSHEET_ID",
].filter((k) => !process.env[k]);

if (missing.length) {
  console.error("Env var belum diisi:", missing.join(", "));
  console.error("Lihat docs/setup-google-service-account.md langkah 6.");
  process.exit(1);
}

const auth = new google.auth.JWT({
  email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
  key: process.env.GOOGLE_PRIVATE_KEY.replace(/\\n/g, "\n"),
  scopes: ["https://www.googleapis.com/auth/spreadsheets"],
});

const sheets = google.sheets({ version: "v4", auth });

try {
  const meta = await sheets.spreadsheets.get({
    spreadsheetId: process.env.GOOGLE_SPREADSHEET_ID,
    fields: "properties.title,sheets.properties.title",
  });

  const tabs = meta.data.sheets.map((s) => s.properties.title);
  console.log("OK — koneksi berhasil");
  console.log("Judul :", meta.data.properties.title);
  console.log("Tab   :", tabs.join(", "));

  const expected = ["KAS RT", "KAS DANSOS", "KAS 17 AGUSTUS"];
  const absent = expected.filter((t) => !tabs.includes(t));
  if (absent.length) {
    console.log("Catatan: tab berikut belum ada:", absent.join(", "));
  }
} catch (err) {
  const msg = String(err?.message ?? err);
  console.error("GAGAL:", msg);
  if (msg.includes("PERMISSION_DENIED") || msg.includes("permission")) {
    console.error("→ Bagikan spreadsheet ke", process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL, "sebagai Editor.");
  } else if (msg.includes("not found")) {
    console.error("→ Cek GOOGLE_SPREADSHEET_ID.");
  } else if (msg.includes("disabled")) {
    console.error("→ Aktifkan Google Sheets API di project yang benar.");
  } else if (msg.includes("PEM") || msg.includes("DECODER")) {
    console.error("→ GOOGLE_PRIVATE_KEY harus memakai \\n literal, bukan newline asli.");
  }
  process.exit(1);
}

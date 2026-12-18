import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Kas RT 31 / RW 06",
  description:
    "Pencatatan kas RT 31 RW 06 Perum Surya Residence. Data tersimpan di spreadsheet.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id">
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}

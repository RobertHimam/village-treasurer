import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-inter",
  display: "swap",
});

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
      <body className={`${inter.variable} min-h-dvh font-sans`}>{children}</body>
    </html>
  );
}

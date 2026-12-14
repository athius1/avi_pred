import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Aviator Analyzer",
  description: "Private historical round tracking, descriptive statistics, and virtual-only strategy replay.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

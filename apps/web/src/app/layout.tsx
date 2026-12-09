import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "AegisOS™ Sentinel | 3D Enterprise Reliability & Meta-AI Governance",
  description:
    "Vendor-agnostic 3D Enterprise Reliability, Deep-Layer SQL Debugging, and Neuro-Symbolic Meta-AI Governance Platform.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable} dark`}>
      <body className="ambient-mesh min-h-screen bg-[#04070f] text-slate-100 antialiased">
        {children}
      </body>
    </html>
  );
}

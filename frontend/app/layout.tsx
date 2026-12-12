import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Incident Log Analyzer | AI-Powered Root Cause Detection",
  description:
    "Reduce MTTR with intelligent log preprocessing, token compression, and SRE-grade AI root cause analysis.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-[#0a0d12] text-slate-200 antialiased">
        {children}
      </body>
    </html>
  );
}

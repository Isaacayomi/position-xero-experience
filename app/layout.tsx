import type { Metadata } from "next";
import { Archivo, Inter, IBM_Plex_Mono } from "next/font/google";
import "./globals.css";
const archivo=Archivo({subsets:["latin"],weight:["500","700","900"],variable:"--font-archivo"});
const inter=Inter({subsets:["latin"],variable:"--font-inter"});
const mono=IBM_Plex_Mono({subsets:["latin"],weight:["400","600"],variable:"--font-mono"});
export const metadata: Metadata = {
  title: "What We Can Build | Position Xero — build test",
  description: "Scroll-driven recreation built as a hiring test.",
  robots: { index: false, follow: false },
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en" className={`${archivo.variable} ${inter.variable} ${mono.variable}`}><body>{children}</body></html>;
}

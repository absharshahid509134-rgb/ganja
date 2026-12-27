import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Still Form Studio — A quieter kind of statement",
    template: "%s | Still Form Studio",
  },
  description:
    "Considered everyday clothing and lifestyle accessories. Discover the first collection from Still Form Studio.",
  metadataBase: new URL("https://stillformstudio.example"),
  openGraph: {
    title: "Still Form Studio",
    description: "A quieter kind of statement.",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en-IN">
      <body>{children}</body>
    </html>
  );
}

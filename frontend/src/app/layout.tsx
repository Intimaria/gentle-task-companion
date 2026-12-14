import React from "react";
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "../../public/styles/globals.css";
import { AuthProvider } from "../hooks/useAuth";
import { I18nProvider, APP_NAME, DEFAULT_LOCALE } from "../lib/i18n";
import { AnnouncerProvider } from "../components/Announcer";
import CrisisLink from "../components/CrisisLink";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Base title. Each page sets "<page> · Gentle Task Companion" in the active language.
export const metadata: Metadata = {
  title: APP_NAME,
  description: "A gentle, accessible task companion with soothing audio, gratitude and crisis support.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // The static export is built in DEFAULT_LOCALE ("en"), so that is the static lang.
    // I18nProvider sets the real one from navigator.languages right after load.
    // suppressHydrationWarning: lang is expected to differ from the prerendered HTML.
    <html lang={DEFAULT_LOCALE} suppressHydrationWarning>
      <head>
        <link rel="manifest" href="/manifest.json" />
        <meta name="theme-color" content="#a3c9c7" />
        <link rel="apple-touch-icon" href="/icon-192.png" />
        <link rel="icon" href="/favicon.ico" />
      </head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        <I18nProvider>
          <AuthProvider>
            <AnnouncerProvider>
              <CrisisLink />
              {children}
            </AnnouncerProvider>
          </AuthProvider>
        </I18nProvider>
      </body>
    </html>
  );
}

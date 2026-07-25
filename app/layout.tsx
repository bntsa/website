import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "bentsa.eu",
  description: "Personal website of Artur Bentsa — projects and contact.",
};

/**
 * Applied before paint so a stored dark preference never flashes light. It
 * lives in the root <head> rather than in a sub-app layout because React
 * hoists a <script> rendered inside the tree up to <head> on the client but
 * leaves it in place on the server: the two trees then disagree, which is the
 * hydration mismatch. Here it is part of the document React never re-renders.
 */
const THEME_BOOT = `(function(){try{var t=localStorage.getItem("theme");
if(!t)t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";
document.documentElement.setAttribute("data-theme",t);}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT }} />
      </head>
      <body className={`${geistSans.variable} ${geistMono.variable} antialiased`}>
        {children}
      </body>
    </html>
  );
}

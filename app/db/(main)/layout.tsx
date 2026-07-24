import type { Metadata } from "next";
import "@/app/globals.css";
import Navbar from "@/app/db/components/Navbar";


export const metadata: Metadata = {
    title: "Olympiad Profile Database",
    description: "Lookup Any Olympiad Profile",
};

// Nested under the site-wide root layout (app/layout.tsx), which already renders
// <html>/<body>. Rendering them again here produced a second hoisted <body>
// whose attributes mismatched between server and client (a hydration warning),
// so this returns a fragment instead — like the other sub-apps.
export default function DbLayout({
                                     children,
                                 }: Readonly<{
    children: React.ReactNode;
}>) {
    return (
        <>
            {children}
            <Navbar/>
        </>
    );
}

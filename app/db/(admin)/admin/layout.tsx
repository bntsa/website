import type { Metadata } from "next";
import "@/app/globals.css";
import AdminBar from "@/app/db/components/AdminBar";

export const metadata: Metadata = {
    title: "Admin Panel",
    description: "Add Results",
};

// Nested under the site-wide root layout (app/layout.tsx), which already renders
// <html>/<body> with the Geist fonts. Returning a fragment avoids a second
// hoisted <body> and the hydration mismatch it caused.
export default function AdminLayout({
                                        children,
                                    }: Readonly<{
    children: React.ReactNode;
}>) {
    return (
        <>
            {children}
            <AdminBar/>
        </>
    );
}

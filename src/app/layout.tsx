import type { Metadata } from "next";
import { Heebo } from "next/font/google";
import { FingerprintProvider } from "@/components/FingerprintProvider";
import { siteTitle } from "@/config/site";
import "./globals.css";

const heebo = Heebo({
  subsets: ["hebrew", "latin"],
  variable: "--font-heebo",
});

export const metadata: Metadata = {
  title: siteTitle,
  description: siteTitle,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="he" dir="rtl" className={`${heebo.variable} h-full antialiased`}>
      <body className="min-h-full">
        <FingerprintProvider proxied={Boolean(process.env.FPJS_PROXY_SECRET)}>{children}</FingerprintProvider>
      </body>
    </html>
  );
}

import type { Metadata } from "next";
import Script from "next/script";
import "./globals.css";

export const metadata: Metadata = {
  title: "Cephalyzer - Professional Cephalometric Analysis Software",
  description: "Advanced orthodontic X-ray analysis tool with 40-point anatomical landmark system, auto-save, PDF export, and comparison mode. Professional cephalometric tracing software for dentists and orthodontists.",
  keywords: ["cephalometric analysis", "orthodontics", "dental software", "x-ray analysis", "cephalometry"],
  icons: {
    icon: "/cephalyzer-logo.jpg",
    apple: "/cephalyzer-logo.jpg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        {/* Google Analytics */}
        <Script
          src="https://www.googletagmanager.com/gtag/js?id=G-49RMEYQCTH"
          strategy="afterInteractive"
        />
        <Script id="google-analytics" strategy="afterInteractive">
          {`
            window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            gtag('js', new Date());
            gtag('config', 'G-49RMEYQCTH', {
              page_path: window.location.pathname,
            });
          `}
        </Script>
      </head>
      <body className="antialiased">
        {children}
      </body>
    </html>
  );
}

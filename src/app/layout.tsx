import "./globals.css";
import type { Metadata, Viewport } from "next";
import AppBar from "@/components/AppBar";
import Nav from "@/components/Nav";
import PwaRegister from "@/components/PwaRegister";
import { getShell } from "@/lib/household";
import { SpeedInsights } from "@vercel/speed-insights/next";

export const metadata: Metadata = {
  title: "Home Inventory",
  description: "Know what you own, where it is, and when the warranty ends.",
  manifest: "/manifest.webmanifest",
  applicationName: "Home Inventory",
  appleWebApp: { capable: true, title: "Inventory", statusBarStyle: "default" },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-icon-180.png", sizes: "180x180", type: "image/png" }],
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F4F5F2" },
    { media: "(prefers-color-scheme: dark)", color: "#0F1216" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const shell = await getShell();
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{var t=localStorage.getItem('theme');var d=t==='dark'||((t===null||t==='system')&&window.matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',d)}catch(e){}",
          }}
        />
      </head>
      <body>
        {shell && <AppBar {...shell} />}
        {children}
        {shell && <Nav />}
        <PwaRegister />
        <SpeedInsights />
      </body>
    </html>
  );
}

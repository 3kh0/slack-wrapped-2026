import type { Metadata, Viewport } from "next";
import "./globals.css";

const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;

export const metadata: Metadata = {
  metadataBase: new URL(host ? `https://${host}` : "http://localhost:3000"),
  title: "Slack Wrapped",
  description: "Your year on the Hack Club Slack: messages, channels, emoji, and the hours you kept.",
};

export const viewport: Viewport = { themeColor: "#17171d" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="dark">
      <body>{children}</body>
    </html>
  );
}

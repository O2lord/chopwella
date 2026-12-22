import type { Metadata } from "next";
import { Baloo_2, Figtree } from "next/font/google";
import "./globals.css";

const heading = Baloo_2({ variable: "--font-heading", subsets: ["latin"], weight: ["700", "800"] });
const body = Figtree({ variable: "--font-body", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Chopwella",
  description: "Order food from the Chopwella kitchen.",
  icons: { apple: "/pwa-icon/192" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${heading.variable} ${body.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}

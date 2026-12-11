import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { WalletProvider } from "@/components/WalletContext";
import { WalletModal } from "@/components/WalletModal";
import { TopNav } from "@/components/TopNav";
import { SiteFooter } from "@/components/SiteFooter";

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://saebyeok.web-three.net"),
  title: "Saebyeok — 부산 수산물 경매 외상 한도 자동 차단 원장",
  description:
    "부산 수산물 새벽 경매에서 개인, 합산, 시장 전체 3중 한도를 낙찰 순간 솔라나 프로그램으로 검사하고 15일 정산까지 지키는 온체인 원장.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko" className={inter.variable}>
      <head>
        <link
          rel="stylesheet"
          as="style"
          crossOrigin="anonymous"
          href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css"
        />
      </head>
      <body className="relative flex min-h-screen flex-col antialiased">
        <noscript>
          <style>{`.reveal{opacity:1;transform:none}.bar-fill{transform:none}.pp-flow-step{opacity:1!important;transform:none!important}.pp-vs-new{opacity:1!important;transform:none!important}`}</style>
        </noscript>
        <WalletProvider>
          <TopNav />
          <main className="relative z-10 flex-1">{children}</main>
          <SiteFooter />
          <WalletModal />
        </WalletProvider>
      </body>
    </html>
  );
}

import type { Metadata } from "next";
import {
  Space_Grotesk,
  Noto_Sans_KR,
  JetBrains_Mono,
} from "next/font/google";
import "./globals.css";
import { WalletProvider } from "@/components/WalletContext";
import { WalletModal } from "@/components/WalletModal";
import { NoomoAmbientCanvas } from "@/components/NoomoAmbientCanvas";
import { TopNav } from "@/components/TopNav";
import { SiteFooter } from "@/components/SiteFooter";

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-space-grotesk",
  display: "swap",
});

const notoSansKr = Noto_Sans_KR({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-noto-sans-kr",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://saebyeok.web-three.net"),
  title: "새벽 (saebyeok) — 한도 넘으면 경매 순간 막는 부산 어시장 외상 원장",
  description:
    "부산공동어시장 위판 외상 한도를 개인 한도, 연계 한도(동일 자금주), 시장 총한도 3중 게이트로 강제하고 선·후순위 워터폴을 자동 정산하는 RWA 원장.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="ko"
      className={`${spaceGrotesk.variable} ${notoSansKr.variable} ${jetbrainsMono.variable}`}
    >
      <body className="relative flex min-h-screen flex-col antialiased">
        <noscript>
          <style>{`.reveal{opacity:1;transform:none}.bar-fill{transform:none}`}</style>
        </noscript>
        <NoomoAmbientCanvas />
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

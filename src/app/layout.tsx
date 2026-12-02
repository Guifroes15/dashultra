import type { Metadata } from "next";
import { Montserrat } from "next/font/google";
import "./globals.css";

// Montserrat: geométrica como a marca Ultra
const montserrat = Montserrat({ variable: "--font-brand", subsets: ["latin"], weight: ["300", "400", "500", "600", "700", "800"] });

export const metadata: Metadata = {
  title: "Ultra · Gestão de Frota",
  description: "Disponibilidade e manutenção da frota do Grupo Ultra Engenharia",
  robots: { index: false, follow: false },
  icons: { icon: "/brand/ultra-icone.png" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" suppressHydrationWarning className={montserrat.variable}>
      <body>{children}</body>
    </html>
  );
}

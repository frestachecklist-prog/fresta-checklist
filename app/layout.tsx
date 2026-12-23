import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Fresta Checklist — Checklist e ordens de serviço para qualquer operação",
  description:
    "Checklist e ordens de serviço para qualquer operação: oficina, laudo técnico, manutenção e mais. Você monta os modelos do seu jeito.",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/favicon.ico", apple: "/icon-192.png" },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}

import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Fresta Checklist — Checklist e ordens de serviço',
  description: 'Plataforma de checklist e ordens de serviço para qualquer operação: oficina, laudo técnico, inspeção, manutenção, construção e limpeza.',
  icons: { icon: '/favicon.ico', apple: '/icon-192.png' },
  manifest: '/manifest.webmanifest',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}

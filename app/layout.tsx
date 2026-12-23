import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Fresta Checklist — Ordens de Serviço para oficinas',
  description: 'Checklist e ordens de serviço para oficinas: clientes, veículos, agenda e financeiro.',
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

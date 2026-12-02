import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Tavolo Platform Admin | SaaS Control Plane',
  description: 'Multi-tenant restaurant & hotel operations, billing, and WhatsApp Marketing Hub.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="antialiased min-h-screen bg-[#F8F9FA] text-[#111111]">
        {children}
      </body>
    </html>
  );
}

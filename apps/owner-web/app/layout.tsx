import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'QR TAVOLO — Owner & Manager Dashboard',
  description: 'Restaurant management, live orders, menu 86 controls, and analytics',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="antialiased min-h-screen bg-[#F8F9FA] text-[#111111]">{children}</body>
    </html>
  );
}

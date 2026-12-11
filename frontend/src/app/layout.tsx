import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Hidden Word Duel',
  description: 'Race your opponent to guess the hidden word.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

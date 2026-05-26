import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Restaurant Grader — Free Online Presence Audit',
  description:
    'Get a free audit of your restaurant\'s Google Business Profile, reviews, and online ordering presence. See how you compare to local competitors.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen">{children}</body>
    </html>
  );
}

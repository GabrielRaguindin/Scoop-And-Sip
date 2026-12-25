import { Nunito } from 'next/font/google';
import { Suspense } from 'react';
import AppHeader from '@/components/AppHeader';
import ServiceWorker from '@/components/ServiceWorker';
import StorageGuard from '@/components/StorageGuard';
import '@/styles/globals.css';

const nunito = Nunito({ subsets: ['latin'] });
export const metadata = { title: 'Scoop and Sip' };

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className={nunito.className}>
        <ServiceWorker />
        <Suspense><AppHeader /></Suspense>
        <StorageGuard>{children}</StorageGuard>
      </body>
    </html>
  );
}
import { Nunito } from 'next/font/google';
import AppHeader from '@/components/AppHeader';
import StorageGuard from '@/components/StorageGuard';
import '@/styles/globals.css';

const nunito = Nunito({ subsets: ['latin'] });
export const metadata = { title: 'Scoop and Sip' };

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className={nunito.className}>
        <AppHeader />
        <StorageGuard>{children}</StorageGuard>
      </body>
    </html>
  );
}

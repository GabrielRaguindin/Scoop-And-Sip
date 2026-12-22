import Image from 'next/image';
import { MENU_SEED } from '@/lib/menuSeed';

export default function Home() {
  return (
    <main style={{ padding: '1.5rem' }}>
      <Image src="/SnSlogo.jpg" alt="Scoop and Sip" width={160} height={160} priority />
      <h1>Scoop and Sip</h1>
      <p>{MENU_SEED.length} menu items loaded</p>
    </main>
  );
}
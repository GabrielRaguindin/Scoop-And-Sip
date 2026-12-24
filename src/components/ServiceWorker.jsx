'use client';
import { useEffect } from 'react';

// Production only: cached files would fight hot reload in development.
export default function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    const warm = () => navigator.serviceWorker.ready.then((r) => r.active?.postMessage('warm'));
    navigator.serviceWorker.register('/sw.js').then(warm).catch((e) => console.warn('Offline support unavailable', e));
    window.addEventListener('online', warm);
    return () => window.removeEventListener('online', warm);
  }, []);
  return null;
}

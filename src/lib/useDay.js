'use client';
import { useCallback, useEffect, useState } from 'react';
import { loadDay } from './storage';

// null until mounted: localStorage does not exist during server rendering.
export function useDay() {
  const [day, setDay] = useState(null);
  const reload = useCallback(() => {
    try { setDay(loadDay()); } catch { setDay(null); window.dispatchEvent(new Event('sns-corrupt')); }
  }, []);
  useEffect(() => {
    reload();
    window.addEventListener('storage', reload); // changes from other tabs
    return () => window.removeEventListener('storage', reload);
  }, [reload]);
  return [day, reload];
}

export const money = (n) => `₱${Number(n).toFixed(2)}`;
export const when = (iso) => new Date(iso).toLocaleString('en-PH', { dateStyle: 'short', timeStyle: 'short' });

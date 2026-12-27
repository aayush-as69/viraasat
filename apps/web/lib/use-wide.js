'use client';
import { useEffect, useState } from 'react';

/** True when the screen is at least `min` pixels wide (two-pane layouts). False during server rendering. */
export function useWide(min = 900) {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(`(min-width: ${min}px)`);
    const on = () => setWide(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [min]);
  return wide;
}

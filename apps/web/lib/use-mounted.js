'use client';
import { useEffect, useState } from 'react';

/** False during the server render and the first client render, true after. Use it before checks that
 * only the browser can answer (storage, speech, crypto), so both renders produce the same markup. */
export function useMounted() {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m;
}

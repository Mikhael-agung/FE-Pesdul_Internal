import { useEffect, useState } from 'react';

/** Waktu sekarang yang di-update berkala (untuk "sudah X menit"). */
export const useNow = (ms = 30_000) => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
};

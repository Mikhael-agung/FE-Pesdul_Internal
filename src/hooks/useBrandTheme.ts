import { useEffect } from 'react';
import { brandVars } from '../lib/branding';

/** Pasang warna usaha di seluruh aplikasi. Tanpa warna, tema bawaan dipakai. */
export const useBrandTheme = (color: string | null | undefined) => {
  useEffect(() => {
    const root = document.documentElement;
    const vars = Object.entries(brandVars(color));
    for (const [name, value] of vars) root.style.setProperty(name, value);
    return () => {
      for (const [name] of vars) root.style.removeProperty(name);
    };
  }, [color]);
};

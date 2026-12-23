type Rgb = [number, number, number];

const WHITE = '#ffffff';
const BLACK = '#000000';
const INK = '#1a2126';
const NIGHT = '#1c2429';
/** Batas kontras teks WCAG AA. */
const READABLE = 4.5;

export const DEFAULT_COLOR = '#c64600';
export const isHexColor = (text: string) => /^#[0-9a-f]{6}$/i.test(text);

const toRgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
const mix = (from: string, to: string, amount: number) => {
  const target = toRgb(to);
  return `#${toRgb(from).map((c, i) => Math.round(c + (target[i] - c) * amount).toString(16).padStart(2, '0')).join('')}`;
};
const luminance = (hex: string) => {
  const [r, g, b] = toRgb(hex).map((c) => (c / 255 <= 0.03928 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
};
/** Geser warna ke arah `toward` sampai terbaca di atas `background`. */
const readableOn = (background: string, color: string, toward: string) => {
  for (let amount = 0; amount < 1; amount += 0.06) {
    const candidate = mix(color, toward, amount);
    if (contrast(candidate, background) >= READABLE) return candidate;
  }
  return toward;
};

/** Variabel warna dari satu warna usaha. Warna apa pun yang dipilih pemilik, teksnya tetap terbaca. */
export function brandVars(color: string | null | undefined): Record<string, string> {
  if (!color || !isHexColor(color)) return {};
  const onColor = contrast(color, WHITE) >= READABLE ? WHITE : contrast(color, INK) >= contrast(color, WHITE) ? INK : WHITE;
  const tint = mix(color, WHITE, 0.86);
  return {
    '--color-primary-container': color,
    '--color-on-primary': onColor,
    '--color-primary-hover': mix(color, onColor === WHITE ? BLACK : WHITE, 0.16),
    '--color-secondary-fixed': tint,
    '--color-primary': readableOn(tint, color, BLACK),
    '--color-ember': readableOn(NIGHT, color, WHITE),
  };
}

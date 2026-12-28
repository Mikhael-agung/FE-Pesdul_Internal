import type { Addon, AddonGroup } from './types';
import { text } from './language';

export const isSoldOut = (addon: Addon) => addon.is_available === false;

/** "Wajib, pilih 1" / "Opsional, maks. 2" */
export function limitText({ min_select: min, max_select: max }: AddonGroup) {
  if (min === 0) return text.menu.optionalUpTo(max);
  return text.menu.requiredChoose(min === max ? max : `${min}–${max}`);
}

const chosenIn = (group: AddonGroup, selected: number[]) =>
  group.addons.filter((addon) => selected.includes(addon.id) && !isSoldOut(addon));

export const isGroupFull = (group: AddonGroup, selected: number[]) => chosenIn(group, selected).length >= group.max_select;

export function toggleAddon(group: AddonGroup, selected: number[], addonId: number): number[] {
  const isSingle = group.max_select === 1;
  if (selected.includes(addonId)) {
    return isSingle && group.min_select > 0 ? selected : selected.filter((id) => id !== addonId);
  }
  if (isSingle) {
    const groupIds = group.addons.map((addon) => addon.id);
    return [...selected.filter((id) => !groupIds.includes(id)), addonId];
  }
  return isGroupFull(group, selected) ? selected : [...selected, addonId];
}

/** Jumlah pilihan di tiap grup sesuai batasnya. Batas bisa berubah setelah pesanan dibuat. */
export const isSelectionValid = (groups: AddonGroup[], selected: number[]) =>
  groups.every((group) => {
    const count = chosenIn(group, selected).length;
    return count >= group.min_select && count <= group.max_select;
  });

/** Pilihan yang masih dijual. Yang habis atau sudah dihapus ikut gugur. */
export const pickAddons = (groups: AddonGroup[], selected: number[]) => groups.flatMap((group) => chosenIn(group, selected));

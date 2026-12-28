import { isGroupFull, isSoldOut, limitText, toggleAddon } from '../lib/addons';
import { rupiah } from '../lib/format';
import type { AddonGroup } from '../lib/types';
import { Icon } from './ui';
import { text } from '../lib/language';

export function AddonPicker({ groups, selected, onChange }: { groups: AddonGroup[]; selected: number[]; onChange: (ids: number[]) => void }) {
    return groups.map((group) => {
        const isSingle = group.max_select === 1;
        const isFull = isGroupFull(group, selected);
        const role = isSingle && group.min_select > 0 ? 'radio' : 'checkbox';
        return (
            <section key={group.id} className="flex flex-col gap-2">
                <div className="flex items-baseline justify-between gap-2">
                    <h3 className="text-sm font-bold">{group.name}</h3>
                    <span className="text-xs text-on-surface-variant">{limitText(group)}</span>
                </div>
                <div role={role === 'radio' ? 'radiogroup' : 'group'} aria-label={group.name} className="flex flex-col gap-2">
                    {group.addons.map((addon) => {
                        const soldOut = isSoldOut(addon);
                        const isChecked = !soldOut && selected.includes(addon.id);
                        const checkedIcon = isSingle ? 'radio_button_checked' : 'check_box';
                        const emptyIcon = isSingle ? 'radio_button_unchecked' : 'check_box_outline_blank';
                        return (
                            <button
                                key={addon.id}
                                type="button"
                                role={role}
                                aria-checked={isChecked}
                                disabled={soldOut || (!isSingle && !isChecked && isFull)}
                                onClick={() => onChange(toggleAddon(group, selected, addon.id))}
                                className={`flex min-h-11 items-center gap-3 rounded-md px-3 py-2 text-left text-sm disabled:opacity-50 ${isChecked ? 'bg-secondary-fixed ring-2 ring-primary' : 'bg-surface-container-low'}`}
                            >
                                <Icon name={isChecked ? checkedIcon : emptyIcon} />
                                <span className="min-w-0 flex-1 font-semibold">{addon.name}</span>
                                <span className="shrink-0 text-xs">{soldOut ? text.common.soldOut : addon.price > 0 ? `+${rupiah(addon.price)}` : text.common.free}</span>
                            </button>
                        );
                    })}
                </div>
            </section>
        );
    });
}

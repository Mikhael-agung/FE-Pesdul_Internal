import { addonText, rupiah, spiceLabel } from '../lib/format';
import type { OrderItem } from '../lib/types';
import { text } from '../lib/language';

type Item = Pick<OrderItem, 'name' | 'qty' | 'spice_level' | 'note' | 'subtotal' | 'refunded_qty'> & { addons: { group_name: string; name: string }[] };

/** Isi pesanan di dialog rincian, dengan harga per barisnya. */
export function OrderItems({ items }: { items: Item[] }) {
    return (
        <ul className="divide-y divide-surface-container-high rounded-lg bg-surface-container-low px-4">
            {items.map((item, itemIndex) => (
                <li key={itemIndex} className="flex items-start justify-between gap-3 py-3 text-sm">
                    <div className="min-w-0 wrap-anywhere">
                        <p className="font-semibold">
                            {item.qty}× {item.name}
                            {spiceLabel(item.spice_level) && (
                                <span className="ml-2 rounded bg-secondary-fixed px-1.5 py-0.5 text-[11px] font-bold text-primary">{spiceLabel(item.spice_level)}</span>
                            )}
                        </p>
                        {item.addons.length > 0 && <p className="mt-0.5 text-xs text-on-surface-variant">{addonText(item.addons)}</p>}
                        {!!item.refunded_qty && <p className="mt-1 text-xs font-bold text-error">{text.refund.refundedCount(item.refunded_qty)}</p>}
                        {item.note && <p className="mt-0.5 text-xs italic text-on-surface-variant">“{item.note}”</p>}
                    </div>
                    <span className="shrink-0 text-on-surface-variant">{rupiah(item.subtotal)}</span>
                </li>
            ))}
        </ul>
    );
}

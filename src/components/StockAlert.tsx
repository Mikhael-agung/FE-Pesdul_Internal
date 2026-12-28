import { useState } from 'react';
import { motion } from 'motion/react';
import { Link, useLocation } from 'react-router-dom';
import { useStaff } from '../auth/StaffAuth';
import type { BranchLowStock } from '../hooks/useLowStock';
import { EASE_OUT } from '../lib/motion';
import { Icon } from './ui';
import { text } from '../lib/language';

const STOCK_PATH = '/admin/stok';
const DISMISSED_KEY = 'pesduls_stock_alert_dismissed';
const MAX_NAMES = 4;
const actionClass = 'press inline-flex h-11 items-center rounded-lg px-4 text-[15px] font-bold';

const readDismissed = () => JSON.parse(sessionStorage.getItem(DISMISSED_KEY) ?? '[]') as string[];

/**
 * Kunci yang sudah ditutup tidak tampil lagi. Isinya tanggal, jumlah stok yang diisi, dan habis atau belum,
 * jadi menu yang ditambah stoknya lalu menipis lagi tetap diperingatkan.
 */
function toNotice(stock: BranchLowStock, dismissed: string[], canFill: boolean) {
    const prefix = `${stock.date}:${stock.branchCode}`;
    if (stock.needs_stock) {
        const message = `${text.stock.notFilled}${canFill ? '' : ` ${text.stock.askAdmin}`}`;
        return { keys: [`${prefix}:kosong`].filter((key) => !dismissed.includes(key)), text: message };
    }
    const items = stock.items
        .map((item) => ({ ...item, key: `${prefix}:${item.menu_id}:${item.stock}:${item.remaining === 0 ? 'habis' : 'sedikit'}` }))
        .filter((item) => !dismissed.includes(item.key));
    const names = items.slice(0, MAX_NAMES).map((item) => `${item.name} ${item.remaining === 0 ? text.stock.itemSoldOut : text.stock.itemLeft(item.remaining)}`);
    if (items.length > MAX_NAMES) names.push(text.stock.andMore(items.length - MAX_NAMES));
    return { keys: items.map((item) => item.key), text: names.join(', ') };
}

/** Peringatan stok menipis di atas halaman. Muncul lagi hanya kalau ada yang baru. */
export function StockAlert({ stocks }: { stocks: BranchLowStock[] }) {
    const { staff } = useStaff();
    const { pathname } = useLocation();
    const [dismissed, setDismissed] = useState(readDismissed);
    const canFill = staff?.role === 'admin' || staff?.role === 'super_admin';

    const notices = stocks.map((stock) => ({ ...toNotice(stock, dismissed, canFill), branchCode: stock.branchCode, branchName: stock.branchName })).filter((notice) => notice.keys.length > 0);
    if (notices.length === 0) return null;

    const dismiss = () => {
        const next = [...dismissed, ...notices.flatMap((notice) => notice.keys)];
        sessionStorage.setItem(DISMISSED_KEY, JSON.stringify(next));
        setDismissed(next);
    };

    return (
        <motion.section
            aria-label={text.stock.alert}
            initial={{ y: -12, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ duration: 0.25, ease: EASE_OUT }}
            className="mb-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 rounded-2xl bg-late py-3 pl-4 pr-2 text-on-late"
        >
            <div role="status" className="flex min-w-0 flex-1 basis-72 items-start gap-3">
                <Icon name="inventory_2" />
                <div className="min-w-0 text-[15px] wrap-anywhere">
                    <p className="font-extrabold">{text.stock.check}</p>
                    {notices.map((notice) => (
                        <p key={notice.branchCode ?? 'cabang-ini'}>
                            {notice.branchName && <strong>{notice.branchName}: </strong>}
                            {notice.text}
                        </p>
                    ))}
                </div>
            </div>
            <div className="ml-auto flex items-center gap-1">
                {canFill && pathname !== STOCK_PATH && (
                    <Link to={STOCK_PATH} className={`${actionClass} bg-on-late text-white`}>
                        {text.stock.fill}
                    </Link>
                )}
                <button type="button" onClick={dismiss} className={`${actionClass} hover:bg-on-late/10`}>
                    {text.common.close}
                </button>
            </div>
        </motion.section>
    );
}

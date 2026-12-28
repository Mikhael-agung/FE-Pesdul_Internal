import { useRef, useState, type ReactNode } from 'react';
import { rupiah } from '../lib/format';
import { menuPhoto, showDefaultPhoto } from '../lib/menuPhotos';
import { stockLeft, type Line } from '../lib/orderEdit';
import { matchesSearch } from '../lib/search';
import type { CashierMenu } from '../lib/types';
import { MenuSearch } from './MenuSearch';
import { Empty, Icon } from './ui';
import { text } from '../lib/language';

type Actions = { onAdd: (menu: CashierMenu) => void; onTakeOne: (menu: CashierMenu) => void };

/** Seluruh kotak bisa ditekan untuk menambah. Tombol kurang berada di atasnya, bukan di dalamnya. */
function MenuBox({ menu, lines, isFull, onAdd, onTakeOne }: { menu: CashierMenu; lines: Line[]; isFull: boolean } & Actions) {
    const left = stockLeft(menu, lines);
    const inCart = lines.filter((line) => line.menuId === menu.id).reduce((sum, line) => sum + line.qty, 0);
    const isOut = left <= 0;

    return (
        <li className="relative">
            <button
                data-testid="menu-card"
                onClick={() => onAdd(menu)}
                disabled={isOut || isFull}
                className={`press flex h-full w-full flex-col gap-2 rounded-xl bg-surface-container-lowest p-2 text-left disabled:cursor-not-allowed ${inCart ? 'ring-3 ring-primary-container' : ''}`}
            >
                <img
                    src={menuPhoto(menu.image_url)}
                    onError={showDefaultPhoto}
                    alt=""
                    width={160}
                    height={120}
                    loading="lazy"
                    className={`aspect-4/3 h-auto w-full rounded-lg bg-surface-container-low object-cover ${isOut ? 'opacity-60 grayscale' : ''}`}
                />
                <span className="text-[15px] font-bold leading-tight wrap-anywhere">{menu.name}</span>
                <span className="mt-auto flex flex-wrap items-baseline justify-between gap-x-2">
                    <span className="digits font-extrabold">{rupiah(menu.price)}</span>
                    <span className={`text-[13px] font-semibold ${isOut ? 'text-error' : 'text-on-surface-variant'}`}>{isOut ? text.common.soldOut : text.common.left(left)}</span>
                </span>
            </button>
            {inCart > 0 && (
                <div className="pointer-events-none absolute right-3 top-3 flex h-11 items-center rounded-lg bg-primary-container text-on-primary">
                    <button onClick={() => onTakeOne(menu)} aria-label={text.emergency.removeOne(menu.name)} className="pointer-events-auto flex h-11 w-11 items-center justify-center rounded-lg">
                        <Icon name="remove" />
                    </button>
                    <span data-testid="menu-count" className="digits min-w-8 pr-2.5 text-center text-lg font-extrabold">
                        {inCart}
                    </span>
                </div>
            )}
        </li>
    );
}

/** Kotak-kotak menu langsung di halaman. Pencarian dan kategori tetap di atasnya, hanya kotaknya yang bergulir. */
export function OfflineMenu({ menus, lines, isFull, onAdd, onTakeOne, children }: { menus: CashierMenu[]; lines: Line[]; isFull: boolean; /** Keterangan di atas kotak-kotaknya. */ children: ReactNode } & Actions) {
    const [search, setSearch] = useState('');
    const [categoryId, setCategoryId] = useState<number | null>(null);
    const region = useRef<HTMLDivElement>(null);
    const categories = [...new Map(menus.flatMap((menu) => (menu.category ? [[menu.category.id, menu.category.name] as const] : [])))];
    // Kategori yang dipilih bisa hilang saat data menu diperbarui.
    const chosenId = categories.some(([id]) => id === categoryId) ? categoryId : null;
    const found = menus.filter((menu) => (chosenId === null || menu.category?.id === chosenId) && matchesSearch(menu.name, search));
    const showFromTop = () => region.current?.scrollTo(0, 0);

    return (
        <>
            <div className="flex flex-col gap-2 py-3">
                <MenuSearch
                    value={search}
                    onChange={(value) => {
                        setSearch(value);
                        showFromTop();
                    }}
                />
                {categories.length > 1 && (
                    <div role="group" aria-label={text.common.category} className="-mx-4 flex gap-2 overflow-x-auto px-4 lg:mx-0 lg:px-0">
                        {[[null, text.common.all] as const, ...categories].map(([id, name]) => (
                            <button
                                key={id}
                                aria-pressed={chosenId === id}
                                onClick={() => {
                                    setCategoryId(id);
                                    showFromTop();
                                }}
                                className={`h-11 shrink-0 rounded-lg px-4 text-sm font-bold ${chosenId === id ? 'bg-primary text-on-primary' : 'bg-surface-container-lowest'}`}
                            >
                                {name}
                            </button>
                        ))}
                    </div>
                )}
            </div>
            {/* relative: isinya ikut terpotong di sini, termasuk angka di atas kotaknya. */}
            <div ref={region} data-testid="menu-region" className="relative -mx-4 flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain px-4 pb-4 lg:-mx-1 lg:px-1">
                {children}
                {found.length === 0 && <Empty icon="search_off" text={text.common.menuNotFound} />}
                <ul className="grid grid-cols-2 gap-2.5 pt-1 sm:grid-cols-3 sm:gap-3 lg:grid-cols-[repeat(auto-fill,minmax(8.75rem,1fr))]">
                    {found.map((menu) => (
                        <MenuBox key={menu.id} menu={menu} lines={lines} isFull={isFull} onAdd={onAdd} onTakeOne={onTakeOne} />
                    ))}
                </ul>
            </div>
        </>
    );
}

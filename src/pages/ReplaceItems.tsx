import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { api, detailedError, parseError } from '../lib/api';
import { isSelectionValid, pickAddons } from '../lib/addons';
import { rupiah, spiceLabel } from '../lib/format';
import { estimateTotal, hasOptions, lineProblem, MAX_QTY, stockLeft, toLines, toPayload, withAgreedPrices, type Line } from '../lib/orderEdit';
import { matchesSearch } from '../lib/search';
import type { CashierMenu, StaffOrder } from '../lib/types';
import { AddonPicker } from '../components/AddonPicker';
import { MenuSearch } from '../components/MenuSearch';
import { Alert, buttonGhost, buttonPrimary, Empty, ErrorBox, Icon, inputClass, Loading, Modal } from '../components/ui';
import { text } from '../lib/language';

const iconButton = 'flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-surface-container-lowest disabled:opacity-40';

export function MenuList({ menus, lines, replacing, onPick, onBack }: { menus: CashierMenu[]; lines: Line[]; replacing: Line | null; onPick: (menu: CashierMenu) => void; onBack: () => void }) {
    const [search, setSearch] = useState('');
    const found = menus.filter((menu) => matchesSearch(menu.name, search));
    return (
        <div className="flex flex-col gap-3">
            <p className="text-sm font-semibold">{replacing ? text.replace.replacementFor(replacing.name) : text.replace.addFood}</p>
            <MenuSearch value={search} onChange={setSearch} />
            {found.length === 0 && <Empty icon="search_off" text={text.common.menuNotFound} />}
            <ul className="flex flex-col gap-2">
                {found.map((menu) => {
                    const left = stockLeft(menu, lines, replacing?.key);
                    return (
                        <li key={menu.id}>
                            <button
                                onClick={() => onPick(menu)}
                                disabled={left <= 0}
                                className="flex min-h-12 w-full items-center gap-3 rounded-md bg-surface-container-low px-4 py-2 text-left text-sm disabled:opacity-50"
                            >
                                <span className="min-w-0 flex-1 font-semibold">{menu.name}</span>
                                <span className="shrink-0 text-xs text-on-surface-variant">{left > 0 ? text.common.left(left) : text.common.soldOut}</span>
                                <span className="shrink-0 font-semibold">{rupiah(menu.price)}</span>
                            </button>
                        </li>
                    );
                })}
            </ul>
            <button onClick={onBack} className={buttonGhost}>
                {text.common.back}
            </button>
        </div>
    );
}

export function Options({ menu, line, onUse, onBack, isNew = false }: { menu: CashierMenu; line: Line; onUse: (line: Line) => void; onBack: () => void; /** Belum ada di pesanan: tombolnya menyebut harga yang ditambahkan. */ isNew?: boolean }) {
    const [spice, setSpice] = useState(menu.has_spice_level ? line.spice : null);
    const [selected, setSelected] = useState(() => pickAddons(menu.addon_groups, line.addons.flatMap((addon) => addon.id ?? [])).map((addon) => addon.id));
    const [note, setNote] = useState(line.note);
    const changed: Line = { ...line, spice, note, addons: pickAddons(menu.addon_groups, selected).map(({ id, name, price }) => ({ id, name, price })) };
    const isReady = (!menu.has_spice_level || spice !== null) && isSelectionValid(menu.addon_groups, selected);

    return (
        <div className="flex flex-col gap-4">
            <p className="font-headline font-bold">{menu.name}</p>
            {menu.has_spice_level && (
                <div className="flex flex-col gap-2">
                    <p className="text-sm font-bold">{text.menu.spiceLevel}</p>
                    <div className="flex flex-wrap gap-2">
                        {menu.spice_levels.map((level) => (
                            <button
                                key={level}
                                aria-pressed={spice === level}
                                onClick={() => setSpice(level)}
                                className={`h-11 rounded-md px-4 text-sm font-bold ${spice === level ? 'bg-primary text-on-primary' : 'bg-surface-container-low'}`}
                            >
                                Level {level}
                            </button>
                        ))}
                    </div>
                </div>
            )}
            <AddonPicker groups={menu.addon_groups} selected={selected} onChange={setSelected} />
            <label className="flex flex-col gap-1.5 text-sm font-semibold">
                {text.common.note}
                <input value={note} onChange={(event) => setNote(event.target.value)} maxLength={200} className={inputClass} />
            </label>
            <div className={`grid gap-2 ${isNew ? 'grid-cols-[auto_minmax(0,1fr)]' : 'grid-cols-2'}`}>
                <button onClick={onBack} className={buttonGhost}>
                    {isNew ? text.common.cancel : text.common.back}
                </button>
                <button onClick={() => onUse(changed)} disabled={!isReady} className={buttonPrimary}>
                    {isNew ? text.replace.addFor(rupiah(estimateTotal([changed]))) : text.replace.use}
                </button>
            </div>
        </div>
    );
}

type View = { name: 'lines' } | { name: 'menus'; replacing: Line | null } | { name: 'options'; menu: CashierMenu; line: Line };

/** Ganti isi pesanan kasir sebelum dibayar. Seluruh isi baru dikirim sekaligus, harga akhirnya dari BE. */
export default function ReplaceItems({ order, onClose, onSaved }: { order: StaffOrder; onClose: () => void; onSaved: (order: StaffOrder) => void }) {
    const [lines, setLines] = useState(() => toLines(order.items));
    const [view, setView] = useState<View>({ name: 'lines' });
    const [errorMessage, setErrorMessage] = useState('');

    const menusQuery = useQuery({
        queryKey: ['cashier-menus'],
        queryFn: async () => (await api.get('/internal/cashier/menus')).data.data as CashierMenu[],
        select: (menus) => withAgreedPrices(menus, order.items),
        staleTime: 0,
    });

    const save = useMutation({
        mutationFn: async () => (await api.put(`/internal/orders/${order.code}/items`, { items: toPayload(lines) })).data.data as StaffOrder,
        onSuccess: onSaved,
        onError: (error) => {
            setErrorMessage(detailedError(error));
            if (parseError(error).code === 'STOCK_INSUFFICIENT') menusQuery.refetch();
        },
    });

    const showLines = () => setView({ name: 'lines' });
    const update = (line: Line) => {
        setErrorMessage('');
        setLines((current) => (current.some((other) => other.key === line.key) ? current.map((other) => (other.key === line.key ? line : other)) : [...current, line]));
        showLines();
    };
    const remove = (key: number) => {
        setErrorMessage('');
        setLines((current) => current.filter((line) => line.key !== key));
    };
    const pick = (menu: CashierMenu, replacing: Line | null) => {
        const key = replacing?.key ?? Math.max(-1, ...lines.map((line) => line.key)) + 1;
        const line: Line = { key, menuId: menu.id, name: menu.name, price: menu.price, qty: replacing?.qty ?? 1, spice: null, note: '', addons: [] };
        if (hasOptions(menu)) setView({ name: 'options', menu, line });
        else update(line);
    };

    const menus = new Map(menusQuery.data?.map((menu) => [menu.id, menu]));
    const problems = new Map(lines.map((line) => [line.key, lineProblem(line, menus.get(line.menuId), lines)]));
    const canSave = !!menusQuery.data && lines.length > 0 && [...problems.values()].every((problem) => problem === null);

    return (
        <Modal title={text.replace.title} onClose={onClose} wide>
            {menusQuery.isLoading && <Loading />}
            {menusQuery.isError && !menusQuery.data && <ErrorBox onRetry={() => menusQuery.refetch()} />}

            {menusQuery.data && view.name === 'menus' && (
                <MenuList menus={menusQuery.data} lines={lines} replacing={view.replacing} onPick={(menu) => pick(menu, view.replacing)} onBack={showLines} />
            )}
            {view.name === 'options' && <Options menu={view.menu} line={view.line} onUse={update} onBack={showLines} />}

            {menusQuery.data && view.name === 'lines' && (
                <div className="flex flex-col gap-4">
                    {lines.length === 0 && <Empty icon="restaurant_menu" text={text.replace.empty} />}
                    <ul className="flex flex-col gap-2">
                        {lines.map((line) => {
                            const menu = menus.get(line.menuId);
                            const problem = problems.get(line.key);
                            const options = [spiceLabel(line.spice), ...line.addons.map((addon) => addon.name)].filter(Boolean).join(', ');
                            return (
                                <li key={line.key} data-testid="edit-line" className="flex flex-col gap-2 rounded-lg bg-surface-container-low p-3">
                                    <div className="flex items-center gap-2">
                                        <div className="min-w-0 flex-1 wrap-anywhere">
                                            <p className="text-sm font-semibold">{line.name}</p>
                                            {options && <p className="text-xs text-on-surface-variant">{options}</p>}
                                            {line.note && <p className="text-xs italic text-on-surface-variant">“{line.note}”</p>}
                                        </div>
                                        <button onClick={() => update({ ...line, qty: line.qty - 1 })} disabled={line.qty <= 1} aria-label={text.replace.decreaseQuantity(line.name)} className={iconButton}>
                                            <Icon name="remove" />
                                        </button>
                                        <span className="w-6 text-center font-bold">{line.qty}</span>
                                        <button
                                            onClick={() => update({ ...line, qty: line.qty + 1 })}
                                            disabled={!menu || line.qty >= MAX_QTY || stockLeft(menu, lines) <= 0}
                                            aria-label={text.replace.increaseQuantity(line.name)}
                                            className={iconButton}
                                        >
                                            <Icon name="add" />
                                        </button>
                                    </div>
                                    {problem && <p className="text-xs font-bold text-error">{problem}</p>}
                                    <div className="flex gap-2 text-xs font-semibold">
                                        <button onClick={() => setView({ name: 'menus', replacing: line })} aria-label={text.replace.changeItem(line.name)} className="h-11 flex-1 rounded-md bg-surface-container-lowest">
                                            {text.replace.change}
                                        </button>
                                        <button
                                            onClick={() => menu && setView({ name: 'options', menu, line })}
                                            disabled={!menu}
                                            aria-label={text.common.edit(line.name)}
                                            className="h-11 flex-1 rounded-md bg-surface-container-lowest disabled:opacity-40"
                                        >
                                            {text.common.editShort}
                                        </button>
                                        <button onClick={() => remove(line.key)} aria-label={text.common.delete(line.name)} className="h-11 flex-1 rounded-md bg-surface-container-lowest text-error">
                                            {text.replace.remove}
                                        </button>
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                    <button onClick={() => setView({ name: 'menus', replacing: null })} className={buttonGhost}>
                        <Icon name="add" />
                        {text.replace.addFood}
                    </button>
                    <div className="flex items-center justify-between font-headline font-extrabold">
                        <span>{text.replace.estimate}</span>
                        <span>{rupiah(estimateTotal(lines))}</span>
                    </div>
                    {errorMessage && <Alert>{errorMessage}</Alert>}
                    <div className="grid grid-cols-2 gap-2">
                        <button onClick={onClose} className={buttonGhost}>
                            {text.common.cancel}
                        </button>
                        <button onClick={() => save.mutate()} disabled={!canSave || save.isPending} className={buttonPrimary}>
                            {save.isPending ? text.common.saving : text.common.save}
                        </button>
                    </div>
                </div>
            )}
        </Modal>
    );
}

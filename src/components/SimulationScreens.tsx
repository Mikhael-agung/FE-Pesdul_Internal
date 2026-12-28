import type { ReactNode } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { rupiah } from '../lib/format';
import { ADDON_KEYS, ADDON_PRICES, addonsOf, LEVELS, levelOf, menuOf, ORDERS_BEFORE, REVENUE_BEFORE, SAMPLE_MENUS, type SampleOrder, totalOf } from '../lib/simulation';
import type { LandingText } from '../lib/landingText';
import { BrandMark } from './BrandMark';
import { CountUp } from './CountUp';

type ScreenProps = {
    text: LandingText['screen'];
    order: SampleOrder;
    onChange: (changes: Partial<SampleOrder>) => void;
    onNext: () => void;
    onBack: () => void;
    onReplay: () => void;
};

/** Tombol yang memajukan cerita. Denyutnya menunjukkan apa yang bisa ditekan. */
function NextButton({ children, onClick }: { children: ReactNode; onClick: () => void }) {
    return (
        <button type="button" onClick={onClick} className="simulation-next press flex h-12 w-full shrink-0 items-center justify-center gap-2 rounded-lg bg-primary-container px-4 text-base font-bold text-on-primary">
            {children}
        </button>
    );
}

function Header({ title, detail }: { title: string; detail?: string }) {
    return (
        <div className="flex shrink-0 items-center gap-2 px-4 pb-2 pt-4 text-sm font-bold">
            <BrandMark company={{ name: title, logo_url: null }} size="calc(var(--unit) * 26)" />
            <span className="flex-1">{title}</span>
            {detail && <span className="rounded-md bg-on-surface px-2 py-1 text-xs text-white">{detail}</span>}
        </div>
    );
}

/** Kolom isian asli yang menutupi seluruh kotaknya, supaya keyboard dan pembaca layar mengenalinya. */
function Choice({ type, name, label, detail, checked, onChange }: { type: 'radio' | 'checkbox'; name: string; label: string; detail?: string; checked: boolean; onChange: (isChecked: boolean) => void }) {
    return (
        <label className={`relative flex min-h-10 flex-1 items-center justify-between gap-2 rounded-lg border-2 px-3 text-sm font-semibold has-focus-visible:outline-3 has-focus-visible:outline-primary ${checked ? 'border-primary bg-primary-fixed' : 'border-transparent bg-white'}`}>
            <input type={type} name={name} aria-label={label} checked={checked} onChange={(event) => onChange(event.target.checked)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
            <span>{label}</span>
            {detail && <span className="text-xs text-on-surface-variant">{detail}</span>}
        </label>
    );
}

const summary = ({ text, order }: Pick<ScreenProps, 'text' | 'order'>) =>
    [levelOf(order) && `Level ${levelOf(order)}`, ...addonsOf(order).map((addon) => text.addons[addon])].filter(Boolean).join(', ');

export function MenuScreen({ text, onChange, onNext }: ScreenProps) {
    return (
        <>
            <Header title={text.restaurant} detail={text.table} />
            <p className="call-name shrink-0 px-4 pb-2 pt-1 text-2xl">{text.chooseMenu}</p>
            <ul className="flex min-h-0 flex-1 flex-col gap-2 px-4 pb-4">
                {SAMPLE_MENUS.map((menu, index) => (
                    <li key={menu.id} className="min-h-0 flex-1">
                        <button
                            type="button"
                            disabled={!menu.isAvailable}
                            onClick={() => { onChange({ menuId: menu.id }); onNext(); }}
                            className={`press flex h-full w-full items-center gap-3 overflow-hidden rounded-lg bg-white pr-3 text-left disabled:cursor-not-allowed ${index === 0 ? 'simulation-next' : ''}`}
                        >
                            <img src={menu.photo} alt="" className={`h-full w-20 shrink-0 object-cover ${menu.isAvailable ? '' : 'opacity-50 grayscale'}`} />
                            <span className="min-w-0 flex-1">
                                <span className="block text-sm font-bold leading-tight">{menu.name}</span>
                                <span className="text-sm text-on-surface-variant">{menu.isAvailable ? rupiah(menu.price) : text.soldOut}</span>
                            </span>
                        </button>
                    </li>
                ))}
            </ul>
        </>
    );
}

export function DetailScreen({ text, order, onChange, onNext, onBack }: ScreenProps) {
    const menu = menuOf(order);
    return (
        <>
            <div className="relative min-h-0 flex-1">
                <img src={menu.photo} alt="" className="absolute inset-0 h-full w-full object-cover" />
                <button type="button" onClick={onBack} className="press absolute left-3 top-4 h-9 rounded-lg bg-white px-3 text-xs font-bold">{text.changeMenu}</button>
            </div>
            <div className="flex shrink-0 flex-col gap-2 px-4 pb-4 pt-3">
                <p className="call-name text-2xl">{menu.name}</p>
                {!menu.isDrink && (
                    <>
                        <p className="text-xs font-semibold text-on-surface-variant">{text.spiceLevel}</p>
                        <div className="flex gap-2">
                            {LEVELS.map((level) => <Choice key={level} type="radio" name="level" label={`Level ${level}`} checked={order.level === level} onChange={() => onChange({ level })} />)}
                        </div>
                        <p className="text-xs font-semibold text-on-surface-variant">{text.extras}</p>
                        {ADDON_KEYS.map((addon) => (
                            <Choice
                                key={addon} type="checkbox" name={addon} label={text.addons[addon]} detail={`+${rupiah(ADDON_PRICES[addon])}`} checked={order.addons.includes(addon)}
                                onChange={(isChecked) => onChange({ addons: isChecked ? [...order.addons, addon] : order.addons.filter((chosen) => chosen !== addon) })}
                            />
                        ))}
                    </>
                )}
                <NextButton onClick={onNext}>{text.add} {rupiah(totalOf(order))}</NextButton>
            </div>
        </>
    );
}

export function CheckoutScreen({ text, order, onChange, onNext }: ScreenProps) {
    const total = rupiah(totalOf(order));
    return (
        <>
            <Header title={text.restaurant} detail={text.table} />
            <div className="flex min-h-0 flex-1 flex-col gap-2 px-4 pb-4">
                <p className="call-name pt-1 text-2xl">{text.yourOrder}</p>
                <div className="rounded-lg bg-white p-3 text-sm">
                    <p className="font-bold">1x {menuOf(order).name}</p>
                    <p className="text-on-surface-variant">{summary({ text, order })}</p>
                    <p className="mt-3 flex justify-between border-t border-outline-variant pt-2 text-base font-bold"><span>{text.total}</span><span>{total}</span></p>
                </div>
                <p className="mt-2 text-xs font-semibold text-on-surface-variant">{text.paymentMethod}</p>
                <div className="flex flex-col gap-2">
                    <Choice type="radio" name="payment" label={text.payQris} checked={order.payment === 'qris'} onChange={() => onChange({ payment: 'qris' })} />
                    <Choice type="radio" name="payment" label={text.payCashier} checked={order.payment === 'cashier'} onChange={() => onChange({ payment: 'cashier' })} />
                </div>
                <div className="mt-auto"><NextButton onClick={onNext}>{order.payment === 'qris' ? text.pay : text.order} {total}</NextButton></div>
            </div>
        </>
    );
}

export function OrderScreen({ text, order, onNext }: ScreenProps) {
    return (
        <>
            <Header title={text.restaurant} detail={text.table} />
            <div className="flex min-h-0 flex-1 flex-col gap-3 px-4 pb-4 text-center">
                <div className="my-auto rounded-xl bg-white p-4">
                    <p className="text-sm font-bold">{text.showQr}</p>
                    <div aria-hidden className="mx-auto my-3 w-40"><QRCodeSVG value="PESDULS-SIMULASI-0042" className="h-auto w-full" /></div>
                    <p className="call-name digits text-3xl">0042</p>
                    <p className={`mx-auto mt-2 w-fit rounded-md px-2 py-1 text-xs font-bold ${order.payment === 'qris' ? 'bg-ready-container text-ready' : 'bg-primary-fixed text-primary'}`}>
                        {order.payment === 'qris' ? text.paid : text.payAtCashier(rupiah(totalOf(order)))}
                    </p>
                </div>
                <NextButton onClick={onNext}>{text.showToCashier}</NextButton>
            </div>
        </>
    );
}

function BoardSection({ title, tone, code, table, menuName }: { title: string; tone: string; code: string; table: string; menuName: string }) {
    return (
        <div>
            <p className={`rounded-t-sm px-3 py-2 text-sm font-bold text-white ${tone}`}>{title}</p>
            <div className="ticket flex items-center gap-3 px-3 py-3">
                <span className="call-name digits text-3xl">{code}</span>
                <span className="text-sm"><span className="block font-bold">{table}</span><span className="text-on-surface-variant">{menuName}</span></span>
            </div>
        </div>
    );
}

export function CashierScreen({ text, onNext }: ScreenProps) {
    return (
        <>
            <Header title={text.restaurant} detail={text.cashierBoard} />
            <div className="flex min-h-0 flex-1 flex-col gap-4 px-4 pb-4 pt-1">
                <NextButton onClick={onNext}>
                    <span aria-hidden className="icon" style={{ fontSize: 'calc(var(--unit) * 22)' }}>qr_code_scanner</span>
                    {text.scan}
                </NextButton>
                <BoardSection title={text.ready} tone="bg-ready" code="0039" table={text.table.replace('7', '3')} menuName="Es Campur" />
                <BoardSection title={text.cooking} tone="bg-inverse-surface" code="0040" table={text.table.replace('7', '12')} menuName="Mie Ayam" />
            </div>
        </>
    );
}

function KitchenTicket({ code, table, wait, isLate, menuName, note, children }: { code: string; table: string; wait: string; isLate?: boolean; menuName: string; note: string; children?: ReactNode }) {
    return (
        <li className="ticket flex flex-col">
            <div className={`flex items-end justify-between px-3 py-2 ${isLate ? 'bg-late text-on-late' : 'bg-surface-container-high'}`}>
                <span className="call-name digits text-3xl">{code}</span>
                <span className="text-sm font-bold">{wait}</span>
            </div>
            <div className="flex flex-1 flex-col gap-2 p-3">
                <span className="w-fit rounded-sm border-2 border-on-surface px-1.5 text-sm font-bold">{table}</span>
                <p className="text-base font-bold leading-tight">1x {menuName}</p>
                {note && <p className="text-sm leading-snug text-on-surface-variant">{note}</p>}
                {children && <div className="mt-auto pt-2">{children}</div>}
            </div>
        </li>
    );
}

export function KitchenScreen({ text, order, onNext }: ScreenProps) {
    return (
        <>
            <Header title={text.restaurant} />
            <div className="flex min-h-0 flex-1 flex-col px-4 pb-5">
                <p className="flex justify-between rounded-t-sm bg-inverse-surface px-3 py-2 text-sm font-bold text-white"><span>{text.kitchenQueue}</span><span>3</span></p>
                <ul className="grid min-h-0 flex-1 grid-cols-[1fr_1fr_1.25fr] gap-2">
                    <KitchenTicket code="0040" table={text.table.replace('7', '12')} wait={`11 ${text.minutes}`} isLate menuName="Mie Ayam" note="Level 1" />
                    <KitchenTicket code="0041" table={text.table.replace('7', '4')} wait={`8 ${text.minutes}`} menuName="Nasi Rendang" note={text.addons.rice} />
                    <KitchenTicket code="0042" table={text.table} wait={text.justIn} menuName={menuOf(order).name} note={summary({ text, order })}>
                        <NextButton onClick={onNext}>{text.finish}</NextButton>
                    </KitchenTicket>
                </ul>
            </div>
        </>
    );
}

export function ReportScreen({ text, order, onReplay }: ScreenProps) {
    const total = totalOf(order);
    const ranking = SAMPLE_MENUS.map((menu) => ({ ...menu, sold: menu.soldToday + (menu.id === order.menuId ? 1 : 0) })).sort((first, second) => second.sold - first.sold);
    return (
        <>
            <Header title={text.restaurant} />
            <div className="grid min-h-0 flex-1 grid-cols-[1.35fr_1fr] gap-4 px-4 pb-4">
                <div className="flex flex-col rounded-xl bg-night p-4 text-white">
                    <p className="text-sm font-semibold">{text.report}</p>
                    <p className="mt-auto text-sm text-surface-container-high">{text.revenueToday}</p>
                    <p className="call-name digits text-5xl"><CountUp value={REVENUE_BEFORE + total} format={rupiah} /></p>
                    <p className="mt-3 w-fit rounded-md bg-ready px-2 py-1 text-sm font-bold">+{rupiah(total)} {text.fromTable}</p>
                    <p className="mb-auto mt-3 text-sm text-surface-container-high">{ORDERS_BEFORE + 1} {text.orders}</p>
                    <button type="button" onClick={onReplay} className="press h-11 rounded-lg bg-white px-4 text-sm font-bold text-on-surface">{text.replay}</button>
                </div>
                <div className="flex flex-col">
                    <p className="text-sm font-bold">{text.topMenus}</p>
                    <ol className="mt-1 flex flex-1 flex-col justify-between">
                        {ranking.map((menu) => (
                            <li key={menu.id} className={`rounded-md px-2 py-1.5 text-sm ${menu.id === order.menuId ? 'bg-primary-fixed font-bold' : ''}`}>
                                <span className="flex justify-between gap-2"><span>{menu.name}</span><span className="digits">{menu.sold}</span></span>
                                <span aria-hidden className="mt-1 block h-1.5 rounded-sm bg-primary-container" style={{ width: `${(menu.sold / ranking[0].sold) * 100}%` }} />
                            </li>
                        ))}
                    </ol>
                </div>
            </div>
        </>
    );
}

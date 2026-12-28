import { Link } from 'react-router-dom';
import reportScreen from '../assets/landing-screen-report.webp';
import { HeroDevices } from '../components/HeroDevices';
import { LandingHeader } from '../components/LandingHeader';
import { LandingPreview } from '../components/LandingPreview';
import { OrderJourney } from '../components/OrderJourney';
import { usePublicPage } from '../hooks/usePublicPage';
import { SAMPLE_MENUS } from '../lib/simulation';
import './landing.css';

const actionButton = 'press inline-flex h-12 items-center justify-center rounded-lg px-6 text-base font-bold';

/** Halaman depan untuk pemilik restoran yang belum punya akun. */
export default function Landing() {
    const { language, text, switchLanguage } = usePublicPage((landingText) => landingText.pageTitle);
    const [customer, cashier, kitchen] = text.preview.roles;

    return (
        <main className="bg-night">
            <section className="heat-lamp overflow-hidden px-5 pb-14 pt-4 text-white sm:px-10 lg:px-14 lg:pb-24">
                <LandingHeader text={text} language={language} onSwitchLanguage={switchLanguage} isDark />
                <div className="mx-auto flex max-w-5xl flex-col items-center pb-10 pt-12 text-center lg:pb-6 lg:pt-10">
                    <h1 className="call-name text-balance text-[clamp(3rem,9.5vw,8rem)]">{text.headline}</h1>
                    <p className="mt-5 max-w-[56ch] text-pretty text-lg leading-relaxed text-surface-container-high">{text.about}</p>
                    <div className="mt-7 flex flex-wrap justify-center gap-3">
                        <Link to="/simulasi" className={`${actionButton} bg-primary-container text-on-primary hover:bg-primary-hover focus-visible:outline-white`}>{text.trySimulation}</Link>
                        <Link to="/daftar" className={`${actionButton} bg-white text-on-surface hover:bg-surface focus-visible:outline-ember`}>{text.register}</Link>
                    </div>
                </div>
                <HeroDevices descriptions={{ customer: customer.screens[0], cashier: cashier.screens[0], kitchen: kitchen.screens[0] }} />
            </section>

            <OrderJourney text={text.journey} table={text.screen.table} addons={text.screen.addons} />

            <section className="overflow-hidden bg-primary text-on-primary lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
                <div aria-hidden className="grid grid-cols-3 sm:grid-cols-5 lg:order-last lg:grid-cols-4 lg:grid-rows-2 lg:gap-3 lg:py-3 lg:pr-3">
                    {SAMPLE_MENUS.map((menu, index) => <img key={menu.id} src={menu.photo} alt="" loading="lazy" className={`aspect-4/3 h-full w-full object-cover lg:aspect-square lg:rounded-xl lg:shadow-[0_18px_30px_-12px_rgb(40_12_0/0.6)] ${index === 0 ? 'lg:col-span-2 lg:row-span-2' : ''} ${index > 2 ? 'max-sm:hidden' : ''}`} />)}
                </div>
                <div className="flex flex-col items-start justify-center px-5 py-14 sm:px-10 lg:px-14">
                    <h2 className="call-name max-w-[12ch] text-balance text-[clamp(3rem,6vw,6rem)]">{text.inviteTitle}</h2>
                    <p className="mt-4 max-w-[42ch] text-lg leading-relaxed">{text.inviteText}</p>
                    <Link to="/simulasi" className={`${actionButton} mt-7 bg-white text-primary shadow-[0_10px_18px_-8px_rgb(40_12_0/0.7)] focus-visible:outline-white`}>{text.trySimulation}</Link>
                </div>
            </section>

            <LandingPreview text={text.preview} />

            <section className="steel px-5 py-16 sm:px-10 lg:px-14 lg:py-24">
                <h2 className="call-name text-balance text-5xl lg:text-7xl">{text.hardDaysTitle}</h2>
                <ul className="mt-10 grid gap-12 lg:mt-14 lg:grid-cols-3 lg:gap-10">
                    {text.hardDays.map((hardDay) => (
                        <li key={hardDay.title}>
                            <div className="lit-paper">
                                <div className="ticket flex min-h-36 flex-col justify-between gap-4 p-5 lg:min-h-44 lg:p-6">
                                    <p className="call-name digits text-balance text-4xl lg:text-5xl">{hardDay.sample.title}</p>
                                    <p className="border-t-2 border-dashed border-outline-variant pt-3 text-[15px] font-semibold">{hardDay.sample.note}</p>
                                </div>
                            </div>
                            <h3 className="mt-7 text-xl font-bold lg:text-2xl">{hardDay.title}</h3>
                            <p className="mt-1.5 max-w-[46ch] text-[17px] leading-relaxed text-on-surface-variant">{hardDay.text}</p>
                        </li>
                    ))}
                </ul>
            </section>

            <section className="overflow-hidden px-5 pt-16 text-white sm:px-10 lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-10 lg:pl-14 lg:pr-0 lg:pt-20">
                <div className="lg:self-center lg:pb-20">
                    <h2 className="call-name max-w-[16ch] text-balance text-5xl lg:text-7xl">{text.closingTitle}</h2>
                    <p className="mt-4 max-w-[46ch] text-lg leading-relaxed text-surface-container-high">{text.closingText}</p>
                    {text.languageNote && <p className="mt-2 text-[15px] text-surface-container-high">{text.languageNote}</p>}
                    <Link to="/daftar" className={`${actionButton} mt-7 bg-primary-container text-on-primary hover:bg-primary-hover focus-visible:outline-white`}>{text.register}</Link>
                </div>
                {/* Laptop pemilik, sengaja terpotong tepi bawah dan kanan halaman. */}
                <div aria-hidden className="heat-lamp mt-12 h-56 sm:h-80 lg:mt-0 lg:h-[32rem]">
                    <img src={reportScreen} alt="" width={1650} height={1032} loading="lazy" className="lit-device h-auto w-full max-w-none rounded-t-2xl border-[10px] border-[#0d1215] bg-[#0d1215] lg:w-[112%]" />
                </div>
            </section>
        </main>
    );
}

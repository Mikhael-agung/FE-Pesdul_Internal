import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react';
import menuScreen from '../assets/landing-screen-menu.webp';
import kitchenScreen from '../assets/landing-screen-kitchen.webp';
import cashierScreen from '../assets/landing-screen-cashier.webp';

/** Perangkat tegak penuh setelah menggulir sebagian tinggi layar ini. */
const RAISED_AFTER = 0.5;
const PHONE_FRAME = 'lit-device absolute bottom-0 w-[20%] rounded-[clamp(0.9rem,2.4vw,2.1rem)] border-[clamp(3px,0.6vw,8px)] border-[#0d1215] bg-[#0d1215]';
const PHONE_SCREEN = 'block h-auto w-full rounded-[clamp(0.7rem,1.8vw,1.6rem)]';

/** Tablet dapur diapit HP pelanggan dan HP kasir. Terbaring miring di awal, lalu menegak saat digulir. */
export function HeroDevices({ descriptions }: { descriptions: { customer: string; kitchen: string; cashier: string } }) {
    const prefersReducedMotion = useReducedMotion();
    const { scrollY } = useScroll();
    // Dihitung dari jarak gulir, bukan posisi panggung: di HP panggungnya sudah terlihat penuh sejak awal.
    const raised = useTransform(scrollY, (distance) => Math.min(1, Math.max(0, distance / (window.innerHeight * RAISED_AFTER))));
    const rotateX = useTransform(raised, [0, 1], [34, 0]);
    const phoneLift = useTransform(raised, [0, 1], ['22%', '0%']);
    const still = prefersReducedMotion === true;

    return (
        <div className="mx-auto w-full max-w-[84rem] pb-4 [perspective:1400px]">
            <motion.div data-testid="hero-devices" style={{ rotateX: still ? 0 : rotateX, transformOrigin: '50% 40%' }} className="relative px-[13%]">
                <img src={kitchenScreen} alt={descriptions.kitchen} width={1620} height={1215} className="lit-device block h-auto w-full rounded-[clamp(0.9rem,2.4vw,2rem)] border-[clamp(6px,1.2vw,15px)] border-[#0d1215] bg-[#0d1215]" />
                <motion.div style={{ y: still ? 0 : phoneLift }} className={`${PHONE_FRAME} left-0`}>
                    <img src={menuScreen} alt={descriptions.customer} width={780} height={1688} className={PHONE_SCREEN} />
                </motion.div>
                <motion.div style={{ y: still ? 0 : phoneLift }} className={`${PHONE_FRAME} right-0`}>
                    <img src={cashierScreen} alt={descriptions.cashier} width={780} height={1688} className={PHONE_SCREEN} />
                </motion.div>
            </motion.div>
        </div>
    );
}

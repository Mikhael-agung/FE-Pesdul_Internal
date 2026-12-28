import type { AddonKey } from './simulation';

export type Language = 'id' | 'en';
const LANGUAGE_KEY = 'pesduls_language';
export const readLanguage = (): Language => (localStorage.getItem(LANGUAGE_KEY) === 'en' ? 'en' : 'id');
export const saveLanguage = (language: Language) => localStorage.setItem(LANGUAGE_KEY, language);

type StoryText = { title: string; text: string; owner: string; hint: string };
export type LandingText = {
    pageTitle: string;
    switchLanguage: string;
    signIn: string;
    homeLink: string;
    headline: string;
    /** Penjelasan singkat aplikasi ini apa, di kedua halaman. */
    about: string;
    trySimulation: string;
    /** `stations` urutannya: meja, kasir, dapur, laporan. */
    journey: { title: string; paid: string; cooking: string; stations: { title: string; text: string }[] };
    inviteTitle: string;
    inviteText: string;
    simulationPageTitle: string;
    simulationTitle: string;
    intro: string;
    register: string;
    /** Urutannya sama dengan STORY_SHAPES di Simulation.tsx. */
    story: StoryText[];
    /** Urutan peran dan layarnya sama dengan PICTURES di LandingPreview.tsx. */
    preview: { title: string; note: string; roles: { name: string; screens: string[] }[] };
    hardDaysTitle: string;
    /** `sample` adalah isi tiket contohnya. */
    hardDays: { title: string; text: string; sample: { title: string; note: string } }[];
    closingTitle: string;
    closingText: string;
    /** Hanya untuk bahasa yang belum dipakai aplikasinya. */
    languageNote: string | null;
    screen: {
        restaurant: string; table: string; chooseMenu: string; soldOut: string; changeMenu: string; spiceLevel: string; extras: string;
        addons: Record<AddonKey, string>; add: string; yourOrder: string; total: string; paymentMethod: string; payQris: string; payCashier: string;
        pay: string; order: string; showQr: string; paid: string; payAtCashier: (amount: string) => string; showToCashier: string;
        cashierBoard: string; scan: string; ready: string; cooking: string; kitchenQueue: string; minutes: string; justIn: string; finish: string;
        report: string; revenueToday: string; fromTable: string; orders: string; topMenus: string; replay: string;
    };
};

const INDONESIAN: LandingText = {
    pageTitle: 'Pesduls: pesanan dari meja langsung ke dapur',
    switchLanguage: 'Switch to English',
    signIn: 'Masuk',
    headline: 'Pesan dari meja, dapur langsung tahu.',
    homeLink: 'Pesduls, halaman depan',
    about: 'Pesduls adalah aplikasi pemesanan untuk restoran. Pelanggan memesan dari HP, lalu kasir, dapur, dan pemilik melihat pesanan yang sama.',
    trySimulation: 'Coba simulasinya',
    journey: {
        title: 'Satu pesanan, tanpa ditulis ulang',
        paid: 'Dibayar',
        cooking: 'Dimasak',
        stations: [
            { title: 'Meja', text: 'Pelanggan scan QR di meja, lalu memilih menu, level pedas, dan tambahan.' },
            { title: 'Kasir', text: 'Kasir memindai QR pesanan. Pembayarannya bisa QRIS atau di kasir.' },
            { title: 'Dapur', text: 'Tiket yang sama muncul di dapur, sesuai urutan masuknya.' },
            { title: 'Laporan', text: 'Pendapatannya langsung tercatat di laporan pemilik.' },
        ],
    },
    inviteTitle: 'Sekarang giliranmu memesan',
    inviteText: 'Pilih menu, jadi kasir, lalu jadi juru masak. Semuanya di browser ini, tanpa daftar.',
    simulationPageTitle: 'Simulasi Pesduls: coba satu pesanan sampai ke dapur',
    simulationTitle: 'Coba Pesduls lewat satu pesanan.',
    intro: 'Pilih menu di HP ini, lalu ikuti pesananmu sampai ke laporan.',
    register: 'Daftarkan usahamu',
    story: [
        { title: 'Scan QR di meja, menu terbuka', text: 'Menu terbuka di browser HP pelanggan, tanpa memasang aplikasi. Menu yang habis tidak bisa dipesan.', owner: 'HP pelanggan', hint: 'Pilih satu menu' },
        { title: 'Pilih level pedas dan tambahan', text: 'Pelanggan memilih sendiri, dan harganya langsung ikut dihitung.', owner: 'HP pelanggan', hint: 'Atur pilihan, lalu tekan Tambah' },
        { title: 'Bayar QRIS atau di kasir', text: 'Totalnya terlihat sebelum membayar. Yang ingin membayar tunai tetap bisa lewat kasir.', owner: 'HP pelanggan', hint: 'Pilih cara bayar' },
        { title: 'Pesanan jadi satu kode QR', text: 'Pelanggan cukup menunjukkan QR ini, lalu memantau pesanannya sampai siap.', owner: 'HP pelanggan', hint: 'Tunjukkan QR ke kasir' },
        { title: 'Kasir memindai, pesanan masuk dapur', text: 'Tidak ada pesanan yang ditulis ulang. Kasir melihat mana yang dimasak dan mana yang siap.', owner: 'HP kasir', hint: 'Sekarang kamu kasirnya: tekan Scan QR' },
        { title: 'Dapur memasak sesuai urutan', text: 'Tiket memuat nomor meja, level pedas, dan tambahan. Tiket yang lama menunggu berubah warna.', owner: 'Tablet dapur', hint: 'Sekarang kamu di dapur: tekan Selesai' },
        { title: 'Kamu melihat hasilnya', text: 'Laporan menunjukkan pendapatan, menu terlaris, lama memasak, dan sisa stok. Datanya bisa dibuka di Excel.', owner: 'Laptop pemilik', hint: 'Pesanan tadi sudah masuk laporan' },
    ],
    preview: {
        title: 'Intip tampilan aslinya',
        note: 'Ini layar aplikasinya langsung, dengan data contoh.',
        roles: [
            { name: 'Pelanggan', screens: ['Memilih menu', 'Mengatur level pedas dan tambahan', 'Mengecek pesanan dan cara bayar', 'QR pesanan dan statusnya'] },
            { name: 'Kasir', screens: ['Papan pesanan', 'Pesanan setelah QR dipindai'] },
            { name: 'Dapur', screens: ['Antrean tiket. Yang kuning sudah lama menunggu.'] },
            { name: 'Pemilik', screens: ['Laporan pendapatan', 'Menu terlaris', 'Stok hari ini'] },
        ],
    },
    hardDaysTitle: 'Tetap jalan di hari yang sulit',
    hardDays: [
        { title: 'Semua meja penuh', sample: { title: 'Antrean 7', note: '2 nomor di depanmu' }, text: 'Pelanggan mengambil nomor antrean dari HP dan dipanggil saat ada meja kosong.' },
        { title: 'Server tidak bisa dihubungi', sample: { title: 'Mode darurat', note: '3 pesanan tersimpan' }, text: 'Kasir pindah sendiri ke mode darurat. Pesanan disimpan di perangkat, lalu dikirim setelah server kembali.' },
        { title: 'Tinggal satu porsi', sample: { title: 'Ditahan 14.32', note: 'Nasi Rendang, menunggu pembayaran QRIS' }, text: 'Selama pelanggan membayar QRIS, porsinya ditahan 15 menit supaya tidak terjual dua kali.' },
    ],
    closingTitle: 'Pasang di restoranmu',
    closingText: 'Isi nama usaha dan email. Akun pemilik dan cabang pertama langsung dibuat.',
    languageNote: null,
    screen: {
        restaurant: 'Warung Contoh', table: 'Meja 7', chooseMenu: 'Mau makan apa?', soldOut: 'Habis', changeMenu: 'Ganti menu', spiceLevel: 'Level pedas', extras: 'Tambahan',
        addons: { egg: 'Telur ceplok', cheese: 'Keju', rice: 'Nasi tambah' }, add: 'Tambah', yourOrder: 'Pesananmu', total: 'Total', paymentMethod: 'Cara bayar', payQris: 'QRIS', payCashier: 'Bayar di kasir',
        pay: 'Bayar', order: 'Pesan', showQr: 'Tunjukkan QR ini', paid: 'Sudah dibayar', payAtCashier: (amount) => `Bayar ${amount} di kasir`, showToCashier: 'Tunjukkan ke kasir',
        cashierBoard: 'Papan kasir', scan: 'Scan QR', ready: 'Siap dipanggil', cooking: 'Sedang dimasak', kitchenQueue: 'Antrean dapur', minutes: 'mnt', justIn: 'Baru', finish: 'Selesai',
        report: 'Laporan hari ini', revenueToday: 'Pendapatan', fromTable: 'dari Meja 7', orders: 'pesanan', topMenus: 'Menu terlaris', replay: 'Ulangi simulasi',
    },
};

const ENGLISH: LandingText = {
    pageTitle: 'Pesduls: orders go from the table to the kitchen',
    switchLanguage: 'Ganti ke Bahasa Indonesia',
    signIn: 'Sign in',
    headline: 'Order at the table, the kitchen knows.',
    homeLink: 'Pesduls, home page',
    about: 'Pesduls is an ordering app for restaurants. Customers order from their phone, then the cashier, kitchen, and owner all see the same order.',
    trySimulation: 'Try the simulation',
    journey: {
        title: 'One order, never rewritten',
        paid: 'Paid',
        cooking: 'Cooking',
        stations: [
            { title: 'Table', text: 'Customers scan the table QR, then pick a dish, spice level, and extras.' },
            { title: 'Cashier', text: 'The cashier scans the order QR. Payment is by QRIS or at the cashier.' },
            { title: 'Kitchen', text: 'The same ticket shows up in the kitchen, in the order it came in.' },
            { title: 'Report', text: 'The revenue is recorded in the owner’s report right away.' },
        ],
    },
    inviteTitle: 'Now it’s your turn to order',
    inviteText: 'Pick a dish, be the cashier, then be the cook. All in this browser, no sign-up.',
    simulationPageTitle: 'Pesduls simulation: follow one order to the kitchen',
    simulationTitle: 'Try Pesduls with one order.',
    intro: 'Pick a dish on this phone, then follow your order to the report.',
    register: 'Register your business',
    story: [
        { title: 'Scan the table QR, the menu opens', text: 'The menu opens in the customer’s phone browser, with no app to install. Sold-out dishes can’t be ordered.', owner: 'Customer’s phone', hint: 'Pick a dish' },
        { title: 'Choose spice level and extras', text: 'Customers choose for themselves, and the price updates right away.', owner: 'Customer’s phone', hint: 'Set your choices, then press Add' },
        { title: 'Pay by QRIS or at the cashier', text: 'The total is shown before paying. Customers with cash can still pay at the cashier.', owner: 'Customer’s phone', hint: 'Choose how to pay' },
        { title: 'The order becomes one QR code', text: 'Customers show this QR, then follow their order until it’s ready.', owner: 'Customer’s phone', hint: 'Show the QR to the cashier' },
        { title: 'The cashier scans, the kitchen gets it', text: 'Nobody rewrites an order. The cashier sees what is cooking and what is ready.', owner: 'Cashier’s phone', hint: 'You’re the cashier now: press Scan QR' },
        { title: 'The kitchen cooks in order', text: 'Tickets show the table number, spice level, and extras. Tickets that wait too long change color.', owner: 'Kitchen tablet', hint: 'You’re in the kitchen now: press Done' },
        { title: 'You see the result', text: 'Reports show revenue, best sellers, cooking time, and remaining stock. The data opens in Excel.', owner: 'Owner’s laptop', hint: 'Your order is already in the report' },
    ],
    preview: {
        title: 'See the real screens',
        note: 'These are screens from the app itself, shown in Indonesian with sample data.',
        roles: [
            { name: 'Customer', screens: ['Choosing a dish', 'Setting spice level and extras', 'Checking the order and payment', 'Order QR and its status'] },
            { name: 'Cashier', screens: ['Order board', 'An order after its QR is scanned'] },
            { name: 'Kitchen', screens: ['Ticket queue. Yellow means a long wait.'] },
            { name: 'Owner', screens: ['Revenue report', 'Best sellers', 'Today’s stock'] },
        ],
    },
    hardDaysTitle: 'Still running on hard days',
    hardDays: [
        { title: 'Every table is taken', sample: { title: 'Queue 7', note: '2 numbers ahead of you' }, text: 'Customers take a queue number on their phone and get called when a table opens up.' },
        { title: 'The server can’t be reached', sample: { title: 'Emergency mode', note: '3 orders saved' }, text: 'The cashier switches to emergency mode automatically. Orders are kept on the device, then sent once the server is back.' },
        { title: 'One portion left', sample: { title: 'Held 14:32', note: 'Nasi Rendang, waiting for QRIS payment' }, text: 'While a customer pays by QRIS, the portion is held for 15 minutes so it can’t be sold twice.' },
    ],
    closingTitle: 'Bring it to your restaurant',
    closingText: 'Enter your business name and email. The owner account and first branch are created right away.',
    languageNote: 'The app itself is currently in Indonesian.',
    screen: {
        restaurant: 'Warung Contoh', table: 'Table 7', chooseMenu: 'What would you like?', soldOut: 'Sold out', changeMenu: 'Change dish', spiceLevel: 'Spice level', extras: 'Extras',
        addons: { egg: 'Fried egg', cheese: 'Cheese', rice: 'Extra rice' }, add: 'Add', yourOrder: 'Your order', total: 'Total', paymentMethod: 'Payment', payQris: 'QRIS', payCashier: 'Pay at the cashier',
        pay: 'Pay', order: 'Order', showQr: 'Show this QR', paid: 'Paid', payAtCashier: (amount) => `Pay ${amount} at the cashier`, showToCashier: 'Show to the cashier',
        cashierBoard: 'Cashier board', scan: 'Scan QR', ready: 'Ready to call', cooking: 'Cooking', kitchenQueue: 'Kitchen queue', minutes: 'min', justIn: 'New', finish: 'Done',
        report: 'Today’s report', revenueToday: 'Revenue', fromTable: 'from Table 7', orders: 'orders', topMenus: 'Best sellers', replay: 'Replay simulation',
    },
};

export const LANDING_TEXT: Record<Language, LandingText> = { id: INDONESIAN, en: ENGLISH };

/**
 * Katalog tema awal.
 * Setiap tema = satu file CSS di css/themes/<slug>.css
 * yang mendefinisikan variabel --theme-* pada :root[data-theme="<slug>"].
 */
export const THEMES = [
    {
        id: 'thm_elegant_rose',
        slug: 'elegant-rose',
        name: 'Elegant Rose',
        description: 'Nuansa rose lembut dengan aksen marun, cocok untuk acara formal dan romantis.',
        tokens: {
            primary: '#b76e79',
            accent: '#f4e4e1',
            bgLight: '#fffaf9',
            bgDark: '#1b1113',
            fontHeading: 'Sacramento',
            fontBody: 'Josefin Sans',
            radius: '1.5rem',
        },
        isPremium: false,
        sortOrder: 1,
    },
    {
        id: 'thm_rustic_sage',
        slug: 'rustic-sage',
        name: 'Rustic Sage',
        description: 'Hijau sage alami dengan sentuhan earthy, pas untuk konsep outdoor dan garden party.',
        tokens: {
            primary: '#7c8f6f',
            accent: '#e8efe2',
            bgLight: '#fbfcf9',
            bgDark: '#141a13',
            fontHeading: 'Sacramento',
            fontBody: 'Josefin Sans',
            radius: '1.25rem',
        },
        isPremium: false,
        sortOrder: 2,
    },
    {
        id: 'thm_midnight_noir',
        slug: 'midnight-noir',
        name: 'Midnight Noir',
        description: 'Hitam elegan dengan aksen emas. Mewah dan dramatis untuk resepsi malam.',
        tokens: {
            primary: '#c9a227',
            accent: '#2a2a2a',
            bgLight: '#f7f7f5',
            bgDark: '#0d0d0d',
            fontHeading: 'Sacramento',
            fontBody: 'Josefin Sans',
            radius: '0.75rem',
        },
        isPremium: true,
        sortOrder: 3,
    },
    {
        id: 'thm_javanese_batik',
        slug: 'javanese-batik',
        name: 'Javanese Batik',
        description: 'Cokelat sogan dan krem gading bernuansa adat Jawa.',
        tokens: {
            primary: '#8b5e34',
            accent: '#e9d8a6',
            bgLight: '#fdf8ef',
            bgDark: '#1a120b',
            fontHeading: 'Sacramento',
            fontBody: 'Josefin Sans',
            radius: '1rem',
        },
        isPremium: true,
        sortOrder: 4,
    },
    {
        id: 'thm_minimal_mono',
        slug: 'minimal-mono',
        name: 'Minimal Mono',
        description: 'Monokrom bersih tanpa ornamen. Fokus pada tipografi dan foto.',
        tokens: {
            primary: '#4a4a4a',
            accent: '#d9d9d9',
            bgLight: '#ffffff',
            bgDark: '#111111',
            fontHeading: 'Sacramento',
            fontBody: 'Josefin Sans',
            radius: '0.5rem',
        },
        isPremium: false,
        sortOrder: 5,
    },
    {
        id: 'thm_floral_pastel',
        slug: 'floral-pastel',
        name: 'Floral Pastel',
        description: 'Pastel pink dengan aksen bunga, manis dan ceria.',
        tokens: {
            primary: '#e08fa8',
            accent: '#fde8ef',
            bgLight: '#fffafc',
            bgDark: '#1d1317',
            fontHeading: 'Sacramento',
            fontBody: 'Josefin Sans',
            radius: '1.75rem',
        },
        isPremium: false,
        sortOrder: 6,
    },
];

/**
 * Paket sewa awal. Harga dapat diubah admin kapan saja dari console.
 */
export const PLANS = [
    {
        id: 'pln_monthly_1',
        code: 'monthly-1',
        name: '1 Bulan',
        description: 'Cocok untuk mencoba dan acara singkat.',
        durationDays: 30,
        price: 49000,
        sortOrder: 1,
    },
    {
        id: 'pln_monthly_3',
        code: 'monthly-3',
        name: '3 Bulan',
        description: 'Paling populer. Masa aktif lebih panjang sebelum hari-H.',
        durationDays: 90,
        price: 129000,
        sortOrder: 2,
    },
    {
        id: 'pln_monthly_12',
        code: 'monthly-12',
        name: '12 Bulan',
        description: 'Hemat untuk persiapan panjang. Undangan tetap aktif setahun.',
        durationDays: 365,
        price: 399000,
        sortOrder: 3,
    },
];

/**
 * Rekening tujuan pembayaran awal.
 */
export const PAYMENT_ACCOUNTS = [
    {
        id: 'pay_bca',
        method: 'bank',
        label: 'Transfer Bank BCA',
        bankName: 'Bank Central Asia',
        accountNumber: '1234567890',
        accountName: 'Nama Pemilik Rekening',
        instructions: 'Transfer sesuai nominal, lalu unggah bukti transfer.',
        sortOrder: 1,
    },
    {
        id: 'pay_qris',
        method: 'qris',
        label: 'QRIS',
        qrisImage: '/assets/images/donate.png',
        instructions: 'Pindai kode QRIS, lalu unggah bukti pembayaran.',
        sortOrder: 2,
    },
];

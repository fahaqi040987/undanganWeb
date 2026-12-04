/**
 * Struktur data undangan yang dipakai bersama oleh seed dan API.
 * Semua field bersifat opsional di sisi render; renderer memakai fallback.
 *
 * @returns {object}
 */
export const defaultInvitationData = () => ({
    headline: {
        title: 'Undangan Pernikahan',
        coupleLabel: 'Wahyu & Riski',
        dateLabel: 'Rabu, 15 Maret 2023',
        greeting: 'Assalamualaikum Warahmatullahi Wabarakatuh',
        invitationText: 'Tanpa mengurangi rasa hormat, kami mengundang Anda untuk berkenan menghadiri acara pernikahan kami.',
        closing: 'Terima kasih atas perhatian dan doa restu Anda, yang menjadi kebahagiaan serta kehormatan besar bagi kami.',
    },
    groom: {
        name: 'Nama Mempelai Pria',
        nickname: 'Pria',
        order: 'Putra ke-1',
        father: 'Bapak ...',
        mother: 'Ibu ...',
        photo: '/assets/images/cowo.webp',
    },
    bride: {
        name: 'Nama Mempelai Wanita',
        nickname: 'Wanita',
        order: 'Putri ke-2',
        father: 'Bapak ...',
        mother: 'Ibu ...',
        photo: '/assets/images/cewe.webp',
    },
    events: {
        akad: {
            title: 'Akad',
            date: '2023-03-15',
            timeStart: '10:00',
            timeEnd: 'Selesai',
            place: '',
            address: 'RT 10 RW 02, Desa Pajerukan, Kec. Kalibagor, Kab. Banyumas, Jawa Tengah 53191.',
            mapsUrl: 'https://goo.gl/maps/ALZR6FJZU3kxVwN86',
        },
        resepsi: {
            title: 'Resepsi',
            date: '2023-03-15',
            timeStart: '13:00',
            timeEnd: 'Selesai',
            place: '',
            address: 'RT 10 RW 02, Desa Pajerukan, Kec. Kalibagor, Kab. Banyumas, Jawa Tengah 53191.',
            mapsUrl: 'https://goo.gl/maps/ALZR6FJZU3kxVwN86',
        },
    },
    dresscode: {
        colors: ['#ffffff', '#7fffd4', '#32cd32'],
        note: 'Busana batik dan bersepatu.',
    },
    quotes: [
        {
            text: 'Dan segala sesuatu Kami ciptakan berpasang-pasangan agar kamu mengingat (kebesaran Allah).',
            source: 'QS. Adh-Dhariyat: 49',
        },
    ],
    story: [
        {
            title: 'Awal Pertemuan Sederhana',
            text: 'Ceritakan bagaimana kalian pertama bertemu.',
        },
    ],
    gallery: [
        '/assets/images/bg.webp',
        '/assets/images/banner.webp',
        '/assets/images/donate.png',
    ],
    gift: {
        bank: { name: 'Bank Central Asia', number: '1234567891234', holder: 'Nama Mempelai' },
        qris: '/assets/images/donate.png',
        phone: '0812345678',
        address: 'RT 10 RW 02, Desa Pajerukan, Kec. Kalibagor, Kab. Banyumas, Jawa Tengah 53191.',
    },
    music: '/assets/music/pure-love-304010.mp3',
    video: '/assets/video/265501_tiny.mp4',
});

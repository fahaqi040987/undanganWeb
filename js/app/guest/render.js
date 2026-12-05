import { util } from '../../common/util.js';
import { request, HTTP_GET } from '../../connection/request.js';

const PLACEHOLDER = '/assets/images/placeholder.webp';

/** Latar dekoratif bawaan untuk bagian Home. */
const DEFAULT_BACKDROP = '/assets/images/bg.webp';

const HEART_PATH = 'm8 2.748-.717-.737C5.6.281 2.514.878 1.4 3.053c-.523 1.023-.641 2.5.314 4.385.92 1.815 2.834 3.989 6.286 6.357 3.452-2.368 5.365-4.542 6.286-6.357.955-1.886.838-3.362.314-4.385C13.486.878 10.4.28 8.717 2.01zM8 15C-7.333 4.868 3.279-3.04 7.824 1.143q.09.083.176.171a3 3 0 0 1 .176-.17C12.72-3.042 23.333 4.867 8 15';

/**
 * Renderer halaman undangan tamu.
 * Mengisi DOM index.html dari GET /api/public/invitation/:slug.
 */
export const render = (() => {

    const esc = util.escapeHtml;

    /**
     * @type {object|null}
     */
    let inv = null;

    /**
     * @param {string} id
     * @returns {HTMLElement|null}
     */
    const el = (id) => document.getElementById(id);

    /**
     * @param {string} src
     * @param {string} alt
     * @param {string} className
     * @param {string} [clickable='']
     * @returns {string}
     */
    const imgTag = (src, alt, className, clickable = '') => {
        const safeSrc = esc(src || PLACEHOLDER);

        return `<img src="${PLACEHOLDER}" data-src="${safeSrc}" alt="${esc(alt)}" ${clickable} class="${className}">`;
    };

    /**
     * Animasi hati.
     * @param {string} style
     * @param {number} time
     * @returns {string}
     */
    const heart = (style, time) => `<div class="position-absolute" style="${style}">
        <svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" fill="currentColor" class="opacity-50" data-time="${time}" data-class="animate-love" viewBox="0 0 16 16">
            <path d="${HEART_PATH}" />
        </svg>
    </div>`;

    /**
     * Foto utama yang diunggah penyewa (boleh kosong).
     * @returns {string}
     */
    const coverPhoto = () => inv.data?.headline?.cover || '';

    /**
     * Placeholder netral saat penyewa belum mengunggah foto utama.
     *
     * Dirender sebagai elemen CSS (bukan berkas gambar) sehingga tidak ada
     * permintaan HTTP dan tidak mungkin tampil basi karena cache.
     * @returns {string}
     */
    const photoPlaceholder = () => '<div class="photo-placeholder mx-auto my-4" aria-hidden="true"><i class="fa-solid fa-heart"></i></div>';

    /**
     * Latar dekoratif Home: pakai foto utama bila ada.
     * @returns {string}
     */
    const backdrop = () => coverPhoto() || DEFAULT_BACKDROP;

    /**
     * @param {object|undefined} person
     * @param {string} fallbackLabel
     * @returns {string}
     */
    const personFields = (person, fallbackLabel) => {
        const p = person ?? {};

        return `
            <h2 class="font-esthetic m-0" style="font-size: 2.125rem;">${esc(p.name || fallbackLabel)}</h2>
            <p class="mt-3 mb-1" style="font-size: 1.25rem;">${esc(p.order || '')}</p>
            <p class="mb-0" style="font-size: 0.95rem;">${esc(p.father || '')}</p>
            <p class="mb-0" style="font-size: 0.95rem;">dan</p>
            <p class="mb-0" style="font-size: 0.95rem;">${esc(p.mother || '')}</p>`;
    };

    /* ------------------------------------------------------------------ *
     * Section: Home
     * ------------------------------------------------------------------ */
    const renderHome = () => {
        const section = el('home');
        if (!section) {
            return;
        }

        const h = inv.data?.headline ?? {};

        util.safeInnerHTML(section, `
            <img src="${PLACEHOLDER}" data-src="${esc(backdrop())}" alt="bg" class="position-absolute opacity-25 top-50 start-50 translate-middle bg-cover-home">
            <div class="position-relative text-center bg-overlay-auto" style="background-color: unset;">
                <h1 class="font-esthetic pt-5 pb-4 fw-medium" style="font-size: 2.25rem;">${esc(h.title || 'Undangan Pernikahan')}</h1>
                ${coverPhoto()
                    ? imgTag(coverPhoto(), 'mempelai', 'img-center-crop rounded-circle border border-3 border-light shadow my-4 mx-auto cursor-pointer', 'onclick="undangan.guest.modal(this)"')
                    : photoPlaceholder()}
                <h2 class="font-esthetic my-4" style="font-size: 2.25rem;">${esc(h.coupleLabel || '')}</h2>
                <p class="my-2" style="font-size: 1.25rem;">${esc(h.dateLabel || '')}</p>
                <button class="btn btn-outline-auto btn-sm shadow rounded-pill px-3 py-1" style="font-size: 0.825rem;">
                    <i class="fa-solid fa-calendar-check me-2"></i>Save Google Calendar
                </button>
                <div class="d-flex justify-content-center align-items-center mt-4 mb-2">
                    <div class="mouse-animation border border-secondary border-2 rounded-5 px-2 py-1 opacity-50">
                        <div class="scroll-animation rounded-4 bg-secondary"></div>
                    </div>
                </div>
                <p class="pb-4 m-0 text-secondary" style="font-size: 0.825rem;">Scroll Down</p>
            </div>`);
    };

    /* ------------------------------------------------------------------ *
     * Layar pembuka (Welcome) — di luar #root, jadi tidak ikut hidrasi section
     * ------------------------------------------------------------------ */
    const renderWelcome = () => {
        const welcome = el('welcome');

        if (!welcome) {
            return;
        }

        const h = inv.data?.headline ?? {};
        const img = welcome.querySelector('img');
        const headings = welcome.querySelectorAll('h2');
        const photo = coverPhoto();

        if (img) {
            if (photo) {
                img.setAttribute('data-src', photo);
                img.setAttribute('alt', h.coupleLabel || 'mempelai');
            } else {
                // Ganti <img> dengan placeholder CSS sebelum image.init(),
                // agar tidak ada permintaan berkas untuk foto netral.
                img.insertAdjacentHTML('beforebegin', photoPlaceholder());
                img.remove();
            }
        }

        // headings[0] = "The Wedding Of", headings[1] = nama pasangan
        if (headings[1]) {
            headings[1].textContent = h.coupleLabel || '';
        }
    };

    /* ------------------------------------------------------------------ *
     * Section: Mempelai
     * ------------------------------------------------------------------ */
    const renderBride = () => {
        const section = el('bride');
        if (!section) {
            return;
        }

        const h = inv.data?.headline ?? {};
        const groom = inv.data?.groom ?? {};
        const bride = inv.data?.bride ?? {};

        util.safeInnerHTML(section, `
            <h2 class="font-arabic py-4 m-0" style="font-size: 2rem;">بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيْمِ</h2>
            <h2 class="font-esthetic py-4 m-0" style="font-size: 2rem;">${esc(h.greeting || '')}</h2>
            <p class="pb-4 px-2 m-0" style="font-size: 0.95rem;">${esc(h.invitationText || '')}</p>

            <div class="overflow-x-hidden pb-4">
                <div class="position-relative">
                    ${heart('top: 0%; right: 5%;', 500)}
                    <div data-aos="fade-right" data-aos-duration="2000" class="pb-1">
                        ${imgTag(groom.photo, 'mempelai pria', 'img-center-crop rounded-circle border border-3 border-light shadow my-4 mx-auto cursor-pointer', 'onclick="undangan.guest.modal(this)"')}
                        ${personFields(groom, 'Mempelai Pria')}
                    </div>
                    ${heart('top: 90%; left: 5%;', 2000)}
                </div>

                <h2 class="font-esthetic mt-4" style="font-size: 4.5rem;">&amp;</h2>

                <div class="position-relative">
                    ${heart('top: 0%; right: 5%;', 3000)}
                    <div data-aos="fade-left" data-aos-duration="2000" class="pb-1">
                        ${imgTag(bride.photo, 'mempelai wanita', 'img-center-crop rounded-circle border border-3 border-light shadow my-4 mx-auto cursor-pointer', 'onclick="undangan.guest.modal(this)"')}
                        ${personFields(bride, 'Mempelai Wanita')}
                    </div>
                    ${heart('top: 90%; left: 5%;', 2500)}
                </div>
            </div>`);
    };

    /* ------------------------------------------------------------------ *
     * Section: Quotes
     * ------------------------------------------------------------------ */
    const renderQuotes = () => {
        const section = el('quotes');
        if (!section) {
            return;
        }

        const quotes = Array.isArray(inv.data?.quotes) ? inv.data.quotes : [];

        if (quotes.length === 0) {
            section.remove();
            return;
        }

        const cards = quotes.map((q) => `
            <div class="bg-theme-auto mt-4 p-3 shadow rounded-4" data-aos="fade-down" data-aos-duration="2000">
                <p class="p-1 mb-2" style="font-size: 0.95rem;">${esc(q.text ?? '')}</p>
                <p class="m-0 p-0 text-theme-auto" style="font-size: 0.95rem;">${esc(q.source ?? '')}</p>
            </div>`).join('');

        util.safeInnerHTML(section, `
            <div class="container text-center">
                <h2 class="font-esthetic pt-2 pb-1 m-0" style="font-size: 2rem;">Allah Subhanahu Wa Ta'ala berfirman</h2>
                ${cards}
            </div>`);
    };

    /* ------------------------------------------------------------------ *
     * Section: Kisah Cinta
     * ------------------------------------------------------------------ */
    const renderStory = () => {
        const section = el('story');
        if (!section) {
            return;
        }

        const story = Array.isArray(inv.data?.story) ? inv.data.story : [];
        const video = inv.data?.video;
        const music = inv.data?.music;

        const rows = story.map((s, i) => `
            <div class="row">
                <div class="col-auto position-relative">
                    <p class="position-relative d-flex justify-content-center align-items-center bg-theme-auto border border-secondary border-2 opacity-100 rounded-circle m-0 p-0 z-1" style="width: 2rem; height: 2rem;">${i + 1}</p>
                    <hr class="position-absolute top-0 start-50 translate-middle-x border border-secondary h-100 z-0 opacity-100 m-0 rounded-4 shadow-none">
                </div>
                <div class="col mt-1 mb-3 ps-0">
                    <p class="fw-bold mb-2">${esc(s.title ?? '')}</p>
                    <p class="small mb-0">${esc(s.text ?? '')}</p>
                </div>
            </div>`).join('');

        const videoBlock = video
            ? `<div id="video-love-stroy" class="position-relative rounded-4 mb-2 pb-0" data-src="${esc(video)}" data-vid-class="w-100 rounded-4 shadow-sm m-0 p-0">
                    <div class="position-absolute d-flex flex-column justify-content-center align-items-center top-50 start-50 translate-middle w-100 h-100 bg-overlay-auto rounded-4 z-3" id="video-love-stroy-loading">
                        <div class="progress w-25" role="progressbar" style="height: 0.5rem;" aria-label="progress bar">
                            <div class="progress-bar" id="progress-bar-video-love-stroy" style="width: 0%;"></div>
                        </div>
                        <small class="mt-1 text-theme-auto bg-theme-auto py-0 px-2 rounded-4" id="progress-info-video-love-stroy" style="font-size: 0.7rem;"></small>
                    </div>
                </div>`
            : '';

        util.safeInnerHTML(section, `
            <div class="container">
                <div class="bg-theme-auto rounded-5 shadow p-3">
                    <h2 class="font-esthetic text-center py-2 mb-2" style="font-size: 2.125rem;">Kisah Cinta</h2>
                    ${videoBlock}
                    <div class="position-relative">
                        <div class="position-absolute d-flex justify-content-center align-items-center top-50 start-50 translate-middle w-100 h-100 bg-overlay-auto z-3" style="opacity: 100%; background-color: unset;">
                            <button class="btn btn-outline-auto btn-sm rounded-4 shadow-sm" onclick="undangan.guest.showStory(this.parentNode)"><i class="fa-solid fa-heart fa-bounce me-2"></i>Lihat Story</button>
                        </div>
                        <div class="overflow-y-scroll overflow-x-hidden p-2 with-scrollbar" style="height: 15rem;">${rows}</div>
                    </div>
                </div>
            </div>`);

        if (music) {
            document.body.setAttribute('data-audio', music);
        }
    };

    /* ------------------------------------------------------------------ *
     * Section: Tanggal Acara
     * ------------------------------------------------------------------ */
    const renderWeddingDate = () => {
        const section = el('wedding-date');
        if (!section) {
            return;
        }

        const events = inv.data?.events ?? {};
        const dress = inv.data?.dresscode ?? {};
        const colors = Array.isArray(dress.colors) ? dress.colors : [];
        const akad = events.akad ?? {};
        const resepsi = events.resepsi ?? {};
        const mapsUrl = akad.mapsUrl || resepsi.mapsUrl || '#';
        const address = akad.address || resepsi.address || '';

        const eventBlock = (ev, aos) => `
            <div class="py-2" data-aos="${aos}" data-aos-duration="1500">
                <h2 class="font-esthetic m-0 py-2" style="font-size: 2rem;">${esc(ev.title || '')}</h2>
                <p style="font-size: 0.95rem;">Pukul ${esc(ev.timeStart || '')} - ${esc(ev.timeEnd || 'Selesai')}</p>
            </div>`;

        const swatches = colors.map((c) => `<div class="shadow rounded-circle border border-secondary" style="width: 3rem; height: 3rem; background-color: ${esc(c)}; margin-left: -1rem;"></div>`).join('');

        util.safeInnerHTML(section, `
            <div class="container text-center">
                <h2 class="font-esthetic py-4 m-0" style="font-size: 2.25rem;">Moment Bahagia</h2>

                <div class="border rounded-pill shadow py-2 px-4 mt-2 mb-4">
                    <div class="row justify-content-center">
                        <div class="col-3 p-1"><p class="d-inline m-0 p-0" style="font-size: 1.25rem;" id="day">0</p><small class="ms-1 me-0 my-0 p-0 d-inline">Hari</small></div>
                        <div class="col-3 p-1"><p class="d-inline m-0 p-0" style="font-size: 1.25rem;" id="hour">0</p><small class="ms-1 me-0 my-0 p-0 d-inline">Jam</small></div>
                        <div class="col-3 p-1"><p class="d-inline m-0 p-0" style="font-size: 1.25rem;" id="minute">0</p><small class="ms-1 me-0 my-0 p-0 d-inline">Menit</small></div>
                        <div class="col-3 p-1"><p class="d-inline m-0 p-0" style="font-size: 1.25rem;" id="second">0</p><small class="ms-1 me-0 my-0 p-0 d-inline">Detik</small></div>
                    </div>
                </div>

                <p class="py-2 m-0" style="font-size: 0.95rem;">Dengan memohon rahmat dan ridho Allah Subhanahu Wa Ta'ala, insyaAllah kami akan menyelenggarakan acara:</p>
                <div class="position-relative">${heart('top: 0%; right: 5%;', 3000)}</div>

                <div class="overflow-x-hidden">
                    ${eventBlock(akad, 'fade-right')}
                    ${eventBlock(resepsi, 'fade-left')}
                </div>

                <p class="py-2 m-0" style="font-size: 0.95rem;">Demi kehangatan bersama, kami memohon kesediaan Anda untuk mengenakan dress code berikut:</p>
                <div class="position-relative">${heart('top: 0%; left: 5%;', 2000)}</div>

                <div class="py-2" data-aos="fade-down" data-aos-duration="1500">
                    <div class="d-flex justify-content-center align-items-center mb-3" style="padding-left: 1rem;">${swatches}</div>
                    <p style="font-size: 0.95rem;">${esc(dress.note || '')}</p>
                </div>

                <div class="py-2" data-aos="fade-down" data-aos-duration="1500">
                    <a href="${esc(mapsUrl)}" target="_blank" rel="noopener" class="btn btn-outline-auto btn-sm rounded-pill shadow mb-2 px-3"><i class="fa-solid fa-map-location-dot me-2"></i>Lihat Google Maps</a>
                    <small class="d-block my-1">${esc(address)}</small>
                </div>
            </div>`);
    };

    /* ------------------------------------------------------------------ *
     * Section: Galeri
     * ------------------------------------------------------------------ */
    const renderGallery = () => {
        const section = el('gallery');
        if (!section) {
            return;
        }

        const gallery = Array.isArray(inv.data?.gallery) ? inv.data.gallery.filter(Boolean) : [];

        if (gallery.length === 0) {
            section.remove();
            return;
        }

        const indicators = gallery.map((_, i) => `<button type="button" data-bs-target="#carousel-gallery" data-bs-slide-to="${i}" ${i === 0 ? 'class="active" aria-current="true"' : ''} aria-label="Slide ${i + 1}"></button>`).join('');

        const items = gallery.map((src, i) => `
            <div class="carousel-item ${i === 0 ? 'active' : ''}">
                ${imgTag(src, `foto ${i + 1}`, 'd-block img-fluid cursor-pointer', 'onclick="undangan.guest.modal(this)"')}
            </div>`).join('');

        util.safeInnerHTML(section, `
            <div class="container">
                <div class="border rounded-5 shadow p-3">
                    <h2 class="font-esthetic text-center py-2 m-0" style="font-size: 2.25rem;">Galeri</h2>
                    <div id="carousel-gallery" data-aos="fade-up" data-aos-duration="1500" class="carousel slide mt-4" data-bs-ride="carousel">
                        <div class="carousel-indicators">${indicators}</div>
                        <div class="carousel-inner rounded-4">${items}</div>
                        <button class="carousel-control-prev" type="button" data-bs-target="#carousel-gallery" data-bs-slide="prev">
                            <span class="carousel-control-prev-icon" aria-hidden="true"></span>
                            <span class="visually-hidden">Previous</span>
                        </button>
                        <button class="carousel-control-next" type="button" data-bs-target="#carousel-gallery" data-bs-slide="next">
                            <span class="carousel-control-next-icon" aria-hidden="true"></span>
                            <span class="visually-hidden">Next</span>
                        </button>
                    </div>
                </div>
            </div>`);
    };

    /* ------------------------------------------------------------------ *
     * Section: Love Gift
     * ------------------------------------------------------------------ */
    const renderGift = () => {
        const section = el('gift');
        if (!section) {
            return;
        }

        const gift = inv.data?.gift ?? {};
        const bank = gift.bank ?? {};
        const hasBank = Boolean(bank.number);
        const hasQris = Boolean(gift.qris);
        const hasGift = Boolean(gift.phone || gift.address);

        if (!hasBank && !hasQris && !hasGift) {
            section.remove();
            return;
        }

        const bankCard = hasBank ? `
            <div class="bg-theme-auto rounded-4 shadow p-3 mx-4 mt-4 text-start" data-aos="fade-up" data-aos-duration="2500">
                <i class="fa-solid fa-money-bill-transfer"></i>
                <p class="d-inline">Transfer</p>
                <div class="d-flex justify-content-between align-items-center mt-2">
                    <p class="m-0 p-0" style="font-size: 0.95rem;"><i class="fa-regular fa-user fa-sm me-1"></i>${esc(bank.holder || '')}</p>
                    <button class="btn btn-outline-auto btn-sm shadow-sm rounded-4 py-0" style="font-size: 0.75rem;" data-bs-toggle="collapse" data-bs-target="#collapseTf"><i class="fa-solid fa-circle-info fa-sm me-1"></i>Info</button>
                </div>
                <div class="collapse" id="collapseTf">
                    <hr class="my-2 py-1">
                    <p class="m-0" style="font-size: 0.9rem;"><i class="fa-solid fa-building-columns me-1"></i>${esc(bank.name || '')}</p>
                    <div class="d-flex justify-content-between align-items-center mt-2">
                        <p class="m-0 p-0" style="font-size: 0.85rem;"><i class="fa-solid fa-credit-card me-1"></i>${esc(bank.number || '')}</p>
                        <button class="btn btn-outline-auto btn-sm shadow-sm rounded-4 py-0" style="font-size: 0.75rem;" data-copy="${esc(bank.number || '')}" onclick="undangan.util.copy(this)"><i class="fa-solid fa-copy"></i></button>
                    </div>
                </div>
            </div>` : '';

        const qrisCard = hasQris ? `
            <div class="bg-theme-auto rounded-4 shadow p-3 mx-4 mt-4 text-start" data-aos="fade-up" data-aos-duration="2500">
                <i class="fa-solid fa-qrcode fa-lg"></i>
                <p class="d-inline">Qris</p>
                <div class="d-flex justify-content-between align-items-center mt-2">
                    <p class="m-0 p-0" style="font-size: 0.95rem;"><i class="fa-regular fa-user fa-sm me-1"></i>${esc(bank.holder || '')}</p>
                    <button class="btn btn-outline-auto btn-sm shadow-sm rounded-4 py-0" style="font-size: 0.75rem;" data-bs-toggle="collapse" data-bs-target="#collapseQris"><i class="fa-solid fa-circle-info fa-sm me-1"></i>Info</button>
                </div>
                <div class="collapse" id="collapseQris">
                    <hr class="my-2 py-1">
                    <div class="d-flex justify-content-center align-items-center">
                        ${imgTag(gift.qris, 'qris', 'img-fluid rounded-3 mx-auto bg-white')}
                    </div>
                </div>
            </div>` : '';

        const giftCard = hasGift ? `
            <div class="bg-theme-auto rounded-4 shadow p-3 mx-4 mt-4 text-start" data-aos="fade-up" data-aos-duration="2500">
                <i class="fa-solid fa-gift fa-lg"></i>
                <p class="d-inline">Gift</p>
                <div class="d-flex justify-content-between align-items-center mt-2">
                    <p class="m-0 p-0" style="font-size: 0.95rem;"><i class="fa-regular fa-user fa-sm me-1"></i>${esc(bank.holder || '')}</p>
                    <button class="btn btn-outline-auto btn-sm shadow-sm rounded-4 py-0" style="font-size: 0.75rem;" data-bs-toggle="collapse" data-bs-target="#collapseGift"><i class="fa-solid fa-circle-info fa-sm me-1"></i>Info</button>
                </div>
                <div class="collapse" id="collapseGift">
                    <hr class="my-2 py-1">
                    ${gift.phone ? `<div class="d-flex justify-content-between align-items-center mb-2">
                        <p class="m-0 p-0" style="font-size: 0.85rem;"><i class="fa-solid fa-phone-volume me-1"></i>${esc(gift.phone)}</p>
                        <button class="btn btn-outline-auto btn-sm shadow-sm rounded-4 py-0" style="font-size: 0.75rem;" data-copy="${esc(gift.phone)}" onclick="undangan.util.copy(this)"><i class="fa-solid fa-copy"></i></button>
                    </div>` : ''}
                    ${gift.address ? `<div class="d-flex justify-content-between align-items-center">
                        <p class="my-0 p-0 text-truncate me-2" style="font-size: 0.85rem;"><i class="fa-solid fa-location-dot me-1"></i>${esc(gift.address)}</p>
                        <button class="btn btn-outline-auto btn-sm shadow-sm rounded-4 py-0" style="font-size: 0.75rem;" data-copy="${esc(gift.address)}" onclick="undangan.util.copy(this)"><i class="fa-solid fa-copy"></i></button>
                    </div>` : ''}
                </div>
            </div>` : '';

        util.safeInnerHTML(section, `
            <div class="container text-center">
                <h2 class="font-esthetic pt-3 mb-4" style="font-size: 2.25rem;">Love Gift</h2>
                <p class="mb-1" style="font-size: 0.95rem;">Dengan hormat, bagi Anda yang ingin memberikan tanda kasih kepada kami, dapat melalui:</p>
                ${bankCard}
                ${qrisCard}
                ${giftCard}
            </div>`);
    };

    /* ------------------------------------------------------------------ *
     * Section: Penutup
     * ------------------------------------------------------------------ */
    const renderClosing = () => {
        const section = el('closing');
        if (!section) {
            return;
        }

        const h = inv.data?.headline ?? {};

        util.safeInnerHTML(section, `
            <div class="container text-center">
                <p class="pb-2 pt-4" style="font-size: 0.95rem;">${esc(h.closing || '')}</p>
                <h2 class="font-esthetic" style="font-size: 2rem;">Wassalamualaikum Warahmatullahi Wabarakatuh</h2>
                <h2 class="font-arabic pt-4" style="font-size: 2rem;">اَلْحَمْدُ لِلّٰهِ رَبِّ الْعٰلَمِيْنَۙ</h2>
                <hr class="my-3">
                <div class="row align-items-center justify-content-between flex-column pb-3">
                    <div class="col-auto"><small>${esc(h.coupleLabel || '')}</small></div>
                </div>
            </div>`);
    };

    /**
     * Perbarui judul & meta agar pratinjau/SEO sesuai pasangan.
     * @returns {void}
     */
    const updateMeta = () => {
        const couple = inv.data?.headline?.coupleLabel ?? '';
        const title = `Undangan Pernikahan ${couple}`.trim();

        document.title = title;

        document.querySelectorAll('meta[property="og:title"], meta[name="title"]').forEach((m) => {
            m.setAttribute('content', title);
        });
    };

    /**
     * @returns {object|null}
     */
    const get = () => inv;

    /**
     * Ambil data undangan lalu isi DOM.
     * @param {string} slug
     * @returns {Promise<object>}
     */
    const hydrate = async (slug) => {
        const res = await request(HTTP_GET, `/api/public/invitation/${encodeURIComponent(slug)}`).send();
        inv = res.data;

        updateMeta();
        renderWelcome();
        renderHome();
        renderBride();
        renderQuotes();
        renderStory();
        renderWeddingDate();
        renderGallery();
        renderGift();
        renderClosing();

        return inv;
    };

    return {
        hydrate,
        get,
    };
})();

import fs from 'node:fs';
import path from 'node:path';
import { and, asc, eq, sql } from 'drizzle-orm';
import { config } from '../config.js';
import { db } from '../db/client.js';
import { invitationMedia, invitations } from '../db/schema.js';
import { AppError } from '../lib/error.js';
import { deepMerge } from '../lib/deep-merge.js';
import { newId } from '../lib/ids.js';
import { ruleFor } from '../lib/media-kinds.js';
import { normalizeImage } from '../lib/image-normalize.js';
import * as subscriptionService from './subscription.service.js';

/**
 * URL publik sebuah media.
 * @param {string} id
 * @returns {string}
 */
export const mediaUrl = (id) => `/media/${id}`;

/**
 * @param {any} row
 * @returns {object}
 */
export const serialize = (row) => ({
    id: row.id,
    kind: row.kind,
    url: mediaUrl(row.id),
    original_name: row.originalName,
    mime_type: row.mimeType,
    size_bytes: row.sizeBytes,
    sort_order: row.sortOrder,
    created_at: new Date(row.createdAt).toISOString(),
});

/**
 * Bangun patch bersarang untuk deepMerge.
 * @param {string} dataPath
 * @param {any} value
 * @returns {object}
 */
const patchFor = (dataPath, value) => dataPath
    .split('.')
    .reduceRight((acc, key) => ({ [key]: acc }), value);

/**
 * Tulis URL media ke kolom data undangan (write-through).
 * Hanya kolom `data` yang berubah; kolom lain tidak disentuh.
 * @param {any} invitation
 * @param {string} dataPath
 * @param {any} value
 * @returns {Promise<void>}
 */
const writeData = async (invitation, dataPath, value) => {
    const nextData = deepMerge(invitation.data ?? {}, patchFor(dataPath, value));

    await db.update(invitations)
        .set({ data: nextData })
        .where(eq(invitations.id, invitation.id));

    invitation.data = nextData;
};

/**
 * @param {string} invitationId
 * @param {string|null} [kind=null]
 * @returns {Promise<any[]>}
 */
export const listByInvitation = (invitationId, kind = null) => {
    const where = kind
        ? and(eq(invitationMedia.invitationId, invitationId), eq(invitationMedia.kind, kind))
        : eq(invitationMedia.invitationId, invitationId);

    return db.select()
        .from(invitationMedia)
        .where(where)
        .orderBy(asc(invitationMedia.kind), asc(invitationMedia.sortOrder), asc(invitationMedia.createdAt));
};

/**
 * @param {string} id
 * @returns {Promise<any|null>}
 */
export const findById = async (id) => {
    const rows = await db.select().from(invitationMedia).where(eq(invitationMedia.id, id)).limit(1);
    return rows[0] ?? null;
};

/**
 * @param {string} fileName
 * @returns {string}
 */
export const filePath = (fileName) => path.join(config.mediaDir, path.basename(fileName));

/**
 * Hapus berkas fisik; abaikan bila sudah tidak ada.
 * @param {string} fileName
 * @returns {void}
 */
const removeFile = (fileName) => {
    try {
        fs.unlinkSync(filePath(fileName));
    } catch {
        // berkas sudah hilang — tidak masalah
    }
};

/**
 * Hapus berkas hasil unggahan yang gagal diproses (mis. validasi setelah multer).
 * @param {string} fileName
 * @returns {void}
 */
export const discardUploadedFile = (fileName) => {
    if (fileName) {
        removeFile(fileName);
    }
};

/**
 * Periksa apakah jenis tertentu boleh diunggah sekarang (tanpa menyentuh disk).
 *
 * Dipakai sebagai middleware SEBELUM multer, agar unggahan yang ditolak
 * (langganan habis / kuota penuh) tidak meninggalkan berkas yatim di disk.
 *
 * @param {{ invitation: any, kind: string }} input
 * @returns {Promise<void>}
 */
export const assertUploadable = async ({ invitation, kind }) => {
    const rule = ruleFor(kind);

    if (!rule) {
        throw AppError.notFound('Jenis media tidak dikenal.');
    }

    if (!rule.many) {
        return;
    }

    const active = await subscriptionService.getActive(invitation.id);

    if (!active) {
        throw new AppError(403, 'Masa aktif undangan belum/tidak lagi berjalan. Perpanjang langganan untuk mengunggah galeri.', {
            code: 'SUBSCRIPTION_REQUIRED',
        });
    }

    const counted = await db.select({ value: sql`count(*)`.mapWith(Number) })
        .from(invitationMedia)
        .where(and(eq(invitationMedia.invitationId, invitation.id), eq(invitationMedia.kind, kind)));

    if ((counted[0]?.value ?? 0) >= config.media.galleryMax) {
        throw AppError.unprocessable(`Galeri maksimal ${config.media.galleryMax} foto.`);
    }
};

/**
 * Sinkronkan array galeri di data undangan dengan baris database.
 * @param {any} invitation
 * @returns {Promise<void>}
 */
const syncGallery = async (invitation) => {
    const rows = await db.select()
        .from(invitationMedia)
        .where(and(eq(invitationMedia.invitationId, invitation.id), eq(invitationMedia.kind, 'gallery')))
        .orderBy(asc(invitationMedia.sortOrder), asc(invitationMedia.createdAt));

    await writeData(invitation, 'gallery', rows.map((row) => mediaUrl(row.id)));
};

/**
 * Simpan berkas yang sudah diunggah menjadi baris media.
 *
 * Galeri mensyaratkan langganan aktif (kebijakan produk) dan dibatasi
 * jumlahnya. Jenis lain boleh diunggah kapan saja.
 *
 * @param {{ invitation: any, kind: string, file: { filename: string, originalname: string, mimetype: string, size: number } }} input
 * @returns {Promise<any>}
 */
export const create = async ({ invitation, kind, file }) => {
    const rule = ruleFor(kind);

    if (!rule) {
        throw AppError.notFound('Jenis media tidak dikenal.');
    }

    // Pertahanan berlapis: rute sudah memeriksa sebelum multer menulis berkas.
    await assertUploadable({ invitation, kind });

    // Normalisasi gambar (orientasi EXIF, crop seragam, kompresi).
    // Jenis non-gambar (musik/video) mengembalikan null dan dibiarkan apa adanya.
    const normalized = await normalizeImage({ kind, fileName: file.filename });

    const finalFile = {
        fileName: normalized?.fileName ?? file.filename,
        mimeType: normalized?.mimeType ?? file.mimetype,
        sizeBytes: normalized?.sizeBytes ?? file.size,
    };

    let created;

    try {
        // Jenis berkas tunggal: ganti yang lama (baris + berkas).
        if (!rule.many) {
            const existing = await db.select()
                .from(invitationMedia)
                .where(and(eq(invitationMedia.invitationId, invitation.id), eq(invitationMedia.kind, kind)));

            for (const row of existing) {
                removeFile(row.fileName);
                await db.delete(invitationMedia).where(eq(invitationMedia.id, row.id));
            }
        }

        const orderRow = await db.select({ value: sql`coalesce(max(${invitationMedia.sortOrder}), -1)`.mapWith(Number) })
            .from(invitationMedia)
            .where(and(eq(invitationMedia.invitationId, invitation.id), eq(invitationMedia.kind, kind)));

        [created] = await db.insert(invitationMedia).values({
            id: newId('mdm'),
            invitationId: invitation.id,
            kind,
            fileName: finalFile.fileName,
            originalName: file.originalname ?? null,
            mimeType: finalFile.mimeType,
            sizeBytes: finalFile.sizeBytes,
            sortOrder: (orderRow[0]?.value ?? -1) + 1,
        }).returning();
    } catch (err) {
        // Jangan tinggalkan berkas hasil normalisasi tanpa baris database.
        removeFile(finalFile.fileName);
        throw err;
    }

    if (rule.many) {
        await syncGallery(invitation);
    } else {
        await writeData(invitation, rule.dataPath, mediaUrl(created.id));
    }

    return created;
};

/**
 * Hapus satu media milik undangan tertentu.
 * @param {{ invitation: any, id: string }} input
 * @returns {Promise<{ status: boolean }>}
 */
export const remove = async ({ invitation, id }) => {
    const row = await findById(id);

    if (!row || row.invitationId !== invitation.id) {
        throw AppError.notFound('Media tidak ditemukan.');
    }

    removeFile(row.fileName);
    await db.delete(invitationMedia).where(eq(invitationMedia.id, row.id));

    const rule = ruleFor(row.kind);

    if (rule?.many) {
        // Rapikan urutan lalu sinkronkan array galeri.
        const rows = await db.select()
            .from(invitationMedia)
            .where(and(eq(invitationMedia.invitationId, invitation.id), eq(invitationMedia.kind, row.kind)))
            .orderBy(asc(invitationMedia.sortOrder), asc(invitationMedia.createdAt));

        for (const [index, item] of rows.entries()) {
            if (item.sortOrder !== index) {
                await db.update(invitationMedia).set({ sortOrder: index }).where(eq(invitationMedia.id, item.id));
            }
        }

        await syncGallery(invitation);
    } else if (rule) {
        // Kosongkan path agar renderer menampilkan placeholder,
        // bukan mengembalikan gambar contoh bawaan template.
        await writeData(invitation, rule.dataPath, '');
    }

    return { status: true };
};

/**
 * Simpan urutan galeri.
 * @param {{ invitation: any, ids: string[] }} input
 * @returns {Promise<{ status: boolean }>}
 */
export const reorder = async ({ invitation, ids }) => {
    const rows = await db.select()
        .from(invitationMedia)
        .where(and(eq(invitationMedia.invitationId, invitation.id), eq(invitationMedia.kind, 'gallery')));

    const owned = new Set(rows.map((row) => row.id));
    const ordered = ids.filter((id) => owned.has(id));

    for (const [index, id] of ordered.entries()) {
        await db.update(invitationMedia).set({ sortOrder: index }).where(eq(invitationMedia.id, id));
    }

    // Id yang tidak disebut diletakkan setelahnya agar tidak hilang.
    const rest = rows.filter((row) => !ordered.includes(row.id))
        .sort((a, b) => a.sortOrder - b.sortOrder);

    for (const [index, row] of rest.entries()) {
        await db.update(invitationMedia)
            .set({ sortOrder: ordered.length + index })
            .where(eq(invitationMedia.id, row.id));
    }

    await syncGallery(invitation);

    return { status: true };
};

/**
 * Ringkasan pemakaian media (untuk indikator kuota di dashboard).
 * @param {string} invitationId
 * @returns {Promise<object>}
 */
export const usage = async (invitationId) => {
    const rows = await db.select({
        kind: invitationMedia.kind,
        total: sql`count(*)`.mapWith(Number),
        bytes: sql`coalesce(sum(${invitationMedia.sizeBytes}), 0)`.mapWith(Number),
    })
        .from(invitationMedia)
        .where(eq(invitationMedia.invitationId, invitationId))
        .groupBy(invitationMedia.kind);

    const byKind = {};

    rows.forEach((row) => {
        byKind[row.kind] = { count: row.total, bytes: row.bytes };
    });

    return {
        by_kind: byKind,
        gallery_count: byKind.gallery?.count ?? 0,
        gallery_max: config.media.galleryMax,
    };
};

/**
 * Daftar media + ringkasan kuota dalam satu panggilan.
 * Dipakai dashboard agar sumber data (baris media) dan angka kuota konsisten.
 * @param {string} invitationId
 * @returns {Promise<{ items: object[], usage: object }>}
 */
export const listWithUsage = async (invitationId) => {
    const rows = await listByInvitation(invitationId);

    return {
        items: rows.map(serialize),
        usage: await usage(invitationId),
    };
};

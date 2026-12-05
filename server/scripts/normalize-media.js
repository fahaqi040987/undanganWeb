import fs from 'node:fs';
import path from 'node:path';
import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { config } from '../config.js';
import { db, closeDb } from '../db/client.js';
import { invitationMedia } from '../db/schema.js';
import { needsNormalize, normalizeImage, profileFor } from '../lib/image-normalize.js';

/**
 * Normalkan ulang seluruh gambar undangan yang sudah terunggah
 * (sebelum fitur normalisasi ada).
 *
 * URL media berbentuk /media/<id> — ID tidak berubah, sehingga semua
 * referensi di kolom data undangan tetap valid.
 *
 * Pemakaian:
 *   node server/scripts/normalize-media.js            # terapkan
 *   node server/scripts/normalize-media.js --dry-run  # hanya laporkan
 */

const dryRun = process.argv.includes('--dry-run');

/**
 * @param {number} bytes
 * @returns {string}
 */
const kb = (bytes) => `${(Number(bytes ?? 0) / 1024).toFixed(0)} KB`;

const main = async () => {
    console.log(dryRun ? 'Mode: DRY RUN (tidak mengubah apa pun)\n' : 'Mode: TERAPKAN\n');

    const rows = await db.select().from(invitationMedia);

    let changed = 0;
    let skipped = 0;
    let missing = 0;
    let failed = 0;
    let savedBytes = 0;

    for (const row of rows) {
        const profile = profileFor(row.kind);

        if (!profile) {
            skipped += 1;
            continue;
        }

        const file = path.join(config.mediaDir, path.basename(row.fileName));

        if (!fs.existsSync(file)) {
            missing += 1;
            console.log(`  ! ${row.id} (${row.kind}) berkas hilang: ${row.fileName}`);
            continue;
        }

        const meta = await sharp(file).metadata();

        if (!needsNormalize(row, meta)) {
            skipped += 1;
            console.log(`  = ${row.kind.padEnd(12)} ${String(meta.width).padStart(5)}x${String(meta.height).padEnd(5)} sudah sesuai target, dilewati`);
            continue;
        }

        const target = `${profile.width}x${profile.height} ${profile.fit} → ${profile.format}`;

        console.log(`  · ${row.kind.padEnd(12)} ${String(meta.width).padStart(5)}x${String(meta.height).padEnd(5)} ${kb(row.sizeBytes).padStart(8)}  → ${target}`);

        if (dryRun) {
            skipped += 1;
            continue;
        }

        try {
            const result = await normalizeImage({ kind: row.kind, fileName: row.fileName });

            if (!result) {
                skipped += 1;
                continue;
            }

            await db.update(invitationMedia)
                .set({
                    fileName: result.fileName,
                    mimeType: result.mimeType,
                    sizeBytes: result.sizeBytes,
                })
                .where(eq(invitationMedia.id, row.id));

            changed += 1;
            savedBytes += Math.max(0, row.sizeBytes - result.sizeBytes);

            console.log(`      ✓ ${result.width}x${result.height} ${kb(result.sizeBytes)} (${result.fileName})`);
        } catch (err) {
            failed += 1;
            console.log(`      ✗ gagal: ${err.message}`);
        }
    }

    console.log('\nRingkasan:');
    console.log(`  total baris : ${rows.length}`);
    console.log(`  dinormalkan : ${changed}`);
    console.log(`  dilewati    : ${skipped} (non-gambar / sudah sesuai / dry-run)`);
    console.log(`  hilang      : ${missing}`);
    console.log(`  gagal       : ${failed}`);
    if (!dryRun) {
        console.log(`  hemat       : ${kb(savedBytes)}`);
    }
};

main()
    .catch((err) => {
        console.error('Skrip gagal:', err);
        process.exitCode = 1;
    })
    .finally(() => closeDb());

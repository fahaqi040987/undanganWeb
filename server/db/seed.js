import { eq } from 'drizzle-orm';
import { config, ensureRuntimeDirs } from '../config.js';
import { db, closeDb } from './client.js';
import { users, themes, plans, paymentAccounts, invitations } from './schema.js';
import { hashPassword } from '../lib/password.js';
import { newId, newToken } from '../lib/ids.js';
import { defaultInvitationData } from '../lib/invitation-data.js';
import { THEMES, PLANS, PAYMENT_ACCOUNTS } from './seed-data.js';

ensureRuntimeDirs();

/**
 * Upsert berdasarkan kolom unik.
 * Primary key TIDAK ikut ditimpa saat update, agar relasi tetap utuh
 * ketika seed dijalankan berulang.
 * @param {any} table
 * @param {any} where
 * @param {object} values
 * @returns {Promise<void>}
 */
const upsert = async (table, where, values) => {
    const existing = await db.select().from(table).where(where).limit(1);

    if (existing.length === 0) {
        await db.insert(table).values(values);
        return;
    }

    const { id, ...rest } = values;
    await db.update(table).set(rest).where(where);
};

/** @returns {Promise<void>} */
const seedThemes = async () => {
    for (const theme of THEMES) {
        await upsert(themes, eq(themes.slug, theme.slug), {
            ...theme,
            cssFile: `/css/themes/${theme.slug}.css`,
            thumbnail: `/assets/themes/${theme.slug}.webp`,
            isActive: true,
        });
    }
    console.log(`  tema        : ${THEMES.length} baris`);
};

/** @returns {Promise<void>} */
const seedPlans = async () => {
    for (const plan of PLANS) {
        await upsert(plans, eq(plans.code, plan.code), { ...plan, currency: 'IDR', isActive: true });
    }
    console.log(`  paket       : ${PLANS.length} baris`);
};

/** @returns {Promise<void>} */
const seedPaymentAccounts = async () => {
    for (const account of PAYMENT_ACCOUNTS) {
        await upsert(paymentAccounts, eq(paymentAccounts.id, account.id), { ...account, isActive: true });
    }
    console.log(`  pembayaran  : ${PAYMENT_ACCOUNTS.length} baris`);
};

/** @returns {Promise<void>} */
const seedUsers = async () => {
    const adminEmail = config.superAdmin.email;

    await upsert(users, eq(users.email, adminEmail), {
        id: newId('usr'),
        email: adminEmail,
        passwordHash: await hashPassword(config.superAdmin.password),
        name: config.superAdmin.name,
        role: 'super_admin',
        emailVerifiedAt: new Date(),
        isActive: true,
    });
    console.log(`  super admin : ${adminEmail}`);

    const demoEmail = 'demo@hapwed.test';
    const demoExisting = await db.select().from(users).where(eq(users.email, demoEmail)).limit(1);

    let demoUserId = demoExisting[0]?.id;

    if (!demoUserId) {
        demoUserId = newId('usr');
        await db.insert(users).values({
            id: demoUserId,
            email: demoEmail,
            passwordHash: await hashPassword('Demo#12345'),
            name: 'Demo Penyewa',
            role: 'tenant',
            emailVerifiedAt: new Date(),
            isActive: true,
        });
        console.log(`  tenant demo : ${demoEmail} / Demo#12345`);
    } else {
        console.log(`  tenant demo : ${demoEmail} (sudah ada)`);
    }

    return demoUserId;
};

/**
 * @param {string} userId
 * @returns {Promise<void>}
 */
const seedDemoInvitation = async (userId) => {
    const slug = 'wahyu-riski';
    const existing = await db.select().from(invitations).where(eq(invitations.slug, slug)).limit(1);

    if (existing.length > 0) {
        console.log(`  undangan    : /u/${slug} (sudah ada)`);
        return;
    }

    await db.insert(invitations).values({
        id: newId('inv'),
        userId,
        themeId: THEMES[0].id,
        slug,
        accessKey: newToken(config.token.accessKeyBytes),
        status: 'draft',
        data: defaultInvitationData(),
        tz: 'Asia/Jakarta',
    });

    console.log(`  undangan    : /u/${slug} (draft)`);
};

const main = async () => {
    console.log('Menjalankan seed...');

    await seedThemes();
    await seedPlans();
    await seedPaymentAccounts();
    const demoUserId = await seedUsers();
    await seedDemoInvitation(demoUserId);

    console.log('Seed selesai.');
};

main()
    .catch((err) => {
        console.error('Seed gagal:', err);
        process.exitCode = 1;
    })
    .finally(() => closeDb());

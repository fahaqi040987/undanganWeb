import { sqliteTable, text, integer, index, uniqueIndex, primaryKey } from 'drizzle-orm/sqlite-core';

/**
 * Timestamp helper: disimpan sebagai epoch milidetik (integer).
 */
const timestamps = {
    createdAt: integer('created_at', { mode: 'timestamp_ms' })
        .notNull()
        .$defaultFn(() => new Date()),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
        .notNull()
        .$defaultFn(() => new Date())
        .$onUpdateFn(() => new Date()),
};

/* ------------------------------------------------------------------ *
 * 1. users — super_admin & tenant
 * ------------------------------------------------------------------ */
export const users = sqliteTable('users', {
    id: text('id').primaryKey(),
    email: text('email').notNull().unique(),
    passwordHash: text('password_hash').notNull(),
    name: text('name').notNull(),
    role: text('role', { enum: ['super_admin', 'tenant'] }).notNull().default('tenant'),
    emailVerifiedAt: integer('email_verified_at', { mode: 'timestamp_ms' }),
    verificationToken: text('verification_token'),
    verificationExpiresAt: integer('verification_expires_at', { mode: 'timestamp_ms' }),
    resetToken: text('reset_token'),
    resetExpiresAt: integer('reset_expires_at', { mode: 'timestamp_ms' }),
    isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
    lastLoginAt: integer('last_login_at', { mode: 'timestamp_ms' }),
    ...timestamps,
}, (t) => [
    index('idx_users_role').on(t.role),
    index('idx_users_verification_token').on(t.verificationToken),
    index('idx_users_reset_token').on(t.resetToken),
]);

/* ------------------------------------------------------------------ *
 * 2. themes — katalog skin CSS
 * ------------------------------------------------------------------ */
export const themes = sqliteTable('themes', {
    id: text('id').primaryKey(),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    description: text('description'),
    cssFile: text('css_file').notNull(),
    thumbnail: text('thumbnail'),
    tokens: text('tokens', { mode: 'json' }),
    isPremium: integer('is_premium', { mode: 'boolean' }).notNull().default(false),
    isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
    ...timestamps,
}, (t) => [
    index('idx_themes_active_sort').on(t.isActive, t.sortOrder),
]);

/* ------------------------------------------------------------------ *
 * 3. plans — paket sewa, HARGA DI-SET ADMIN
 * ------------------------------------------------------------------ */
export const plans = sqliteTable('plans', {
    id: text('id').primaryKey(),
    code: text('code').notNull().unique(),
    name: text('name').notNull(),
    description: text('description'),
    durationDays: integer('duration_days').notNull(),
    price: integer('price').notNull(),
    currency: text('currency').notNull().default('IDR'),
    isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
    ...timestamps,
}, (t) => [
    index('idx_plans_active_sort').on(t.isActive, t.sortOrder),
]);

/* ------------------------------------------------------------------ *
 * 4. theme_plans — override harga per tema (opsional)
 * ------------------------------------------------------------------ */
export const themePlans = sqliteTable('theme_plans', {
    themeId: text('theme_id').notNull().references(() => themes.id, { onDelete: 'cascade' }),
    planId: text('plan_id').notNull().references(() => plans.id, { onDelete: 'cascade' }),
    price: integer('price'),
}, (t) => [
    primaryKey({ columns: [t.themeId, t.planId] }),
]);

/* ------------------------------------------------------------------ *
 * 5. invitations — satu undangan per tenant (+ slug & access key)
 * ------------------------------------------------------------------ */
export const invitations = sqliteTable('invitations', {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    themeId: text('theme_id').references(() => themes.id, { onDelete: 'set null' }),
    slug: text('slug').notNull().unique(),
    accessKey: text('access_key').notNull().unique(),
    status: text('status', { enum: ['draft', 'published', 'expired', 'suspended'] })
        .notNull()
        .default('draft'),
    publishedAt: integer('published_at', { mode: 'timestamp_ms' }),
    data: text('data', { mode: 'json' }),
    tz: text('tz').notNull().default('Asia/Jakarta'),
    tenorKey: text('tenor_key'),
    isFilter: integer('is_filter', { mode: 'boolean' }).notNull().default(false),
    isConfettiAnimation: integer('is_confetti_animation', { mode: 'boolean' }).notNull().default(true),
    canReply: integer('can_reply', { mode: 'boolean' }).notNull().default(true),
    canEdit: integer('can_edit', { mode: 'boolean' }).notNull().default(true),
    canDelete: integer('can_delete', { mode: 'boolean' }).notNull().default(true),
    ...timestamps,
}, (t) => [
    index('idx_invitations_user').on(t.userId),
    index('idx_invitations_status').on(t.status),
    index('idx_invitations_theme').on(t.themeId),
]);

/* ------------------------------------------------------------------ *
 * 5b. invitation_media — berkas unggahan penyewa
 *     Metadata di database, berkas fisik di uploads/media/.
 * ------------------------------------------------------------------ */
export const invitationMedia = sqliteTable('invitation_media', {
    id: text('id').primaryKey(),
    invitationId: text('invitation_id').notNull().references(() => invitations.id, { onDelete: 'cascade' }),
    kind: text('kind', {
        enum: ['groom_photo', 'bride_photo', 'gallery', 'qris', 'music', 'video'],
    }).notNull(),
    fileName: text('file_name').notNull(),
    originalName: text('original_name'),
    mimeType: text('mime_type').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
    ...timestamps,
}, (t) => [
    index('idx_media_invitation_kind').on(t.invitationId, t.kind, t.sortOrder),
]);

/* ------------------------------------------------------------------ *
 * 6. payment_accounts — tujuan transfer/QRIS yang diatur admin
 * ------------------------------------------------------------------ */
export const paymentAccounts = sqliteTable('payment_accounts', {
    id: text('id').primaryKey(),
    method: text('method', { enum: ['bank', 'qris'] }).notNull(),
    label: text('label').notNull(),
    bankName: text('bank_name'),
    accountNumber: text('account_number'),
    accountName: text('account_name'),
    qrisImage: text('qris_image'),
    instructions: text('instructions'),
    isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
    ...timestamps,
}, (t) => [
    index('idx_payment_accounts_active_sort').on(t.isActive, t.sortOrder),
]);

/* ------------------------------------------------------------------ *
 * 7. orders — pesanan sewa (manual transfer + verifikasi admin)
 * ------------------------------------------------------------------ */
export const orders = sqliteTable('orders', {
    id: text('id').primaryKey(),
    code: text('code').notNull().unique(),
    userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    invitationId: text('invitation_id').notNull().references(() => invitations.id, { onDelete: 'cascade' }),
    planId: text('plan_id').notNull().references(() => plans.id, { onDelete: 'restrict' }),
    themeId: text('theme_id').references(() => themes.id, { onDelete: 'set null' }),
    amount: integer('amount').notNull(),
    currency: text('currency').notNull().default('IDR'),
    durationDays: integer('duration_days').notNull(),
    status: text('status', {
        enum: ['pending', 'awaiting_verification', 'paid', 'rejected', 'expired', 'cancelled'],
    }).notNull().default('pending'),
    paymentAccountId: text('payment_account_id').references(() => paymentAccounts.id, { onDelete: 'set null' }),
    paymentMethod: text('payment_method', { enum: ['bank', 'qris'] }),
    proofFile: text('proof_file'),
    proofUploadedAt: integer('proof_uploaded_at', { mode: 'timestamp_ms' }),
    tenantNote: text('tenant_note'),
    adminNote: text('admin_note'),
    verifiedBy: text('verified_by').references(() => users.id, { onDelete: 'set null' }),
    verifiedAt: integer('verified_at', { mode: 'timestamp_ms' }),
    expiresAt: integer('expires_at', { mode: 'timestamp_ms' }),
    ...timestamps,
}, (t) => [
    index('idx_orders_user').on(t.userId),
    index('idx_orders_invitation').on(t.invitationId),
    index('idx_orders_status').on(t.status),
]);

/* ------------------------------------------------------------------ *
 * 8. subscriptions — masa aktif undangan
 * ------------------------------------------------------------------ */
export const subscriptions = sqliteTable('subscriptions', {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    invitationId: text('invitation_id').notNull().references(() => invitations.id, { onDelete: 'cascade' }),
    planId: text('plan_id').references(() => plans.id, { onDelete: 'set null' }),
    orderId: text('order_id').references(() => orders.id, { onDelete: 'set null' }),
    startsAt: integer('starts_at', { mode: 'timestamp_ms' }).notNull(),
    endsAt: integer('ends_at', { mode: 'timestamp_ms' }).notNull(),
    status: text('status', { enum: ['active', 'expired', 'cancelled'] }).notNull().default('active'),
    ...timestamps,
}, (t) => [
    index('idx_subscriptions_invitation_status').on(t.invitationId, t.status),
    index('idx_subscriptions_ends_at').on(t.endsAt),
    index('idx_subscriptions_user').on(t.userId),
]);

/* ------------------------------------------------------------------ *
 * 9. settings — key-value platform
 * ------------------------------------------------------------------ */
export const settings = sqliteTable('settings', {
    key: text('key').primaryKey(),
    value: text('value'),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
        .notNull()
        .$defaultFn(() => new Date())
        .$onUpdateFn(() => new Date()),
});

/* ------------------------------------------------------------------ *
 * 10. comments — ucapan & doa + presensi
 * ------------------------------------------------------------------ */
export const comments = sqliteTable('comments', {
    id: text('id').primaryKey(),
    invitationId: text('invitation_id').notNull().references(() => invitations.id, { onDelete: 'cascade' }),
    parentId: text('parent_id'),
    name: text('name').notNull(),
    presence: integer('presence').notNull().default(0),
    comment: text('comment'),
    gifUrl: text('gif_url'),
    own: text('own').notNull(),
    ip: text('ip'),
    userAgent: text('user_agent'),
    isAdmin: integer('is_admin', { mode: 'boolean' }).notNull().default(false),
    likeCount: integer('like_count').notNull().default(0),
    deletedAt: integer('deleted_at', { mode: 'timestamp_ms' }),
    ...timestamps,
}, (t) => [
    index('idx_comments_invitation').on(t.invitationId, t.createdAt),
    index('idx_comments_parent').on(t.parentId),
    uniqueIndex('uq_comments_own').on(t.own),
]);

/* ------------------------------------------------------------------ *
 * 11. comment_likes
 * ------------------------------------------------------------------ */
export const commentLikes = sqliteTable('comment_likes', {
    id: text('id').primaryKey(),
    commentId: text('comment_id').notNull().references(() => comments.id, { onDelete: 'cascade' }),
    visitorKey: text('visitor_key').notNull(),
    ip: text('ip'),
    createdAt: integer('created_at', { mode: 'timestamp_ms' })
        .notNull()
        .$defaultFn(() => new Date()),
}, (t) => [
    uniqueIndex('uq_comment_likes_visitor').on(t.commentId, t.visitorKey),
    index('idx_comment_likes_comment').on(t.commentId),
]);

/* ------------------------------------------------------------------ *
 * 12. audit_logs — jejak aksi admin (verifikasi order, dll)
 * ------------------------------------------------------------------ */
export const auditLogs = sqliteTable('audit_logs', {
    id: text('id').primaryKey(),
    actorId: text('actor_id').references(() => users.id, { onDelete: 'set null' }),
    action: text('action').notNull(),
    targetType: text('target_type'),
    targetId: text('target_id'),
    meta: text('meta', { mode: 'json' }),
    ip: text('ip'),
    createdAt: integer('created_at', { mode: 'timestamp_ms' })
        .notNull()
        .$defaultFn(() => new Date()),
}, (t) => [
    index('idx_audit_logs_actor').on(t.actorId),
    index('idx_audit_logs_action').on(t.action),
    index('idx_audit_logs_created').on(t.createdAt),
]);

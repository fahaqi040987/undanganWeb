import fs from 'node:fs';
import path from 'node:path';
import { config as loadEnv } from 'dotenv';
import { defineConfig } from 'drizzle-kit';

loadEnv({ path: path.resolve(process.cwd(), '.env'), quiet: true });

const databasePath = process.env.DATABASE_PATH ?? './data/app.db';

// drizzle-kit tidak membuat direktori induk secara otomatis.
fs.mkdirSync(path.dirname(path.resolve(databasePath)), { recursive: true });

export default defineConfig({
    dialect: 'sqlite',
    schema: './server/db/schema.js',
    out: './server/db/migrations',
    dbCredentials: {
        url: databasePath,
    },
    verbose: true,
    strict: true,
});

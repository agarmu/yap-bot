import { drizzle } from "drizzle-orm/bun-sqlite";
import { env } from "@/env";
import { Database } from "bun:sqlite";
import { migrate } from "drizzle-orm/bun-sqlite/migrator";
import { sql } from "drizzle-orm";
import * as Sentry from "@sentry/bun";

export const db = drizzle(
    new Database(env.DB_FILENAME, { safeIntegers: true }),
);
db.run(sql`PRAGMA journal_mode=WAL`);
migrate(db, { migrationsFolder: "./drizzle" });

// Check all tables on startup, including indexes created by migrations.
// https://sqlite.org/pragma.html#pragma_optimize
db.run(sql`PRAGMA optimize=0x10002`);

function optimize() {
    try {
        db.run(sql`PRAGMA optimize`);
    } catch (error) {
        Sentry.captureException(error);
        console.error("Failed to optimize SQLite database", error);
    }
}

// Keep planner statistics current without keeping short-lived scripts alive.
const optimizeInterval = setInterval(optimize, 24 * 60 * 60 * 1000);
optimizeInterval.unref();

process.on("exit", () => {
    clearInterval(optimizeInterval);
    optimize();
    db.$client.close();
});

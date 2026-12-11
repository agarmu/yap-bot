import * as Sentry from "@sentry/bun";

/** Trace execution of a Drizzle query without including its bound parameters. */
export function traceQuery<T>(
    query: PromiseLike<T> & { toSQL(): { sql: string } },
): Promise<T> {
    const { sql } = query.toSQL();
    return Sentry.startSpan(
        {
            name: sql,
            op: "db.query",
            attributes: {
                "db.system": "sqlite",
                "db.statement": sql,
            },
        },
        async () => await query,
    );
}

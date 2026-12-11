import * as Sentry from "@sentry/bun";

Sentry.init({
    dsn: "https://2dc28d089fed42a10decc6fd862b8ce3@o4510744753405952.ingest.us.sentry.io/4512585532243968",
    tracesSampleRate: 1.0,
});

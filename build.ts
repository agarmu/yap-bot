import { sentryBunPlugin } from "@sentry/bun/plugin";

await Bun.build({
    entrypoints: ["./src/index.ts"],
    target: "bun",
    outdir: "./dist",
    plugins: [sentryBunPlugin()],
});

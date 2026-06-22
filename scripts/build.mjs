import { build, context } from "esbuild";
import { cp, mkdir, rm } from "node:fs/promises";

const watch = process.argv.includes("--watch");
const minify = process.argv.includes("--minify");

const outdir = "dist";

const entryPoints = {
  "background/index": "src/background/index.ts",
  "popup/index": "src/popup/index.ts"
};

async function copyStaticAssets() {
  await mkdir(outdir, { recursive: true });
  await cp("src/manifest.json", `${outdir}/manifest.json`);
  await cp("src/icons", `${outdir}/icons`, { recursive: true });
  await cp("src/_locales", `${outdir}/_locales`, { recursive: true });
  await cp("src/popup/popup.html", `${outdir}/popup/popup.html`);
  await cp("src/popup/popup.css", `${outdir}/popup/popup.css`);
}

const buildOptions = {
  entryPoints,
  entryNames: "[dir]/[name]",
  bundle: true,
  outdir,
  format: "esm",
  target: "firefox109",
  sourcemap: !minify,
  minify
};

async function run() {
  await rm(outdir, { recursive: true, force: true });

  if (watch) {
    const ctx = await context(buildOptions);
    await ctx.watch();
    await copyStaticAssets();
    console.log("Watching for changes...");
  } else {
    await build(buildOptions);
    await copyStaticAssets();
    console.log("Build complete.");
  }
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});

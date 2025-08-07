import { build, context } from "esbuild";
import { existsSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";

const isServe = process.argv.includes("--serve");
const isBuild = process.argv.includes("--build");

const outdir = "dist";
if (!existsSync(outdir)) mkdirSync(outdir, { recursive: true });

const common = {
  entryPoints: [resolve("src/main.ts")],
  bundle: true,
  format: "esm",
  sourcemap: true,
  outdir,
  target: ["es2020"],
  logLevel: "info"
};

async function run() {
  if (isServe) {
    const ctx = await context({
      ...common,
      loader: { ".ts": "ts" },
      metafile: false
    });
    await ctx.serve({
      servedir: ".",
      port: 5173,
      host: "localhost"
    });
    console.log(
      "Dev server running at http://localhost:5173 (serving index.html)"
    );
  } else if (isBuild) {
    await build({
      ...common,
      minify: true
    });
    console.log("Build complete.");
  } else {
    console.log(
      "Use `npm run dev` to serve or `npm run build` to build the project."
    );
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
}); 
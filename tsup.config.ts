import { defineConfig } from "tsup";

export default defineConfig([
  // Library: ESM + CJS + type declarations.
  {
    entry: { index: "src/index.ts" },
    format: ["esm", "cjs"],
    dts: true,
    clean: true,
    sideEffects: false,
  },
  // CLI: ESM only, with a shebang so `npx @nexsend/sdk` is directly executable.
  {
    entry: { cli: "src/cli.ts" },
    format: ["esm"],
    dts: false,
    clean: false,
    banner: { js: "#!/usr/bin/env node" },
  },
]);

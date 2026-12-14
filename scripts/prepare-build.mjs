import { mkdirSync, writeFileSync, readFileSync } from "node:fs";

const version = Date.now();
const pkg = JSON.parse(readFileSync("package.json", "utf8"));

mkdirSync("src/generated", { recursive: true });
writeFileSync(
  "src/generated/version.ts",
  `// Gerado por scripts/prepare-build.mjs antes de cada build.\nexport const BUILD_VERSION = ${version};\nexport const APP_VERSION = ${JSON.stringify(pkg.version)};\n`,
);
writeFileSync(".build-version", String(version));
console.log(`build ${version}`);

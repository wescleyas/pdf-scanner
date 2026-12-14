import { readFileSync, writeFileSync, copyFileSync, existsSync } from "node:fs";

const pkg = JSON.parse(readFileSync("package.json", "utf8"));
const version = Number(readFileSync(".build-version", "utf8").trim());
const payload = {
  app: "pdf-scanner",
  name: "PDF&Scanner",
  version,
  packageVersion: pkg.version,
  builtAt: new Date(version).toISOString(),
};

writeFileSync("dist/version.json", `${JSON.stringify(payload, null, 2)}\n`);

// GitHub Pages não tem fallback de rota: a cópia 404 mantém as rotas do React Router.
if (process.argv.includes("--pages") && existsSync("dist/index.html")) {
  copyFileSync("dist/index.html", "dist/404.html");
}

console.log(`version.json: ${version}`);

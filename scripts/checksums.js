const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");

const releaseDir = path.resolve(__dirname, "../release");
const supported = new Set([".dmg", ".zip", ".exe"]);
const { version } = require("../package.json");
const artifactPrefix = `Shelf-${version}-`;

if (!fs.existsSync(releaseDir)) {
  console.error("Каталог release не найден. Сначала соберите приложение.");
  process.exit(1);
}

const artifacts = fs.readdirSync(releaseDir, { withFileTypes: true })
  .filter((entry) => entry.isFile() && entry.name.startsWith(artifactPrefix) && supported.has(path.extname(entry.name)))
  .map((entry) => entry.name)
  .sort();

if (!artifacts.length) {
  console.error("В release нет готовых DMG, ZIP или EXE артефактов.");
  process.exit(1);
}

const lines = artifacts.map((name) => {
  const hash = createHash("sha256").update(fs.readFileSync(path.join(releaseDir, name))).digest("hex");
  return `${hash}  ${name}`;
});

fs.writeFileSync(path.join(releaseDir, "SHA256SUMS.txt"), `${lines.join("\n")}\n`);
console.log(lines.join("\n"));

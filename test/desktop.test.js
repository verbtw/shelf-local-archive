const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

test("desktop entrypoints and packaged files exist", () => {
  const root = path.resolve(__dirname, "..");
  for (const relative of ["desktop/main.js", "desktop/preload.js", "public/index.html", "public/app.js", "server.js", "build/icon.png"]) {
    assert.equal(fs.existsSync(path.join(root, relative)), true, `${relative} must exist`);
  }
});

test("Electron security defaults stay enabled", () => {
  const main = fs.readFileSync(path.resolve(__dirname, "../desktop/main.js"), "utf8");
  const preload = fs.readFileSync(path.resolve(__dirname, "../desktop/preload.js"), "utf8");
  assert.match(main, /contextIsolation:\s*true/);
  assert.match(main, /nodeIntegration:\s*false/);
  assert.match(main, /sandbox:\s*true/);
  assert.match(main, /setWindowOpenHandler\(\(\) => \(\{ action: "deny" \}\)\)/);
  assert.match(main, /shell\.trashItem/);
  assert.match(preload, /canTrash:\s*true/);
});

test("builder config produces native platform artifacts", () => {
  const pkg = require("../package.json");
  assert.equal(pkg.main, "desktop/main.js");
  assert.equal(pkg.build.appId, "app.shelf.archive");
  assert.deepEqual(pkg.build.mac.target, ["dmg", "zip"]);
  assert.deepEqual(pkg.build.win.target.map((item) => item.target), ["nsis", "portable"]);
  assert.deepEqual(pkg.build.win.target[0].arch, ["x64"]);
  assert.match(pkg.build.win.artifactName, /setup/);
  assert.match(pkg.build.portable.artifactName, /portable/);
  assert.match(pkg.scripts["desktop:mac"], /--publish never/);
  assert.match(pkg.scripts["desktop:win"], /--publish never/);
});

test("release checksum script is present", () => {
  const pkg = require("../package.json");
  assert.equal(pkg.scripts["release:checksums"], "node scripts/checksums.js");
  assert.equal(fs.existsSync(path.resolve(__dirname, "../scripts/checksums.js")), true);
  assert.match(fs.readFileSync(path.resolve(__dirname, "../scripts/checksums.js"), "utf8"), /artifactPrefix/);
});

test("desktop UI ships Russian and English localization", () => {
  const html = fs.readFileSync(path.resolve(__dirname, "../public/index.html"), "utf8");
  const app = fs.readFileSync(path.resolve(__dirname, "../public/app.js"), "utf8");
  assert.match(html, /data-language="ru"/);
  assert.match(html, /data-language="en"/);
  assert.match(app, /localStorage\.setItem\("shelf\.language"/);
  assert.match(app, /ru:\s*\{/);
  assert.match(app, /en:\s*\{/);
});

test("cleanup UI requires review before moving files to Trash", () => {
  const html = fs.readFileSync(path.resolve(__dirname, "../public/index.html"), "utf8");
  const app = fs.readFileSync(path.resolve(__dirname, "../public/app.js"), "utf8");
  assert.match(html, /id="cleanupTray"/);
  assert.match(html, /id="trashDialog"/);
  assert.match(html, /id="confirmTrash"/);
  assert.match(app, /fetch\("\/api\/trash"/);
});

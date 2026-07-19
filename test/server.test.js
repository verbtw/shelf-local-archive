const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const os = require("node:os");
const fs = require("node:fs/promises");
const { expandHome, fileType, matchesIgnorePattern, isProtectedBundlePath, buildFtsQuery, scanDirectory, findDuplicates, buildSuggestions, buildChangeSet, normalizeAnnotation, annotationSearchText, summary, startServer } = require("../server");

test("expandHome expands a tilde path", () => {
  assert.equal(expandHome("~/Downloads"), path.join(os.homedir(), "Downloads"));
});

test("fileType returns friendly categories", () => {
  assert.equal(fileType("pdf"), "PDF");
  assert.equal(fileType("png"), "Изображение");
  assert.equal(fileType("xyz"), "XYZ");
});

test("ignore patterns support exact names and extension masks", () => {
  assert.equal(matchesIgnorePattern("dist", ["dist", "*.tmp"]), true);
  assert.equal(matchesIgnorePattern("cache.TMP", ["dist", "*.tmp"]), true);
  assert.equal(matchesIgnorePattern("document.pdf", ["dist", "*.tmp"]), false);
});

test("application bundles are protected from indexing and cleanup", async () => {
  assert.equal(isProtectedBundlePath("/Downloads/Editor.app/Contents/file.bin"), true);
  assert.equal(isProtectedBundlePath("C:\\Tools\\Widget.plugin\\data.bin"), true);
  assert.equal(isProtectedBundlePath("/Downloads/archive.zip"), false);
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "shelf-bundle-"));
  const bundle = path.join(directory, "Editor.app", "Contents");
  await fs.mkdir(bundle, { recursive: true });
  await fs.writeFile(path.join(bundle, "required.bin"), "required");
  try {
    const result = await scanDirectory(directory);
    assert.equal(result.files.length, 0);
    assert.equal(result.scanStats.ignored, 1);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test("FTS query tokenizes user text into safe prefix terms", () => {
  assert.equal(buildFtsQuery("  SQLite архитектура  "), '"sqlite"* AND "архитектура"*');
  assert.equal(buildFtsQuery("---"), "");
});

test("summary aggregates size, count and types", () => {
  const files = [
    { size: 10, type: "PDF", modifiedAt: new Date().toISOString() },
    { size: 25, type: "PDF", modifiedAt: "2020-01-01T00:00:00.000Z" }
  ];
  assert.deepEqual(summary(files), { count: 2, totalSize: 35, recent: 1, byType: { PDF: 2 }, duplicateCount: 0, reclaimable: 0, searchableCount: 0, pdfSearchableCount: 0 });
});

test("summary includes reclaimable duplicate space", () => {
  const files = [{ size: 10, type: "PDF", modifiedAt: new Date().toISOString() }];
  const groups = [{ reclaimable: 20, files: [{}, {}, {}] }];
  assert.equal(summary(files, groups).duplicateCount, 2);
  assert.equal(summary(files, groups).reclaimable, 20);
});

test("findDuplicates verifies content instead of trusting file size", async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "shelf-test-"));
  const first = path.join(directory, "first.txt");
  const second = path.join(directory, "second.txt");
  const different = path.join(directory, "different.txt");
  await Promise.all([
    fs.writeFile(first, "same-content"),
    fs.writeFile(second, "same-content"),
    fs.writeFile(different, "othercontent")
  ]);
  try {
    const files = [first, second, different].map((filePath) => ({ path: filePath, size: 12 }));
    const groups = await findDuplicates(files);
    assert.equal(groups.length, 1);
    assert.equal(groups[0].files.length, 2);
    assert.equal(groups[0].reclaimable, 12);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test("buildSuggestions flags old installers and copy-like names", () => {
  const now = new Date("2026-07-16T00:00:00.000Z").getTime();
  const files = [
    { name: "tool.dmg", type: "Установщик", size: 20, modifiedAt: "2026-01-01T00:00:00.000Z" },
    { name: "report copy.pdf", type: "PDF", size: 20, modifiedAt: "2026-07-15T00:00:00.000Z" }
  ];
  assert.deepEqual(buildSuggestions(files, now).map((item) => item.id), ["old-installers", "copy-like"]);
});

test("buildChangeSet reports added, modified and removed files", () => {
  const previous = [
    { path: "/old.txt", size: 1, modifiedAt: "2026-01-01T00:00:00.000Z" },
    { path: "/changed.txt", size: 1, modifiedAt: "2026-01-01T00:00:00.000Z" }
  ];
  const current = [
    { path: "/new.txt", size: 1, modifiedAt: "2026-01-01T00:00:00.000Z" },
    { path: "/changed.txt", size: 2, modifiedAt: "2026-01-01T00:00:00.000Z" }
  ];
  assert.deepEqual(buildChangeSet(current, previous).counts, { added: 1, modified: 1, removed: 1 });
});

test("normalizeAnnotation trims and limits user metadata", () => {
  assert.deepEqual(normalizeAnnotation({ favorite: 1, tags: [" work ", "work", "x".repeat(40)], note: " note " }), {
    favorite: true,
    tags: ["work", "xxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"],
    note: "note"
  });
});

test("annotationSearchText makes tags and notes indexable", () => {
  assert.equal(annotationSearchText({ tags: ["чек", "работа"], note: "Оплатить до пятницы" }), "чек работа Оплатить до пятницы");
});

test("scanDirectory reuses content and hashes for unchanged files", async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "shelf-reuse-"));
  const filePath = path.join(directory, "note.txt");
  await fs.writeFile(filePath, "searchable note");
  try {
    const first = await scanDirectory(directory);
    first.files[0].hash = "known-hash";
    const second = await scanDirectory(directory, first.files);
    assert.equal(second.scanStats.reused, 1);
    assert.equal(second.scanStats.analyzed, 0);
    assert.equal(second.files[0].searchText, "searchable note");
    assert.equal(second.files[0].hash, "known-hash");
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test("scanDirectory can be cancelled between filesystem steps", async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "shelf-cancel-"));
  try {
    await assert.rejects(scanDirectory(directory, [], { isCancelled: () => true }), (error) => error.code === "SCAN_CANCELLED");
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test("trash endpoint accepts only indexed files and delegates recoverable removal", async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "shelf-trash-"));
  const filePath = path.join(directory, "remove-me.txt");
  await fs.writeFile(filePath, "temporary");
  const started = await startServer(0, { trashItem: (target) => fs.rename(target, `${target}.trashed`) });
  try {
    const scanResponse = await fetch(`${started.url}/api/scan`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ directory }) });
    assert.equal(scanResponse.status, 200);
    const trashResponse = await fetch(`${started.url}/api/trash`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ paths: [filePath] }) });
    assert.equal(trashResponse.status, 200);
    assert.equal((await trashResponse.json()).trashed[0], filePath);
    await assert.rejects(fs.access(filePath));
    await fs.access(`${filePath}.trashed`);
  } finally {
    await new Promise((resolve) => started.server.close(resolve));
    await fs.rm(directory, { recursive: true, force: true });
  }
});

const http = require("node:http");
const fs = require("node:fs/promises");
const fsSync = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { createHash, randomUUID } = require("node:crypto");
const { execFile } = require("node:child_process");
const { promisify } = require("node:util");
const { DatabaseSync } = require("node:sqlite");

const PORT = Number(process.env.PORT || 4173);
const PUBLIC_DIR = path.join(__dirname, "public");
const MAX_FILES = 10_000;
const MAX_DEPTH = 12;
const MAX_HASH_SIZE = 250 * 1024 * 1024;
const DATA_DIR = process.env.SHELF_DATA_DIR || path.join(__dirname, ".data");

fsSync.mkdirSync(DATA_DIR, { recursive: true });
const db = new DatabaseSync(path.join(DATA_DIR, "shelf.db"));
db.exec("PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA busy_timeout = 3000;");
db.exec(`
  CREATE TABLE IF NOT EXISTS catalogs (
    root TEXT PRIMARY KEY,
    scanned_at TEXT NOT NULL,
    file_count INTEGER NOT NULL,
    total_size INTEGER NOT NULL,
    payload TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS indexed_files (
    catalog_root TEXT NOT NULL,
    id TEXT NOT NULL,
    name TEXT NOT NULL,
    path TEXT NOT NULL,
    relative_path TEXT NOT NULL,
    folder TEXT NOT NULL,
    extension TEXT NOT NULL,
    type TEXT NOT NULL,
    size INTEGER NOT NULL,
    modified_at TEXT NOT NULL,
    preview TEXT NOT NULL,
    search_text TEXT NOT NULL,
    content_source TEXT NOT NULL,
    hash TEXT,
    PRIMARY KEY (catalog_root, id)
  );
  CREATE INDEX IF NOT EXISTS indexed_files_root_type ON indexed_files(catalog_root, type);
  CREATE VIRTUAL TABLE IF NOT EXISTS file_search USING fts5(
    catalog_root UNINDEXED,
    id UNINDEXED,
    name,
    relative_path,
    search_text,
    tokenize = 'unicode61'
  );
  CREATE TABLE IF NOT EXISTS file_annotations (
    path TEXT PRIMARY KEY,
    favorite INTEGER NOT NULL DEFAULT 0,
    tags_json TEXT NOT NULL DEFAULT '[]',
    note TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL
  );
`);
const activePaths = new Set();
const execFileAsync = promisify(execFile);
const scanJobs = new Map();
let trashItemHandler = null;

const TYPE_MAP = {
  pdf: "PDF",
  doc: "Документ",
  docx: "Документ",
  txt: "Текст",
  md: "Текст",
  rtf: "Текст",
  csv: "Таблица",
  xls: "Таблица",
  xlsx: "Таблица",
  numbers: "Таблица",
  jpg: "Изображение",
  jpeg: "Изображение",
  png: "Изображение",
  gif: "Изображение",
  webp: "Изображение",
  heic: "Изображение",
  svg: "Изображение",
  mp3: "Аудио",
  wav: "Аудио",
  m4a: "Аудио",
  mp4: "Видео",
  mov: "Видео",
  mkv: "Видео",
  zip: "Архив",
  rar: "Архив",
  "7z": "Архив",
  dmg: "Установщик",
  pkg: "Установщик",
  js: "Код",
  ts: "Код",
  tsx: "Код",
  jsx: "Код",
  py: "Код",
  json: "Код",
  html: "Код",
  css: "Код"
};

const TEXT_EXTENSIONS = new Set(["txt", "md", "csv", "json", "js", "ts", "tsx", "jsx", "py", "html", "css", "xml", "yml", "yaml"]);

function expandHome(input) {
  if (!input || input === "~") return os.homedir();
  return input.startsWith("~/") ? path.join(os.homedir(), input.slice(2)) : path.resolve(input);
}

function fileType(ext) {
  return TYPE_MAP[ext] || (ext ? ext.toUpperCase() : "Без расширения");
}

async function textData(filePath, ext, size) {
  if (!TEXT_EXTENSIONS.has(ext) || size > 512_000) return { preview: "", searchText: "" };
  try {
    const text = await fs.readFile(filePath, "utf8");
    const normalized = text.replace(/\s+/g, " ").trim();
    return { preview: normalized.slice(0, 220), searchText: normalized.slice(0, 12_000) };
  } catch {
    return { preview: "", searchText: "" };
  }
}

async function pdfData(filePath, size) {
  if (size > 50 * 1024 * 1024) return { preview: "", searchText: "", contentSource: "" };
  try {
    const { stdout } = await execFileAsync("pdftotext", [filePath, "-"], { timeout: 8_000, maxBuffer: 2 * 1024 * 1024 });
    const normalized = stdout.replace(/\s+/g, " ").trim();
    return { preview: normalized.slice(0, 220), searchText: normalized.slice(0, 24_000), contentSource: normalized ? "pdf" : "" };
  } catch {
    if (process.platform !== "darwin") return { preview: "", searchText: "", contentSource: "" };
  }
  try {
    const { stdout } = await execFileAsync("/usr/bin/mdls", ["-raw", "-name", "kMDItemTextContent", filePath], { timeout: 8_000, maxBuffer: 2 * 1024 * 1024 });
    const normalized = stdout.replace(/\s+/g, " ").trim();
    if (!normalized || normalized === "(null)") return { preview: "", searchText: "", contentSource: "" };
    return { preview: normalized.slice(0, 220), searchText: normalized.slice(0, 24_000), contentSource: "pdf" };
  } catch {
    return { preview: "", searchText: "", contentSource: "" };
  }
}

async function searchableData(filePath, ext, size) {
  if (ext === "pdf") return pdfData(filePath, size);
  const data = await textData(filePath, ext, size);
  return { ...data, contentSource: data.searchText ? "text" : "" };
}

function matchesIgnorePattern(name, patterns) {
  return patterns.some((pattern) => {
    const normalized = pattern.trim().toLowerCase();
    if (!normalized) return false;
    if (normalized.startsWith("*.")) return name.toLowerCase().endsWith(normalized.slice(1));
    return name.toLowerCase() === normalized;
  });
}

function isProtectedBundlePath(filePath) {
  return /\.(app|framework|bundle|plugin|appex)(?:[\\/]|$)/i.test(filePath);
}

async function scanDirectory(root, previousFiles = [], options = {}) {
  const files = [];
  const skipped = [];
  const queue = [{ dir: root, depth: 0 }];
  let queueIndex = 0;
  const previousByPath = new Map(previousFiles.map((file) => [file.path, file]));
  const ignoredPatterns = Array.isArray(options.ignoredPatterns) ? options.ignoredPatterns.slice(0, 50) : [];
  let reused = 0;
  let ignored = 0;

  while (queueIndex < queue.length && files.length < MAX_FILES) {
    if (options.isCancelled?.()) {
      const error = new Error("SCAN_CANCELLED");
      error.code = "SCAN_CANCELLED";
      throw error;
    }
    const { dir, depth } = queue[queueIndex++];
    let entries;
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch (error) {
      skipped.push({ path: dir, reason: error.code || "READ_ERROR" });
      continue;
    }

    for (const entry of entries) {
      if (options.isCancelled?.()) {
        const error = new Error("SCAN_CANCELLED");
        error.code = "SCAN_CANCELLED";
        throw error;
      }
      if (entry.name.startsWith(".") || entry.name === "node_modules" || matchesIgnorePattern(entry.name, ignoredPatterns)) {
        ignored += 1;
        continue;
      }
      const fullPath = path.join(dir, entry.name);
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) {
        if (isProtectedBundlePath(fullPath)) {
          ignored += 1;
          continue;
        }
        if (depth < MAX_DEPTH) queue.push({ dir: fullPath, depth: depth + 1 });
        continue;
      }
      if (!entry.isFile()) continue;

      try {
        const stat = await fs.stat(fullPath);
        const ext = path.extname(entry.name).slice(1).toLowerCase();
        const previous = previousByPath.get(fullPath);
        const unchanged = previous && previous.size === stat.size && new Date(previous.modifiedAt).getTime() === stat.mtime.getTime();
        const content = unchanged
          ? { preview: previous.preview || "", searchText: previous.searchText || "", contentSource: previous.contentSource || "", hash: previous.hash }
          : await searchableData(fullPath, ext, stat.size);
        if (unchanged) reused += 1;
        files.push({
          id: createHash("sha1").update(fullPath).digest("hex").slice(0, 12),
          name: entry.name,
          path: fullPath,
          relativePath: path.relative(root, fullPath),
          folder: path.dirname(path.relative(root, fullPath)) || ".",
          extension: ext,
          type: fileType(ext),
          size: stat.size,
          modifiedAt: stat.mtime.toISOString(),
          preview: content.preview,
          searchText: content.searchText,
          contentSource: content.contentSource,
          ...(content.hash ? { hash: content.hash } : {})
        });
        if (files.length % 25 === 0) options.onProgress?.({ files: files.length, directory: path.relative(root, dir) || "." });
      } catch (error) {
        skipped.push({ path: fullPath, reason: error.code || "STAT_ERROR" });
      }
    }
    options.onProgress?.({ files: files.length, directory: path.relative(root, dir) || "." });
  }

  return { files, skipped, limited: files.length >= MAX_FILES, scanStats: { reused, analyzed: files.length - reused, ignored } };
}

function hashFile(filePath) {
  return new Promise((resolve, reject) => {
    const hash = createHash("sha256");
    const stream = fsSync.createReadStream(filePath);
    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("error", reject);
    stream.on("end", () => resolve(hash.digest("hex")));
  });
}

async function findDuplicates(files, options = {}) {
  const bySize = new Map();
  for (const file of files) {
    if (!file.size || file.size > MAX_HASH_SIZE) continue;
    if (!bySize.has(file.size)) bySize.set(file.size, []);
    bySize.get(file.size).push(file);
  }

  const groups = [];
  for (const candidates of [...bySize.values()].filter((items) => items.length > 1)) {
    if (options.isCancelled?.()) {
      const error = new Error("SCAN_CANCELLED");
      error.code = "SCAN_CANCELLED";
      throw error;
    }
    const byHash = new Map();
    for (const file of candidates) {
      try {
        const hash = file.hash || await hashFile(file.path);
        file.hash = hash;
        if (!byHash.has(hash)) byHash.set(hash, []);
        byHash.get(hash).push(file);
      } catch {
        // A file may disappear or lose permissions while a scan is running.
      }
    }
    for (const [hash, matches] of byHash) {
      if (matches.length > 1) groups.push({ hash: hash.slice(0, 12), size: matches[0].size, reclaimable: matches[0].size * (matches.length - 1), files: matches });
    }
  }
  return groups.sort((a, b) => b.reclaimable - a.reclaimable);
}

function buildSuggestions(files, now = Date.now()) {
  const daysOld = (file) => (now - new Date(file.modifiedAt).getTime()) / (24 * 60 * 60 * 1000);
  const suggestions = [];
  const installers = files.filter((file) => file.type === "Установщик" && daysOld(file) > 30);
  const copyLike = files.filter((file) => /(\bcopy\b|копия|\(\d+\)(?=\.[^.]+$))/i.test(file.name));
  const oldLarge = files.filter((file) => file.size >= 100 * 1024 * 1024 && daysOld(file) > 180);
  const vagueNames = files.filter((file) => /^(untitled|document|download|image|без названия)(\W|$)/i.test(file.name));

  if (installers.length) suggestions.push({ id: "old-installers", title: "Старые установщики", description: "Эти установочные файлы не менялись больше месяца.", files: installers });
  if (copyLike.length) suggestions.push({ id: "copy-like", title: "Похожие на копии", description: "Название похоже на автоматически созданную копию. Содержимое может отличаться.", files: copyLike });
  if (oldLarge.length) suggestions.push({ id: "old-large", title: "Давно не открывали", description: "Крупные файлы старше полугода — хорошие кандидаты для ручной проверки.", files: oldLarge });
  if (vagueNames.length) suggestions.push({ id: "vague-names", title: "Неясные названия", description: "Эти файлы будет сложно найти через несколько месяцев.", files: vagueNames });
  return suggestions;
}

function buildChangeSet(files, previousFiles) {
  const currentByPath = new Map(files.map((file) => [file.path, file]));
  const previousByPath = new Map(previousFiles.map((file) => [file.path, file]));
  const added = files.filter((file) => !previousByPath.has(file.path));
  const removed = previousFiles.filter((file) => !currentByPath.has(file.path));
  const modified = files.filter((file) => {
    const previous = previousByPath.get(file.path);
    return previous && (previous.size !== file.size || new Date(previous.modifiedAt).getTime() !== new Date(file.modifiedAt).getTime());
  });
  return {
    baseline: previousFiles.length === 0,
    counts: { added: added.length, modified: modified.length, removed: removed.length },
    added: added.slice(0, 100), modified: modified.slice(0, 100), removed: removed.slice(0, 100)
  };
}

function summary(files, duplicateGroups = []) {
  const byType = {};
  let totalSize = 0;
  let recent = 0;
  const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  for (const file of files) {
    totalSize += file.size;
    byType[file.type] = (byType[file.type] || 0) + 1;
    if (new Date(file.modifiedAt).getTime() >= weekAgo) recent += 1;
  }
  return {
    count: files.length,
    totalSize,
    recent,
    byType,
    duplicateCount: duplicateGroups.reduce((sum, group) => sum + group.files.length - 1, 0),
    reclaimable: duplicateGroups.reduce((sum, group) => sum + group.reclaimable, 0),
    searchableCount: files.filter((file) => file.contentSource).length,
    pdfSearchableCount: files.filter((file) => file.contentSource === "pdf").length
  };
}

function annotationSearchText(annotation) {
  return `${(annotation.tags || []).join(" ")} ${annotation.note || ""}`.trim();
}

function saveCatalog(payload) {
  const publicPayload = toPublicPayload(payload);
  const annotationRows = db.prepare("SELECT path, tags_json AS tagsJson, note FROM file_annotations").all();
  const annotationByPath = new Map(annotationRows.map((row) => [row.path, { tags: JSON.parse(row.tagsJson), note: row.note }]));
  const upsertCatalog = db.prepare(`INSERT INTO catalogs (root, scanned_at, file_count, total_size, payload) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(root) DO UPDATE SET scanned_at = excluded.scanned_at, file_count = excluded.file_count, total_size = excluded.total_size, payload = excluded.payload`);
  const insertFile = db.prepare(`INSERT INTO indexed_files
    (catalog_root, id, name, path, relative_path, folder, extension, type, size, modified_at, preview, search_text, content_source, hash)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  const insertSearch = db.prepare("INSERT INTO file_search (catalog_root, id, name, relative_path, search_text) VALUES (?, ?, ?, ?, ?)");
  db.exec("BEGIN");
  try {
    upsertCatalog.run(payload.root, payload.scannedAt, payload.summary.count, payload.summary.totalSize, JSON.stringify(publicPayload));
    db.prepare("DELETE FROM indexed_files WHERE catalog_root = ?").run(payload.root);
    db.prepare("DELETE FROM file_search WHERE catalog_root = ?").run(payload.root);
    for (const file of payload.files) {
      insertFile.run(payload.root, file.id, file.name, file.path, file.relativePath, file.folder, file.extension, file.type, file.size, file.modifiedAt, file.preview || "", file.searchText || "", file.contentSource || "", file.hash || null);
      const annotationText = annotationSearchText(annotationByPath.get(file.path) || {});
      insertSearch.run(payload.root, file.id, file.name, file.relativePath, `${file.searchText || ""} ${annotationText}`.trim());
    }
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
  publicPayload.annotations = annotationsForRoot(payload.root);
  return publicPayload;
}

function publicFile({ searchText, hash, ...file }) {
  return file;
}

function toPublicPayload(payload) {
  return {
    ...payload,
    files: payload.files.map(publicFile),
    duplicateGroups: (payload.duplicateGroups || []).map((group) => ({ ...group, files: group.files.map(publicFile) })),
    suggestions: (payload.suggestions || []).map((item) => ({ ...item, files: item.files.map(publicFile) })),
    changes: payload.changes ? {
      ...payload.changes,
      added: payload.changes.added.map(publicFile),
      modified: payload.changes.modified.map(publicFile),
      removed: payload.changes.removed.map(publicFile)
    } : null
  };
}

function sanitizeProtectedBundles(payload) {
  const unsafePaths = new Set(payload.files.filter((file) => isProtectedBundlePath(file.path)).map((file) => file.path));
  if (!unsafePaths.size) return { payload, unsafePaths };
  const files = payload.files.filter((file) => !unsafePaths.has(file.path));
  const duplicateGroups = (payload.duplicateGroups || []).map((group) => {
    const groupFiles = group.files.filter((file) => !unsafePaths.has(file.path));
    return { ...group, files: groupFiles, reclaimable: group.size * Math.max(0, groupFiles.length - 1) };
  }).filter((group) => group.files.length > 1);
  const suggestions = (payload.suggestions || []).map((item) => ({ ...item, files: item.files.filter((file) => !unsafePaths.has(file.path)) })).filter((item) => item.files.length);
  const changes = payload.changes ? {
    ...payload.changes,
    added: (payload.changes.added || []).filter((file) => !unsafePaths.has(file.path)),
    modified: (payload.changes.modified || []).filter((file) => !unsafePaths.has(file.path)),
    removed: (payload.changes.removed || []).filter((file) => !unsafePaths.has(file.path))
  } : null;
  return { payload: { ...payload, files, duplicateGroups, suggestions, changes, summary: summary(files, duplicateGroups) }, unsafePaths };
}

function annotationsForRoot(root) {
  const rows = db.prepare(`SELECT a.path, a.favorite, a.tags_json AS tagsJson, a.note, a.updated_at AS updatedAt
    FROM file_annotations a JOIN indexed_files f ON f.path = a.path WHERE f.catalog_root = ?`).all(root);
  return Object.fromEntries(rows.map((row) => [row.path, { favorite: Boolean(row.favorite), tags: JSON.parse(row.tagsJson), note: row.note, updatedAt: row.updatedAt }]));
}

function normalizeAnnotation(input) {
  const tags = [...new Set((Array.isArray(input.tags) ? input.tags : []).map((tag) => String(tag).trim()).filter(Boolean))]
    .slice(0, 10).map((tag) => tag.slice(0, 30));
  return { favorite: Boolean(input.favorite), tags, note: String(input.note || "").trim().slice(0, 1000) };
}

function loadIndexedFiles(root) {
  return db.prepare(`SELECT id, name, path, relative_path AS relativePath, folder, extension, type, size,
    modified_at AS modifiedAt, preview, search_text AS searchText, content_source AS contentSource, hash
    FROM indexed_files WHERE catalog_root = ?`).all(root);
}

function buildFtsQuery(value) {
  const tokens = String(value || "").toLocaleLowerCase("ru-RU").match(/[\p{L}\p{N}_]+/gu) || [];
  return tokens.slice(0, 12).map((token) => `"${token.replaceAll('"', '""')}"*`).join(" AND ");
}

function searchIndex(root, query, type = "", sort = "modified", limit = 500) {
  const match = buildFtsQuery(query);
  if (!match) return { files: [], total: 0 };
  const typeClause = type ? " AND f.type = ?" : "";
  const params = type ? [match, root, type] : [match, root];
  const order = sort === "name" ? "f.name COLLATE NOCASE ASC" : sort === "size" ? "f.size DESC" : "bm25(file_search), f.modified_at DESC";
  const from = `FROM indexed_files f JOIN file_search ON file_search.catalog_root = f.catalog_root AND file_search.id = f.id
    WHERE file_search MATCH ? AND f.catalog_root = ?${typeClause}`;
  const total = db.prepare(`SELECT COUNT(*) AS count ${from}`).get(...params).count;
  const rows = db.prepare(`SELECT f.id, f.name, f.path, f.relative_path AS relativePath, f.folder, f.extension, f.type,
    f.size, f.modified_at AS modifiedAt, f.preview, f.content_source AS contentSource ${from} ORDER BY ${order} LIMIT ?`).all(...params, Math.min(Math.max(Number(limit) || 500, 1), 500));
  return { files: rows, total };
}

function recentCatalogs() {
  return db.prepare("SELECT root, scanned_at AS scannedAt, file_count AS fileCount, total_size AS totalSize FROM catalogs ORDER BY scanned_at DESC LIMIT 5").all();
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer"
  });
  res.end(JSON.stringify(data));
}

function scanErrorMessage(error) {
  if (error.code === "SCAN_CANCELLED") return "Сканирование остановлено";
  if (error.code === "ENOENT") return "Папка не найдена";
  if (error.code === "EACCES" || error.code === "EPERM") return "Нет доступа к этой папке";
  return error.userMessage || "Не удалось прочитать папку";
}

async function performScan(directory, ignoredPatterns, onProgress, isCancelled) {
  const startedAt = Date.now();
  const root = expandHome(directory);
  const stat = await fs.stat(root);
  if (!stat.isDirectory()) {
    const error = new Error("NOT_DIRECTORY");
    error.userMessage = "Указанный путь не является папкой";
    throw error;
  }
  const previousFiles = loadIndexedFiles(root);
  const result = await scanDirectory(root, previousFiles, { ignoredPatterns, onProgress, isCancelled });
  onProgress?.({ files: result.files.length, directory: "Проверка дубликатов" });
  const duplicateGroups = await findDuplicates(result.files, { isCancelled });
  result.scanStats.durationMs = Date.now() - startedAt;
  const suggestions = buildSuggestions(result.files);
  const changes = buildChangeSet(result.files, previousFiles);
  const payload = { root, scannedAt: new Date().toISOString(), ignoredPatterns, ...result, duplicateGroups, suggestions, changes, summary: summary(result.files, duplicateGroups) };
  activePaths.clear();
  result.files.forEach((file) => activePaths.add(file.path));
  return saveCatalog(payload);
}

async function serveStatic(req, res) {
  const pathname = new URL(req.url, `http://${req.headers.host}`).pathname;
  const target = pathname === "/" ? "index.html" : pathname.slice(1);
  const filePath = path.resolve(PUBLIC_DIR, target);
  const relative = path.relative(PUBLIC_DIR, filePath);
  if (relative.startsWith("..") || path.isAbsolute(relative)) return sendJson(res, 403, { error: "Доступ запрещён" });

  const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml" };
  try {
    const content = await fs.readFile(filePath);
    res.writeHead(200, {
      "Content-Type": `${types[path.extname(filePath)] || "application/octet-stream"}; charset=utf-8`,
      "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer"
    });
    res.end(content);
  } catch {
    sendJson(res, 404, { error: "Не найдено" });
  }
}

const server = http.createServer(async (req, res) => {
  if (req.method === "GET" && req.url === "/api/defaults") {
    return sendJson(res, 200, {
      home: os.homedir(),
      suggestions: ["Downloads", "Desktop", "Documents"].map((name) => ({ name, path: path.join(os.homedir(), name) })),
      recent: recentCatalogs()
    });
  }

  if (req.method === "GET" && req.url.startsWith("/api/catalog?")) {
    const root = expandHome(new URL(req.url, `http://${req.headers.host}`).searchParams.get("root"));
    const row = db.prepare("SELECT payload FROM catalogs WHERE root = ?").get(root);
    if (!row) return sendJson(res, 404, { error: "Сохранённый каталог не найден" });
    const sanitized = sanitizeProtectedBundles(JSON.parse(row.payload));
    const payload = sanitized.payload;
    if (sanitized.unsafePaths.size) {
      for (const filePath of sanitized.unsafePaths) {
        const indexed = db.prepare("SELECT id FROM indexed_files WHERE catalog_root = ? AND path = ?").all(root, filePath);
        for (const file of indexed) db.prepare("DELETE FROM file_search WHERE catalog_root = ? AND id = ?").run(root, file.id);
        db.prepare("DELETE FROM indexed_files WHERE catalog_root = ? AND path = ?").run(root, filePath);
      }
      db.prepare("UPDATE catalogs SET file_count = ?, total_size = ?, payload = ? WHERE root = ?").run(payload.summary.count, payload.summary.totalSize, JSON.stringify(payload), root);
    }
    payload.annotations = annotationsForRoot(root);
    activePaths.clear();
    payload.files.forEach((file) => activePaths.add(file.path));
    return sendJson(res, 200, { ...payload, cached: true });
  }

  if (req.method === "GET" && req.url.startsWith("/api/search?")) {
    try {
      const url = new URL(req.url, `http://${req.headers.host}`);
      const root = expandHome(url.searchParams.get("root"));
      const query = url.searchParams.get("q") || "";
      const type = url.searchParams.get("type") || "";
      const sort = url.searchParams.get("sort") || "modified";
      return sendJson(res, 200, searchIndex(root, query, type, sort));
    } catch (error) {
      return sendJson(res, 400, { error: "Не удалось выполнить поиск", detail: error.message });
    }
  }

  if (req.method === "POST" && req.url === "/api/annotation") {
    let body = "";
    req.on("data", (chunk) => { body += chunk; });
    req.on("end", () => {
      try {
        const input = JSON.parse(body || "{}");
        if (!activePaths.has(input.path)) return sendJson(res, 403, { error: "Файл не входит в открытый каталог" });
        const annotation = normalizeAnnotation(input);
        const updatedAt = new Date().toISOString();
        if (!annotation.favorite && !annotation.tags.length && !annotation.note) {
          db.prepare("DELETE FROM file_annotations WHERE path = ?").run(input.path);
        } else {
          db.prepare(`INSERT INTO file_annotations (path, favorite, tags_json, note, updated_at) VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(path) DO UPDATE SET favorite = excluded.favorite, tags_json = excluded.tags_json, note = excluded.note, updated_at = excluded.updated_at`)
            .run(input.path, annotation.favorite ? 1 : 0, JSON.stringify(annotation.tags), annotation.note, updatedAt);
        }
        const indexedRows = db.prepare(`SELECT catalog_root AS catalogRoot, id, name, relative_path AS relativePath, search_text AS searchText
          FROM indexed_files WHERE path = ?`).all(input.path);
        const replaceSearch = db.prepare("INSERT INTO file_search (catalog_root, id, name, relative_path, search_text) VALUES (?, ?, ?, ?, ?)");
        for (const file of indexedRows) {
          db.prepare("DELETE FROM file_search WHERE catalog_root = ? AND id = ?").run(file.catalogRoot, file.id);
          replaceSearch.run(file.catalogRoot, file.id, file.name, file.relativePath, `${file.searchText} ${annotationSearchText(annotation)}`.trim());
        }
        sendJson(res, 200, { ...annotation, updatedAt });
      } catch (error) {
        sendJson(res, 400, { error: "Не удалось сохранить пометки", detail: error.message });
      }
    });
    return;
  }

  if (req.method === "POST" && req.url === "/api/trash") {
    let body = "";
    req.on("data", (chunk) => { body += chunk; });
    req.on("end", async () => {
      try {
        if (!trashItemHandler) return sendJson(res, 501, { error: "Перемещение в корзину доступно в приложении Shelf" });
        const input = JSON.parse(body || "{}");
        const paths = [...new Set(Array.isArray(input.paths) ? input.paths : [])];
        if (!paths.length || paths.length > 100) return sendJson(res, 400, { error: "Выберите от 1 до 100 файлов" });
        if (paths.some((filePath) => typeof filePath !== "string" || !activePaths.has(filePath) || isProtectedBundlePath(filePath))) {
          return sendJson(res, 403, { error: "Один из файлов не входит в открытый каталог" });
        }
        const trashed = [];
        const failed = [];
        for (const filePath of paths) {
          try {
            await fs.access(filePath);
            await trashItemHandler(filePath);
            activePaths.delete(filePath);
            trashed.push(filePath);
          } catch (error) {
            failed.push({ path: filePath, error: error.code || error.message });
          }
        }
        if (!trashed.length) return sendJson(res, 409, { error: "Не удалось переместить выбранные файлы в корзину", failed });
        const removeIndexed = db.prepare("DELETE FROM indexed_files WHERE path = ?");
        const removeAnnotations = db.prepare("DELETE FROM file_annotations WHERE path = ?");
        for (const filePath of trashed) {
          const rows = db.prepare("SELECT catalog_root AS root, id FROM indexed_files WHERE path = ?").all(filePath);
          for (const row of rows) db.prepare("DELETE FROM file_search WHERE catalog_root = ? AND id = ?").run(row.root, row.id);
          removeIndexed.run(filePath);
          removeAnnotations.run(filePath);
        }
        sendJson(res, failed.length ? 207 : 200, { trashed, failed });
      } catch (error) {
        sendJson(res, 400, { error: "Не удалось обработать очистку", detail: error.message });
      }
    });
    return;
  }

  if (req.method === "POST" && req.url === "/api/scan") {
    let body = "";
    req.on("data", (chunk) => { body += chunk; });
    req.on("end", async () => {
      try {
        const { directory, ignoredPatterns = [] } = JSON.parse(body || "{}");
        sendJson(res, 200, await performScan(directory, ignoredPatterns));
      } catch (error) {
        sendJson(res, 400, { error: scanErrorMessage(error), detail: error.code || error.message });
      }
    });
    return;
  }

  if (req.method === "POST" && req.url === "/api/scan-start") {
    let body = "";
    req.on("data", (chunk) => { body += chunk; });
    req.on("end", () => {
      try {
        const { directory, ignoredPatterns = [] } = JSON.parse(body || "{}");
        const id = randomUUID();
        const job = { id, status: "running", progress: { files: 0, directory: "Подготовка" }, createdAt: Date.now() };
        scanJobs.set(id, job);
        sendJson(res, 202, { id });
        performScan(directory, ignoredPatterns, (progress) => { job.progress = progress; }, () => job.cancelled)
          .then((result) => { job.status = "complete"; job.result = result; })
          .catch((error) => { job.status = "error"; job.error = scanErrorMessage(error); job.detail = error.code || error.message; });
      } catch (error) {
        sendJson(res, 400, { error: "Некорректные параметры сканирования", detail: error.message });
      }
    });
    return;
  }

  if (req.method === "GET" && req.url.startsWith("/api/scan-status?")) {
    const id = new URL(req.url, `http://${req.headers.host}`).searchParams.get("id");
    const job = scanJobs.get(id);
    if (!job) return sendJson(res, 404, { error: "Сканирование не найдено" });
    sendJson(res, 200, job);
    if (job.status !== "running") setTimeout(() => scanJobs.delete(id), 60_000);
    return;
  }

  if (req.method === "POST" && req.url === "/api/scan-cancel") {
    let body = "";
    req.on("data", (chunk) => { body += chunk; });
    req.on("end", () => {
      try {
        const { id } = JSON.parse(body || "{}");
        const job = scanJobs.get(id);
        if (!job) return sendJson(res, 404, { error: "Сканирование не найдено" });
        job.cancelled = true;
        sendJson(res, 200, { ok: true });
      } catch {
        sendJson(res, 400, { error: "Не удалось остановить сканирование" });
      }
    });
    return;
  }

  if (req.method === "POST" && req.url === "/api/reveal") {
    let body = "";
    req.on("data", (chunk) => { body += chunk; });
    req.on("end", async () => {
      try {
        const filePath = JSON.parse(body || "{}").path;
        if (!activePaths.has(filePath)) return sendJson(res, 403, { error: "Файл не входит в открытый каталог" });
        await fs.access(filePath);
        const command = process.platform === "darwin" ? ["open", ["-R", filePath]] : process.platform === "win32" ? ["explorer.exe", [`/select,${filePath}`]] : ["xdg-open", [path.dirname(filePath)]];
        execFile(command[0], command[1], (error) => {
          if (error) return sendJson(res, 500, { error: "Не удалось открыть файловый менеджер" });
          sendJson(res, 200, { ok: true });
        });
      } catch {
        sendJson(res, 400, { error: "Файл больше недоступен" });
      }
    });
    return;
  }

  if (req.method === "GET") return serveStatic(req, res);
  sendJson(res, 405, { error: "Метод не поддерживается" });
});

function startServer(port = PORT, options = {}) {
  trashItemHandler = typeof options.trashItem === "function" ? options.trashItem : null;
  return new Promise((resolve, reject) => {
    const onError = (error) => reject(error);
    server.once("error", onError);
    server.listen(port, "127.0.0.1", () => {
      server.off("error", onError);
      const address = server.address();
      resolve({ server, url: `http://127.0.0.1:${address.port}` });
    });
  });
}

if (require.main === module) {
  startServer().then(({ url }) => {
    console.log(`Shelf запущен: ${url}`);
    if (process.argv.includes("--open")) {
      const command = process.platform === "darwin" ? ["open", [url]] : process.platform === "win32" ? ["cmd", ["/c", "start", "", url]] : ["xdg-open", [url]];
      execFile(command[0], command[1], () => {});
    }
  }).catch((error) => {
    console.error(`Shelf не запущен: ${error.message}`);
    process.exitCode = 1;
  });
}

module.exports = { expandHome, fileType, matchesIgnorePattern, isProtectedBundlePath, buildFtsQuery, scanDirectory, findDuplicates, buildSuggestions, buildChangeSet, normalizeAnnotation, annotationSearchText, summary, server, startServer };

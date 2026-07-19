const state = { files: [], root: "", filtered: [], resultTotal: 0, searchRequest: 0, annotations: {}, collection: "all", folderFilter: "", compact: false, cleanupSelection: new Set(), language: localStorage.getItem("shelf.language") || "ru" };

const messages = {
  ru: {
    localOnly: "Только на этом устройстве", howItWorks: "Как это работает?", personalCatalog: "Личный файловый каталог", heroTitle: "Найдите то, что<br />когда-то сохранили.", heroText: "Shelf читает выбранную папку, собирает аккуратный каталог и помогает быстро добраться до нужного файла. Ничего не загружается в интернет.", folderToScan: "Папка для разбора", choose: "Выбрать…", scanFolder: "Разобрать папку", scanExclusions: "Исключения сканирования", doNotIndex: "Не индексировать", exclusionsHelp: "Точные имена папок и файлов или маски расширений через запятую. Скрытые элементы и node_modules исключаются всегда.", recentCatalogs: "Недавние каталоги", noAccount: "Без регистрации", noCloud: "Без облака", noChanges: "Без изменений файлов", catalog: "Каталог", refreshIndex: "Обновить индекс", anotherFolder: "Другая папка", overview: "Обзор", files: "Файлы", insights: "Разбор", fileLocations: "Где лежат файлы", bySize: "По объёму", recentChanges: "Последние изменения", sevenDays: "7 дней", allFiles: "Все файлы", recent: "Недавние", large: "Крупные", withoutText: "Без текста", favorites: "Избранное", searchPlaceholder: "Название, папка или содержимое…", newestFirst: "Сначала новые", byName: "По названию", largestFirst: "Сначала большие", denser: "Плотнее", nothingFound: "Ничего не найдено", nothingFoundHelp: "Попробуйте сократить запрос или выбрать другой тип файла.", canReclaim: "Можно освободить", downloadReport: "Скачать отчёт", sinceLastScan: "С последнего сканирования", exactDuplicates: "Точные дубликаты", largestFiles: "Самые большие файлы", topEight: "Топ-8", needsAttention: "Требуют внимания", buildingCatalog: "Собираем каталог…", largeFolderTime: "Большой папке может понадобиться немного времени", stopScan: "Остановить сканирование", howItWorksEyebrow: "Принцип работы", filesStayYours: "Ваши файлы остаются вашими.", privacyExplanation: "Shelf запускается локально и читает только ту папку, которую вы указали. Файлы перемещаются только в системную корзину и только после вашего подтверждения.", chooseFolderStep: "Вы выбираете папку.", chooseFolderStepText: "Можно указать Downloads, Documents или любой полный путь.", buildCatalogStep: "Shelf строит каталог.", buildCatalogStepText: "Сохраняются названия, размеры, даты и короткие превью текстовых файлов.", findFileStep: "Вы находите нужное.", findFileStepText: "Поиск работает по названию, пути и доступному текстовому содержимому.", addFavorite: "Добавить в избранное", tags: "Теги", tagsPlaceholder: "работа, чеки, проект", note: "Заметка", notePlaceholder: "Почему этот файл важен или что с ним сделать", saveNotes: "Сохранить пометки", copyPath: "Скопировать путь", revealFile: "Показать в Finder", allTypes: "Все типы", rootFolder: "Корень каталога"
  },
  en: {
    localOnly: "On this device only", howItWorks: "How does it work?", personalCatalog: "Personal file catalog", heroTitle: "Find what you<br />saved long ago.", heroText: "Shelf reads a folder you choose, builds a tidy catalog, and helps you get back to any file. Nothing is uploaded to the internet.", folderToScan: "Folder to catalog", choose: "Choose…", scanFolder: "Catalog folder", scanExclusions: "Scan exclusions", doNotIndex: "Do not index", exclusionsHelp: "Comma-separated exact folder or file names and extension patterns. Hidden items and node_modules are always excluded.", recentCatalogs: "Recent catalogs", noAccount: "No account", noCloud: "No cloud", noChanges: "No file changes", catalog: "Catalog", refreshIndex: "Refresh index", anotherFolder: "Another folder", overview: "Overview", files: "Files", insights: "Insights", fileLocations: "Where files live", bySize: "By size", recentChanges: "Recent changes", sevenDays: "7 days", allFiles: "All files", recent: "Recent", large: "Large", withoutText: "No text", favorites: "Favorites", searchPlaceholder: "Name, folder, or contents…", newestFirst: "Newest first", byName: "By name", largestFirst: "Largest first", denser: "Compact", nothingFound: "Nothing found", nothingFoundHelp: "Try a shorter query or select another file type.", canReclaim: "Reclaimable", downloadReport: "Download report", sinceLastScan: "Since the last scan", exactDuplicates: "Exact duplicates", largestFiles: "Largest files", topEight: "Top 8", needsAttention: "Needs attention", buildingCatalog: "Building catalog…", largeFolderTime: "A large folder may take a little while", stopScan: "Stop scanning", howItWorksEyebrow: "How it works", filesStayYours: "Your files stay yours.", privacyExplanation: "Shelf runs locally and reads only the folder you choose. Files move only to the system Trash and only after your confirmation.", chooseFolderStep: "Choose a folder.", chooseFolderStepText: "Use Downloads, Documents, or any full path.", buildCatalogStep: "Shelf builds a catalog.", buildCatalogStepText: "It records names, sizes, dates, and short previews of text files.", findFileStep: "Find what you need.", findFileStepText: "Search works across names, paths, and available text content.", addFavorite: "Add to favorites", tags: "Tags", tagsPlaceholder: "work, receipts, project", note: "Note", notePlaceholder: "Why this file matters or what to do with it", saveNotes: "Save notes", copyPath: "Copy path", revealFile: "Show in file manager", allTypes: "All types", rootFolder: "Catalog root"
  }
};

const cleanupMessages = {
  ru: { insights: "Очистка", selectDuplicateCopies: "Выбрать лишние копии", trashOnly: "Только в системную корзину", trashOnlyText: "Shelf ничего не стирает навсегда. Перед очисткой вы увидите точный список и общий объём.", moveToTrash: "В корзину", selectedForCleanup: "Выбрано для очистки", spaceToReclaim: "Освободится", clearSelection: "Снять выбор", reviewAndTrash: "Проверить и убрать", cleanupManifest: "Лист очистки", readyForTrash: "Готово к перемещению.", trashAssurance: "Файлы попадут в системную корзину — их можно восстановить средствами macOS или Windows.", cancel: "Отмена", confirmTrash: "Переместить в корзину", keepFile: "Оставить", selectCopy: "Выбрать копию", selectedCopy: "Выбрано", cleanupUnavailable: "Очистка доступна в приложении Shelf", trashSuccess: "Файлы перемещены в корзину", movingToTrash: "Перемещаем в корзину…" },
  en: { insights: "Cleanup", selectDuplicateCopies: "Select extra copies", trashOnly: "System Trash only", trashOnlyText: "Shelf never erases files permanently. You will review the exact list and total size before cleanup.", moveToTrash: "Move to Trash", selectedForCleanup: "Selected for cleanup", spaceToReclaim: "Space reclaimed", clearSelection: "Clear selection", reviewAndTrash: "Review and remove", cleanupManifest: "Cleanup manifest", readyForTrash: "Ready to move.", trashAssurance: "Files go to the system Trash and can be restored using macOS or Windows.", cancel: "Cancel", confirmTrash: "Move to Trash", keepFile: "Keep", selectCopy: "Select copy", selectedCopy: "Selected", cleanupUnavailable: "Cleanup is available in the Shelf desktop app", trashSuccess: "Files moved to Trash", movingToTrash: "Moving files to Trash…" }
};
const typeNames = { "Без расширения": "No extension", "Документ": "Document", "Текст": "Text", "Таблица": "Spreadsheet", "Изображение": "Image", "Аудио": "Audio", "Видео": "Video", "Архив": "Archive", "Установщик": "Installer", "Код": "Code" };
const t = (key) => cleanupMessages[state.language]?.[key] || messages[state.language][key] || messages.ru[key] || key;
const locale = () => state.language === "en" ? "en-US" : "ru-RU";
const displayType = (type) => state.language === "en" ? (typeNames[type] || type) : type;
const countLabel = (count, singular, pluralForm) => state.language === "en" ? `${count} ${count === 1 ? singular : pluralForm}` : `${count} ${plural(count, singular)}`;

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const elements = {
  intro: $("#intro"), workspace: $("#workspace"), form: $("#scanForm"), directory: $("#directory"),
  suggestions: $("#suggestions"), loading: $("#loading"), toast: $("#toast"), folderTitle: $("#folderTitle"),
  folderPath: $("#folderPath"), stats: $("#stats"), search: $("#search"), typeFilter: $("#typeFilter"),
  sortOrder: $("#sortOrder"), resultCount: $("#resultCount"), scanNote: $("#scanNote"), fileList: $("#fileList"),
  emptyState: $("#emptyState"), helpDialog: $("#helpDialog"), recentCatalogs: $("#recentCatalogs"), recentList: $("#recentList"), cleanupTray: $("#cleanupTray"), trashDialog: $("#trashDialog"),
  overviewView: $("#overviewView"), filesView: $("#filesView"), insightsView: $("#insightsView"), fileDialog: $("#fileDialog")
};

const escapeHtml = (value = "") => value.replace(/[&<>'"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" })[char]);

function applyStaticTranslations() {
  document.documentElement.lang = state.language;
  document.title = state.language === "en" ? "Shelf — local file archive" : "Shelf — локальный архив";
  document.querySelector('meta[name="description"]').content = state.language === "en" ? "Shelf — a private local catalog and search for your files" : "Shelf — локальный каталог и поиск по вашим файлам";
  $$('[data-i18n]').forEach((element) => { element.textContent = t(element.dataset.i18n); });
  $$('[data-i18n-html]').forEach((element) => { element.innerHTML = t(element.dataset.i18nHtml); });
  $$('[data-i18n-placeholder]').forEach((element) => { element.placeholder = t(element.dataset.i18nPlaceholder); });
  $$(".language-switch button").forEach((button) => {
    const active = button.dataset.language === state.language;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  });
}

function setLanguage(language) {
  if (!messages[language]) return;
  const activeView = $(".view-switch button.active")?.dataset.view || "overview";
  state.language = language;
  localStorage.setItem("shelf.language", language);
  applyStaticTranslations();
  if (state.scanMeta) {
    renderWorkspace(state.scanMeta);
    selectView(activeView);
  }
  loadDefaults().catch(() => showToast(state.language === "en" ? "Could not load quick folders" : "Не удалось загрузить быстрые папки"));
}

async function chooseNativeDirectory() {
  if (!window.shelfDesktop) return;
  const directory = await window.shelfDesktop.selectDirectory();
  if (!directory) return;
  elements.directory.value = directory;
  scan(directory);
}

if (window.shelfDesktop) {
  document.body.classList.add("desktop-app", `platform-${window.shelfDesktop.platform}`);
  $("#browseDirectory").hidden = false;
  $("#browseDirectory").addEventListener("click", chooseNativeDirectory);
  window.shelfDesktop.onChooseDirectory(chooseNativeDirectory);
}

function formatBytes(bytes) {
  if (!bytes) return state.language === "en" ? "0 B" : "0 Б";
  const units = state.language === "en" ? ["B", "KB", "MB", "GB", "TB"] : ["Б", "КБ", "МБ", "ГБ", "ТБ"];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${new Intl.NumberFormat(locale(), { maximumFractionDigits: index ? 1 : 0 }).format(bytes / 1024 ** index)} ${units[index]}`;
}

function formatDate(value) {
  const date = new Date(value);
  const now = new Date();
  if (date.toDateString() === now.toDateString()) return `${state.language === "en" ? "Today" : "Сегодня"}, ${date.toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" })}`;
  return date.toLocaleDateString(locale(), { day: "2-digit", month: "short", year: date.getFullYear() === now.getFullYear() ? undefined : "numeric" });
}

function showToast(message) {
  elements.toast.textContent = message;
  elements.toast.classList.add("visible");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => elements.toast.classList.remove("visible"), 3000);
}

async function loadDefaults() {
  const data = await fetch("/api/defaults").then((response) => response.json());
  elements.directory.placeholder = data.suggestions[0]?.path || "~/Downloads";
  elements.suggestions.innerHTML = data.suggestions.map((item) => `<button type="button" data-path="${escapeHtml(item.path)}">${escapeHtml(item.name)}</button>`).join("");
  if (data.recent?.length) {
    elements.recentCatalogs.hidden = false;
    elements.recentList.innerHTML = data.recent.map((item) => `<button class="recent-item" type="button" data-root="${escapeHtml(item.root)}"><b>${escapeHtml(item.root)}</b><span>${formatBytes(item.totalSize)}</span><span>${formatDate(item.scannedAt)}</span></button>`).join("");
  }
  $("#ignoredPatterns").value = localStorage.getItem("shelf.ignoredPatterns") || "";
  state.compact = localStorage.getItem("shelf.compact") === "true";
  $("#viewDensity").setAttribute("aria-pressed", String(state.compact));
  elements.fileList.classList.toggle("compact", state.compact);
}

async function scan(directory) {
  elements.loading.hidden = false;
  $("#loadingTitle").textContent = t("buildingCatalog");
  $("#loadingDetail").textContent = state.language === "en" ? "Preparing" : "Подготовка";
  try {
    const ignoredPatterns = $("#ignoredPatterns").value.split(",").map((item) => item.trim()).filter(Boolean);
    localStorage.setItem("shelf.ignoredPatterns", $("#ignoredPatterns").value);
    const startResponse = await fetch("/api/scan-start", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ directory, ignoredPatterns }) });
    const startData = await startResponse.json();
    if (!startResponse.ok) throw new Error(startData.error);
    state.activeScanId = startData.id;
    let data;
    while (!data) {
      await new Promise((resolve) => setTimeout(resolve, 300));
      const statusResponse = await fetch(`/api/scan-status?id=${encodeURIComponent(startData.id)}`);
      const status = await statusResponse.json();
      if (!statusResponse.ok) throw new Error(status.error);
      if (status.status === "error") throw new Error(status.error);
      if (status.status === "complete") data = status.result;
      else {
        $("#loadingTitle").textContent = state.language === "en" ? countLabel(status.progress.files, "file", "files") : countLabel(status.progress.files, ["файл", "файла", "файлов"]);
        $("#loadingDetail").textContent = status.progress.directory || (state.language === "en" ? "Reading folder" : "Читаем папку");
      }
    }
    state.files = data.files;
    state.root = data.root;
    state.scanMeta = data;
    state.annotations = data.annotations || {};
    renderWorkspace(data);
  } catch (error) {
    showToast(error.message || (state.language === "en" ? "Could not read this folder" : "Не удалось прочитать папку"));
  } finally {
    state.activeScanId = null;
    elements.loading.hidden = true;
  }
}

async function loadCatalog(root) {
  elements.loading.hidden = false;
  try {
    const response = await fetch(`/api/catalog?root=${encodeURIComponent(root)}`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error);
    state.files = data.files;
    state.root = data.root;
    state.scanMeta = data;
    state.annotations = data.annotations || {};
    renderWorkspace(data);
  } catch (error) {
    showToast(error.message || (state.language === "en" ? "Could not open this catalog" : "Не удалось открыть каталог"));
  } finally {
    elements.loading.hidden = true;
  }
}

function renderWorkspace(data) {
  state.cleanupSelection = new Set([...state.cleanupSelection].filter((id) => data.files.some((file) => file.id === id)));
  state.collection = "all";
  state.folderFilter = "";
  elements.search.value = "";
  elements.typeFilter.value = "";
  document.querySelectorAll("#smartCollections button").forEach((button) => button.classList.toggle("active", button.dataset.collection === "all"));
  const folderName = data.root.split("/").filter(Boolean).at(-1) || data.root;
  elements.folderTitle.textContent = folderName;
  elements.folderPath.textContent = data.root;
  elements.stats.innerHTML = [
    [new Intl.NumberFormat(locale()).format(data.summary.count), state.language === "en" ? "files in catalog" : "файлов в каталоге"],
    [formatBytes(data.summary.totalSize), state.language === "en" ? "total size" : "общий объём"],
    [new Intl.NumberFormat(locale()).format(data.summary.recent), state.language === "en" ? "changed in 7 days" : "изменено за 7 дней"],
    [formatBytes(data.summary.reclaimable), state.language === "en" ? "reclaimable" : "можно освободить"]
  ].map(([value, label]) => `<div class="stat"><b>${value}</b><span>${label}</span></div>`).join("");

  const types = Object.entries(data.summary.byType).sort((a, b) => b[1] - a[1]);
  elements.typeFilter.innerHTML = `<option value="">${t("allTypes")}</option>${types.map(([type, count]) => `<option value="${escapeHtml(type)}">${escapeHtml(displayType(type))} · ${count}</option>`).join("")}`;
  const indexDetails = `${data.summary.searchableCount || 0} ${state.language === "en" ? "with text" : "с текстом"}${data.summary.pdfSearchableCount ? ` · PDF: ${data.summary.pdfSearchableCount}` : ""}`;
  const durationMs = data.scanStats?.durationMs;
  const durationValue = durationMs ? (durationMs < 100 ? (state.language === "en" ? "<0.1" : "<0,1") : (durationMs / 1000).toLocaleString(locale(), { maximumFractionDigits: 1 })) : "";
  const duration = durationValue ? (state.language === "en" ? ` in ${durationValue}s` : ` за ${durationValue} с`) : "";
  const scanDetails = data.scanStats?.reused ? `${state.language === "en" ? "Reused" : "Переиспользовано"}: ${data.scanStats.reused}${duration}` : data.cached ? (state.language === "en" ? "Saved snapshot" : "Сохранённый снимок") : `${state.language === "en" ? "Catalog built" : "Каталог собран"}${duration}`;
  const ignoredDetails = data.scanStats?.ignored ? ` · ${state.language === "en" ? "excluded" : "исключено"}: ${data.scanStats.ignored}` : "";
  elements.scanNote.textContent = data.limited ? (state.language === "en" ? "Showing the first 10,000 files" : "Показаны первые 10 000 файлов") : data.skipped.length ? `${state.language === "en" ? "Skipped" : "Пропущено"}: ${data.skipped.length} · ${indexDetails}` : `${scanDetails}${ignoredDetails} · ${indexDetails}`;
  renderOverview(data);
  renderCollectionCounts(data.files);
  renderInsights(data);
  updateCleanupTray();
  elements.intro.hidden = true;
  elements.workspace.hidden = false;
  selectView("overview");
  applyFilters();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function renderOverview(data) {
  const byType = new Map();
  for (const file of data.files) {
    const current = byType.get(file.type) || { type: file.type, size: 0, count: 0 };
    current.size += file.size;
    current.count += 1;
    byType.set(file.type, current);
  }
  const types = [...byType.values()].sort((a, b) => b.size - a.size).slice(0, 8);
  const maxSize = types[0]?.size || 1;
  $("#archiveShelf").innerHTML = types.map((item) => `
    <button class="shelf-spine" type="button" data-type="${escapeHtml(item.type)}">
      <b>${escapeHtml(displayType(item.type))}</b>
      <small><span>${state.language === "en" ? countLabel(item.count, "file", "files") : countLabel(item.count, ["файл", "файла", "файлов"])}</span><span>${formatBytes(item.size)}</span></small>
    </button>`).join("");
  $$("#archiveShelf .shelf-spine").forEach((spine, index) => {
    spine.style.flexGrow = String(Math.max(.7, Math.sqrt(types[index].size / maxSize) * 3));
  });

  const folders = new Map();
  for (const file of data.files) {
    const top = file.folder === "." ? t("rootFolder") : file.folder.split(/[\\/]/)[0];
    const current = folders.get(top) || { name: top, size: 0, count: 0 };
    current.size += file.size;
    current.count += 1;
    folders.set(top, current);
  }
  const topFolders = [...folders.values()].sort((a, b) => b.size - a.size).slice(0, 8);
  const largestFolder = topFolders[0]?.size || 1;
  $("#folderLedger").innerHTML = topFolders.map((folder) => `
    <button class="folder-row" type="button" data-folder="${escapeHtml(folder.name)}">
      <b>${escapeHtml(folder.name)}</b>
      <span class="folder-meter"><i></i></span>
      <span>${formatBytes(folder.size)}</span>
    </button>`).join("");
  $$("#folderLedger .folder-row").forEach((row, index) => {
    row.querySelector(".folder-meter i").style.width = `${Math.max(3, topFolders[index].size / largestFolder * 100)}%`;
  });

  const recent = [...data.files].sort((a, b) => new Date(b.modifiedAt) - new Date(a.modifiedAt)).slice(0, 8);
  $("#activityList").innerHTML = recent.map((file) => `
    <button class="activity-row" type="button" data-file-id="${file.id}">
      <b>${escapeHtml(file.name)}</b><span>${formatDate(file.modifiedAt)}</span>
    </button>`).join("");
}

function renderCollectionCounts(files) {
  const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const counts = {
    all: files.length,
    recent: files.filter((file) => new Date(file.modifiedAt).getTime() >= weekAgo).length,
    large: files.filter((file) => file.size >= 50 * 1024 * 1024).length,
    unsearchable: files.filter((file) => !file.contentSource).length,
    favorites: files.filter((file) => state.annotations[file.path]?.favorite).length
  };
  $("#allCollectionCount").textContent = counts.all;
  $("#recentCollectionCount").textContent = counts.recent;
  $("#largeCollectionCount").textContent = counts.large;
  $("#unsearchableCollectionCount").textContent = counts.unsearchable;
  $("#favoriteCollectionCount").textContent = counts.favorites;
}

function matchesCollection(file) {
  if (state.folderFilter) {
    const top = file.folder === "." ? t("rootFolder") : file.folder.split(/[\\/]/)[0];
    if (top !== state.folderFilter) return false;
  }
  if (state.collection === "recent") return Date.now() - new Date(file.modifiedAt).getTime() <= 7 * 24 * 60 * 60 * 1000;
  if (state.collection === "large") return file.size >= 50 * 1024 * 1024;
  if (state.collection === "unsearchable") return !file.contentSource;
  if (state.collection === "favorites") return Boolean(state.annotations[file.path]?.favorite);
  return true;
}

function suggestionText(item) {
  if (state.language !== "en") return item;
  return {
    "old-installers": { title: "Old installers", description: "These installer files have not changed in over a month." },
    "copy-like": { title: "Possible copies", description: "Their names look like automatically created copies. Contents may differ." },
    "old-large": { title: "Old large files", description: "Large files older than six months are good candidates for a manual review." },
    "vague-names": { title: "Vague names", description: "These files may be difficult to find a few months from now." }
  }[item.id] || item;
}

function isProtectedCleanupFile(file) {
  return /\.(app|framework|bundle|plugin|appex)(?:[\\/]|$)/i.test(file.path);
}

function renderInsights(data) {
  const groups = (data.duplicateGroups || []).map((group) => ({ ...group, files: group.files.filter((file) => !isProtectedCleanupFile(file)) })).filter((group) => group.files.length > 1).map((group) => ({ ...group, reclaimable: group.size * (group.files.length - 1) }));
  const suggestions = data.suggestions || [];
  const safeReclaimable = groups.reduce((sum, group) => sum + group.reclaimable, 0);
  const safeDuplicateCount = groups.reduce((sum, group) => sum + group.files.length - 1, 0);
  const issueCount = safeDuplicateCount + suggestions.reduce((sum, item) => sum + item.files.length, 0);
  $("#insightBadge").textContent = issueCount || "";
  $("#reclaimableSize").textContent = formatBytes(safeReclaimable);
  $("#reclaimableText").textContent = groups.length ? (state.language === "en" ? `Found ${countLabel(safeDuplicateCount, "extra copy", "extra copies")}. Shelf never deletes anything automatically.` : `Найдено ${safeDuplicateCount} ${plural(safeDuplicateCount, ["лишняя копия", "лишние копии", "лишних копий"])}. Shelf ничего не удаляет автоматически.`) : (state.language === "en" ? "No safe exact duplicates found — app bundles are protected." : "Безопасных точных дубликатов не найдено — пакеты приложений защищены.");
  $("#duplicateSummary").textContent = groups.length ? (state.language === "en" ? countLabel(groups.length, "group", "groups") : `${groups.length} ${plural(groups.length, ["группа", "группы", "групп"])}`) : (state.language === "en" ? "Clean" : "Чисто");
  $("#duplicateList").innerHTML = groups.length ? groups.map((group) => `<div class="duplicate-group"><div class="duplicate-group-head"><b>${state.language === "en" ? countLabel(group.files.length, "identical file", "identical files") : `${group.files.length} одинаковых файла`}</b><b>−${formatBytes(group.reclaimable)}</b></div>${group.files.map((file, index) => index === 0
    ? `<div class="duplicate-file keeper"><span class="duplicate-status">${t("keepFile")}</span><span>${escapeHtml(file.relativePath)}</span><b>${formatBytes(file.size)}</b></div>`
    : `<button class="duplicate-file cleanup-candidate${state.cleanupSelection.has(file.id) ? " selected" : ""}" type="button" data-cleanup-id="${file.id}" aria-pressed="${state.cleanupSelection.has(file.id)}"><span class="duplicate-status">${state.cleanupSelection.has(file.id) ? t("selectedCopy") : t("selectCopy")}</span><span>${escapeHtml(file.relativePath)}</span><b>${formatBytes(file.size)}</b></button>`).join("")}</div>`).join("") : `<p class="clean-state">${state.language === "en" ? "Shelf compared same-size files by content and found no exact copies." : "Shelf сравнил файлы одинакового размера по содержимому и не нашёл точных копий."}</p>`;
  const largest = [...data.files].sort((a, b) => b.size - a.size).slice(0, 8);
  $("#largeFileList").innerHTML = largest.map((file) => `<button class="large-file" type="button" data-file-id="${file.id}"><b>${escapeHtml(file.name)}</b><span>${formatBytes(file.size)}</span></button>`).join("");
  $("#attentionSummary").textContent = suggestions.length ? (state.language === "en" ? countLabel(suggestions.length, "category", "categories") : `${suggestions.length} ${plural(suggestions.length, ["категория", "категории", "категорий"])}`) : (state.language === "en" ? "All clear" : "Всё спокойно");
  $("#attentionList").innerHTML = suggestions.length ? suggestions.map((item) => `<article class="attention-card"><div class="attention-card-head"><h4>${escapeHtml(suggestionText(item).title)}</h4><strong>${item.files.length}</strong></div><p>${escapeHtml(suggestionText(item).description)}</p><div class="attention-files">${item.files.slice(0, 4).map((file) => `<span>${escapeHtml(file.relativePath)}</span>`).join("")}${item.files.length > 4 ? `<span>${state.language === "en" ? `and ${item.files.length - 4} more` : `и ещё ${item.files.length - 4}`}…</span>` : ""}</div></article>`).join("") : `<p class="clean-state">${state.language === "en" ? "Shelf found no obvious candidates for a manual review." : "Shelf не нашёл очевидных кандидатов для ручной проверки."}</p>`;
  renderChanges(data.changes);
}

function renderChanges(changes) {
  if (!changes || changes.baseline) {
    $("#changeStatus").textContent = state.language === "en" ? "Baseline created" : "Создана базовая версия";
    $("#changeCounts").innerHTML = `<div class="change-count"><b>—</b><span>${state.language === "en" ? "Compare on the next scan" : "Сравним при следующем скане"}</span></div>`;
    $("#changeList").innerHTML = "";
    return;
  }
  const total = changes.counts.added + changes.counts.modified + changes.counts.removed;
  $("#changeStatus").textContent = total ? (state.language === "en" ? countLabel(total, "change", "changes") : `${total} ${plural(total, ["изменение", "изменения", "изменений"])}`) : (state.language === "en" ? "No changes" : "Без изменений");
  $("#changeCounts").innerHTML = (state.language === "en" ? [[changes.counts.added, "added"], [changes.counts.modified, "modified"], [changes.counts.removed, "removed"]] : [[changes.counts.added, "добавлено"], [changes.counts.modified, "изменено"], [changes.counts.removed, "исчезло"]]).map(([count, label]) => `<div class="change-count"><b>${count}</b><span>${label}</span></div>`).join("");
  const chips = [
    ...changes.added.slice(0, 4).map((file) => [file.relativePath, "added", "+"]),
    ...changes.modified.slice(0, 4).map((file) => [file.relativePath, "", "±"]),
    ...changes.removed.slice(0, 4).map((file) => [file.relativePath, "removed", "−"])
  ];
  $("#changeList").innerHTML = chips.map(([name, kind, sign]) => `<span class="change-chip ${kind}">${sign} ${escapeHtml(name)}</span>`).join("");
}

function selectedCleanupFiles() {
  return state.files.filter((file) => state.cleanupSelection.has(file.id) && !isProtectedCleanupFile(file));
}

function updateCleanupTray() {
  const files = selectedCleanupFiles();
  elements.cleanupTray.hidden = files.length === 0;
  $("#cleanupCount").textContent = new Intl.NumberFormat(locale()).format(files.length);
  $("#cleanupSize").textContent = formatBytes(files.reduce((sum, file) => sum + file.size, 0));
  $$("[data-cleanup-id]").forEach((button) => {
    const selected = state.cleanupSelection.has(button.dataset.cleanupId);
    button.classList.toggle("selected", selected);
    button.setAttribute("aria-pressed", String(selected));
    const status = button.querySelector(".duplicate-status");
    if (status) status.textContent = selected ? t("selectedCopy") : t("selectCopy");
  });
}

function toggleCleanupFile(fileId) {
  if (!window.shelfDesktop?.canTrash) return showToast(t("cleanupUnavailable"));
  if (state.cleanupSelection.has(fileId)) state.cleanupSelection.delete(fileId);
  else if (state.cleanupSelection.size < 100) state.cleanupSelection.add(fileId);
  updateCleanupTray();
}

function openTrashDialog(fileIds = null) {
  if (!window.shelfDesktop?.canTrash) return showToast(t("cleanupUnavailable"));
  if (fileIds) state.cleanupSelection = new Set(fileIds);
  const files = selectedCleanupFiles();
  if (!files.length) return;
  const totalSize = files.reduce((sum, file) => sum + file.size, 0);
  $("#trashDialogSize").textContent = formatBytes(totalSize);
  $("#trashDialogCount").textContent = state.language === "en" ? countLabel(files.length, "file", "files") : `${files.length} ${plural(files.length, ["файл", "файла", "файлов"])}`;
  $("#trashFileList").innerHTML = files.map((file) => `<div><span>${escapeHtml(file.name)}</span><small>${escapeHtml(file.folder)} · ${formatBytes(file.size)}</small></div>`).join("");
  updateCleanupTray();
  elements.trashDialog.showModal();
}

async function confirmTrash() {
  const files = selectedCleanupFiles();
  if (!files.length) return elements.trashDialog.close();
  const button = $("#confirmTrash");
  button.disabled = true;
  button.querySelector("i").textContent = t("movingToTrash");
  try {
    const response = await fetch("/api/trash", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ paths: files.map((file) => file.path) }) });
    const data = await response.json();
    if (!response.ok && response.status !== 207) throw new Error(data.error);
    elements.trashDialog.close();
    if (elements.fileDialog.open) elements.fileDialog.close();
    state.cleanupSelection.clear();
    updateCleanupTray();
    showToast(data.failed?.length ? `${data.trashed.length}/${files.length} · ${t("trashSuccess")}` : t("trashSuccess"));
    await scan(state.root);
  } catch (error) {
    showToast(error.message || (state.language === "en" ? "Could not move files to Trash" : "Не удалось переместить файлы в корзину"));
  } finally {
    button.disabled = false;
    button.querySelector("i").textContent = t("confirmTrash");
  }
}

async function applyFilters() {
  const query = elements.search.value.trim().toLocaleLowerCase("ru-RU");
  const type = elements.typeFilter.value;
  const sort = elements.sortOrder.value;
  const requestId = ++state.searchRequest;
  if (query) {
    try {
      const params = new URLSearchParams({ root: state.root, q: query, type, sort });
      const response = await fetch(`/api/search?${params}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      if (requestId !== state.searchRequest) return;
      state.filtered = data.files.filter(matchesCollection);
      state.resultTotal = state.collection === "all" && !state.folderFilter ? data.total : state.filtered.length;
    } catch (error) {
      if (requestId !== state.searchRequest) return;
      showToast(error.message || (state.language === "en" ? "Search is temporarily unavailable" : "Поиск временно недоступен"));
      state.filtered = [];
      state.resultTotal = 0;
    }
  } else {
    state.filtered = state.files.filter((file) => (!type || file.type === type) && matchesCollection(file));
    state.filtered.sort((a, b) => {
      if (sort === "name") return a.name.localeCompare(b.name, state.language === "en" ? "en" : "ru");
      if (sort === "size") return b.size - a.size;
      return new Date(b.modifiedAt) - new Date(a.modifiedAt);
    });
    state.resultTotal = state.filtered.length;
  }
  renderFiles();
}

function renderFiles() {
  const files = state.filtered.slice(0, 500);
  const resultTotal = state.resultTotal;
  elements.resultCount.textContent = state.language === "en" ? `${new Intl.NumberFormat(locale()).format(resultTotal)} ${resultTotal === 1 ? "file" : "files"}` : `${new Intl.NumberFormat(locale()).format(resultTotal)} ${plural(resultTotal, ["файл", "файла", "файлов"])}`;
  elements.emptyState.hidden = resultTotal !== 0;
  elements.fileList.hidden = resultTotal === 0;
  elements.fileList.innerHTML = files.map((file) => `
    <button class="file-row" type="button" data-file-id="${file.id}" title="${escapeHtml(file.path)}">
      <div class="file-icon">${escapeHtml((file.extension || "—").slice(0, 4).toUpperCase())}</div>
      <div class="file-main">
        <div class="file-name">${escapeHtml(file.name)}${state.annotations[file.path]?.favorite ? `<span class="favorite-mark" title="${state.language === "en" ? "Favorite" : "В избранном"}">★</span>` : ""}</div>
        <div class="file-preview">${state.annotations[file.path]?.tags?.length ? `<span class="inline-tags">${escapeHtml(state.annotations[file.path].tags.map((tag) => `#${tag}`).join(" "))}</span>` : ""}${escapeHtml(file.preview || displayType(file.type))}</div>
      </div>
      <div class="file-folder">${escapeHtml(file.folder)}</div>
      <div class="file-size">${formatBytes(file.size)}</div>
      <div class="file-date">${formatDate(file.modifiedAt)}</div>
    </button>`).join("");
  if (resultTotal > 500) elements.scanNote.textContent = state.language === "en" ? `Showing the first 500 of ${resultTotal}` : `Показаны первые 500 из ${resultTotal}`;
}

function openFileDialog(fileId) {
  const file = state.files.find((item) => item.id === fileId);
  if (!file) return;
  state.selectedFile = file;
  $("#fileDialogType").textContent = displayType(file.type);
  $("#fileDialogName").textContent = file.name;
  $("#fileDialogPath").textContent = file.path;
  $("#fileDialogMeta").innerHTML = `<div><dt>${state.language === "en" ? "Size" : "Размер"}</dt><dd>${formatBytes(file.size)}</dd></div><div><dt>${state.language === "en" ? "Modified" : "Изменён"}</dt><dd>${formatDate(file.modifiedAt)}</dd></div><div><dt>${state.language === "en" ? "Folder" : "Папка"}</dt><dd>${escapeHtml(file.folder)}</dd></div>`;
  $("#fileDialogPreview").textContent = file.preview || (state.language === "en" ? "A text preview is not available for this file type yet." : "Для этого типа файла текстовое превью пока недоступно.");
  const annotation = state.annotations[file.path] || { favorite: false, tags: [], note: "" };
  $("#fileFavorite").checked = annotation.favorite;
  $("#fileTags").value = annotation.tags.join(", ");
  $("#fileNote").value = annotation.note;
  $("#trashFile").hidden = !window.shelfDesktop?.canTrash || isProtectedCleanupFile(file);
  elements.fileDialog.showModal();
}

function exportReport() {
  const data = state.scanMeta;
  if (!data) return;
  const cleanFile = ({ searchText, hash, ...file }) => file;
  const report = {
    generatedAt: new Date().toISOString(),
    root: data.root,
    summary: data.summary,
    duplicates: (data.duplicateGroups || []).map((group) => ({ hash: group.hash, size: group.size, reclaimable: group.reclaimable, files: group.files.map(cleanFile) })),
    suggestions: (data.suggestions || []).map((item) => ({ ...item, files: item.files.map(cleanFile) })),
    changes: data.changes,
    annotations: state.annotations,
    largestFiles: [...data.files].sort((a, b) => b.size - a.size).slice(0, 25).map(cleanFile)
  };
  const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `shelf-report-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  URL.revokeObjectURL(url);
  showToast(state.language === "en" ? "Report saved" : "Отчёт сохранён");
}

function plural(number, words) {
  const mod10 = number % 10, mod100 = number % 100;
  return words[mod10 === 1 && mod100 !== 11 ? 0 : mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20) ? 1 : 2];
}

elements.form.addEventListener("submit", (event) => {
  event.preventDefault();
  scan(elements.directory.value.trim() || elements.directory.placeholder);
});
elements.suggestions.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-path]");
  if (!button) return;
  elements.directory.value = button.dataset.path;
  scan(button.dataset.path);
});
elements.recentList.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-root]");
  if (button) loadCatalog(button.dataset.root);
});
elements.search.addEventListener("input", () => {
  clearTimeout(elements.search.searchTimer);
  elements.search.searchTimer = setTimeout(applyFilters, 160);
});
elements.typeFilter.addEventListener("change", applyFilters);
elements.sortOrder.addEventListener("change", applyFilters);
$("#smartCollections").addEventListener("click", (event) => {
  const button = event.target.closest("button[data-collection]");
  if (!button) return;
  state.collection = button.dataset.collection;
  state.folderFilter = "";
  document.querySelectorAll("#smartCollections button").forEach((item) => item.classList.toggle("active", item === button));
  applyFilters();
});
$("#viewDensity").addEventListener("click", () => {
  state.compact = !state.compact;
  localStorage.setItem("shelf.compact", String(state.compact));
  $("#viewDensity").setAttribute("aria-pressed", String(state.compact));
  elements.fileList.classList.toggle("compact", state.compact);
});
$(".language-switch").addEventListener("click", (event) => {
  const button = event.target.closest("button[data-language]");
  if (button) setLanguage(button.dataset.language);
});
elements.fileList.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-file-id]");
  if (button) openFileDialog(button.dataset.fileId);
});
$("#largeFileList").addEventListener("click", (event) => {
  const button = event.target.closest("button[data-file-id]");
  if (button) openFileDialog(button.dataset.fileId);
});
$("#duplicateList").addEventListener("click", (event) => {
  const button = event.target.closest("button[data-cleanup-id]");
  if (button) toggleCleanupFile(button.dataset.cleanupId);
});
$("#selectDuplicates").addEventListener("click", () => {
  if (!window.shelfDesktop?.canTrash) return showToast(t("cleanupUnavailable"));
  const candidates = (state.scanMeta?.duplicateGroups || []).map((group) => group.files.filter((file) => !isProtectedCleanupFile(file))).filter((files) => files.length > 1).flatMap((files) => files.slice(1)).slice(0, 100);
  state.cleanupSelection = new Set(candidates.map((file) => file.id));
  renderInsights(state.scanMeta);
  updateCleanupTray();
});
$("#clearCleanup").addEventListener("click", () => {
  state.cleanupSelection.clear();
  updateCleanupTray();
});
$("#reviewCleanup").addEventListener("click", () => openTrashDialog());
$("#activityList").addEventListener("click", (event) => {
  const button = event.target.closest("button[data-file-id]");
  if (button) openFileDialog(button.dataset.fileId);
});
$("#archiveShelf").addEventListener("click", (event) => {
  const button = event.target.closest("button[data-type]");
  if (!button) return;
  elements.typeFilter.value = button.dataset.type;
  selectView("files");
  applyFilters();
});
$("#folderLedger").addEventListener("click", (event) => {
  const button = event.target.closest("button[data-folder]");
  if (!button) return;
  state.folderFilter = button.dataset.folder;
  state.collection = "all";
  document.querySelectorAll("#smartCollections button").forEach((item) => item.classList.toggle("active", item.dataset.collection === "all"));
  selectView("files");
  applyFilters();
});
function selectView(view) {
  document.querySelectorAll(".view-switch button").forEach((item) => {
    const active = item.dataset.view === view;
    item.classList.toggle("active", active);
    item.setAttribute("aria-selected", String(active));
  });
  elements.overviewView.hidden = view !== "overview";
  elements.filesView.hidden = view !== "files";
  elements.insightsView.hidden = view !== "insights";
}
$(".view-switch").addEventListener("click", (event) => {
  const button = event.target.closest("button[data-view]");
  if (!button) return;
  selectView(button.dataset.view);
});
$("#newScan").addEventListener("click", () => {
  elements.workspace.hidden = true;
  elements.intro.hidden = false;
  elements.directory.focus();
  window.scrollTo({ top: 0 });
});
$("#refreshScan").addEventListener("click", () => scan(state.root));
$("#helpButton").addEventListener("click", () => elements.helpDialog.showModal());
$("#closeHelp").addEventListener("click", () => elements.helpDialog.close());
$("#closeFile").addEventListener("click", () => elements.fileDialog.close());
$("#trashFile").addEventListener("click", () => {
  if (state.selectedFile) openTrashDialog([state.selectedFile.id]);
});
$("#closeTrash").addEventListener("click", () => elements.trashDialog.close());
$("#cancelTrash").addEventListener("click", () => elements.trashDialog.close());
$("#confirmTrash").addEventListener("click", confirmTrash);
$("#revealFile").addEventListener("click", async () => {
  if (!state.selectedFile) return;
  const response = await fetch("/api/reveal", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ path: state.selectedFile.path }) });
  const data = await response.json();
  if (!response.ok) return showToast(data.error);
  showToast(state.language === "en" ? "File revealed in file manager" : "Файл показан в файловом менеджере");
});
$("#copyPath").addEventListener("click", async () => {
  if (!state.selectedFile) return;
  await navigator.clipboard.writeText(state.selectedFile.path);
  showToast(state.language === "en" ? "Path copied" : "Путь скопирован");
});
$("#saveAnnotation").addEventListener("click", async () => {
  if (!state.selectedFile) return;
  const payload = {
    path: state.selectedFile.path,
    favorite: $("#fileFavorite").checked,
    tags: $("#fileTags").value.split(",").map((tag) => tag.trim()).filter(Boolean),
    note: $("#fileNote").value
  };
  const response = await fetch("/api/annotation", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
  const data = await response.json();
  if (!response.ok) return showToast(data.error);
  state.annotations[state.selectedFile.path] = data;
  renderCollectionCounts(state.files);
  renderFiles();
  showToast(state.language === "en" ? "Notes saved" : "Пометки сохранены");
});
$("#exportReport").addEventListener("click", exportReport);
$("#cancelScan").addEventListener("click", async () => {
  if (!state.activeScanId) return;
  $("#loadingDetail").textContent = state.language === "en" ? "Stopping after the current file…" : "Останавливаем после текущего файла…";
  await fetch("/api/scan-cancel", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: state.activeScanId }) });
});
elements.helpDialog.addEventListener("click", (event) => { if (event.target === elements.helpDialog) elements.helpDialog.close(); });
elements.trashDialog.addEventListener("click", (event) => { if (event.target === elements.trashDialog) elements.trashDialog.close(); });
document.addEventListener("keydown", (event) => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k" && !elements.workspace.hidden) {
    event.preventDefault();
    elements.search.focus();
  }
  if ((event.metaKey || event.ctrlKey) && !elements.workspace.hidden && ["1", "2", "3"].includes(event.key)) {
    event.preventDefault();
    selectView({ "1": "overview", "2": "files", "3": "insights" }[event.key]);
  }
});

applyStaticTranslations();
if (!window.shelfDesktop?.canTrash) {
  $("#trashFile").hidden = true;
  $("#selectDuplicates").hidden = true;
}
loadDefaults().catch(() => showToast(state.language === "en" ? "Could not load quick folders" : "Не удалось загрузить быстрые папки"));

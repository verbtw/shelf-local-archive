const state = { files: [], root: "", filtered: [], resultTotal: 0, searchRequest: 0, annotations: {}, favoriteOnly: false };

const $ = (selector) => document.querySelector(selector);
const elements = {
  intro: $("#intro"), workspace: $("#workspace"), form: $("#scanForm"), directory: $("#directory"),
  suggestions: $("#suggestions"), loading: $("#loading"), toast: $("#toast"), folderTitle: $("#folderTitle"),
  folderPath: $("#folderPath"), stats: $("#stats"), search: $("#search"), typeFilter: $("#typeFilter"),
  sortOrder: $("#sortOrder"), resultCount: $("#resultCount"), scanNote: $("#scanNote"), fileList: $("#fileList"),
  emptyState: $("#emptyState"), helpDialog: $("#helpDialog"), recentCatalogs: $("#recentCatalogs"), recentList: $("#recentList"),
  filesView: $("#filesView"), insightsView: $("#insightsView"), fileDialog: $("#fileDialog")
};

const escapeHtml = (value = "") => value.replace(/[&<>'"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" })[char]);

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
  if (!bytes) return "0 Б";
  const units = ["Б", "КБ", "МБ", "ГБ", "ТБ"];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${new Intl.NumberFormat("ru-RU", { maximumFractionDigits: index ? 1 : 0 }).format(bytes / 1024 ** index)} ${units[index]}`;
}

function formatDate(value) {
  const date = new Date(value);
  const now = new Date();
  if (date.toDateString() === now.toDateString()) return `Сегодня, ${date.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })}`;
  return date.toLocaleDateString("ru-RU", { day: "2-digit", month: "short", year: date.getFullYear() === now.getFullYear() ? undefined : "numeric" });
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
}

async function scan(directory) {
  elements.loading.hidden = false;
  $("#loadingTitle").textContent = "Собираем каталог…";
  $("#loadingDetail").textContent = "Подготовка";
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
        $("#loadingTitle").textContent = `${new Intl.NumberFormat("ru-RU").format(status.progress.files)} ${plural(status.progress.files, ["файл", "файла", "файлов"])}`;
        $("#loadingDetail").textContent = status.progress.directory || "Читаем папку";
      }
    }
    state.files = data.files;
    state.root = data.root;
    state.scanMeta = data;
    state.annotations = data.annotations || {};
    renderWorkspace(data);
  } catch (error) {
    showToast(error.message || "Не удалось прочитать папку");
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
    showToast(error.message || "Не удалось открыть каталог");
  } finally {
    elements.loading.hidden = true;
  }
}

function renderWorkspace(data) {
  const folderName = data.root.split("/").filter(Boolean).at(-1) || data.root;
  elements.folderTitle.textContent = folderName;
  elements.folderPath.textContent = data.root;
  elements.stats.innerHTML = [
    [new Intl.NumberFormat("ru-RU").format(data.summary.count), "файлов в каталоге"],
    [formatBytes(data.summary.totalSize), "общий объём"],
    [new Intl.NumberFormat("ru-RU").format(data.summary.recent), "изменено за 7 дней"],
    [formatBytes(data.summary.reclaimable), "можно освободить"]
  ].map(([value, label]) => `<div class="stat"><b>${value}</b><span>${label}</span></div>`).join("");

  const types = Object.entries(data.summary.byType).sort((a, b) => b[1] - a[1]);
  elements.typeFilter.innerHTML = `<option value="">Все типы</option>${types.map(([type, count]) => `<option value="${escapeHtml(type)}">${escapeHtml(type)} · ${count}</option>`).join("")}`;
  const indexDetails = `${data.summary.searchableCount || 0} с текстом${data.summary.pdfSearchableCount ? ` · PDF: ${data.summary.pdfSearchableCount}` : ""}`;
  const durationMs = data.scanStats?.durationMs;
  const durationValue = durationMs ? (durationMs < 100 ? "<0,1" : (durationMs / 1000).toLocaleString("ru-RU", { maximumFractionDigits: 1 })) : "";
  const duration = durationValue ? ` за ${durationValue} с` : "";
  const scanDetails = data.scanStats?.reused ? `Переиспользовано: ${data.scanStats.reused}${duration}` : data.cached ? "Сохранённый снимок" : `Каталог собран${duration}`;
  const ignoredDetails = data.scanStats?.ignored ? ` · исключено: ${data.scanStats.ignored}` : "";
  elements.scanNote.textContent = data.limited ? "Показаны первые 10 000 файлов" : data.skipped.length ? `Пропущено: ${data.skipped.length} · ${indexDetails}` : `${scanDetails}${ignoredDetails} · ${indexDetails}`;
  renderInsights(data);
  elements.intro.hidden = true;
  elements.workspace.hidden = false;
  applyFilters();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function renderInsights(data) {
  const groups = data.duplicateGroups || [];
  const suggestions = data.suggestions || [];
  const issueCount = data.summary.duplicateCount + suggestions.reduce((sum, item) => sum + item.files.length, 0);
  $("#insightBadge").textContent = issueCount || "";
  $("#reclaimableSize").textContent = formatBytes(data.summary.reclaimable);
  $("#reclaimableText").textContent = groups.length ? `Найдено ${data.summary.duplicateCount} ${plural(data.summary.duplicateCount, ["лишняя копия", "лишние копии", "лишних копий"])}. Shelf ничего не удаляет автоматически.` : "Точных дубликатов не найдено — в этой папке уже довольно чисто.";
  $("#duplicateSummary").textContent = groups.length ? `${groups.length} ${plural(groups.length, ["группа", "группы", "групп"])}` : "Чисто";
  $("#duplicateList").innerHTML = groups.length ? groups.map((group) => `<div class="duplicate-group"><div class="duplicate-group-head"><b>${group.files.length} одинаковых файла</b><b>−${formatBytes(group.reclaimable)}</b></div>${group.files.map((file) => `<div class="duplicate-file">${escapeHtml(file.relativePath)}</div>`).join("")}</div>`).join("") : `<p class="clean-state">Shelf сравнил файлы одинакового размера по содержимому и не нашёл точных копий.</p>`;
  const largest = [...data.files].sort((a, b) => b.size - a.size).slice(0, 8);
  $("#largeFileList").innerHTML = largest.map((file) => `<button class="large-file" type="button" data-file-id="${file.id}"><b>${escapeHtml(file.name)}</b><span>${formatBytes(file.size)}</span></button>`).join("");
  $("#attentionSummary").textContent = suggestions.length ? `${suggestions.length} ${plural(suggestions.length, ["категория", "категории", "категорий"])}` : "Всё спокойно";
  $("#attentionList").innerHTML = suggestions.length ? suggestions.map((item) => `<article class="attention-card"><div class="attention-card-head"><h4>${escapeHtml(item.title)}</h4><strong>${item.files.length}</strong></div><p>${escapeHtml(item.description)}</p><div class="attention-files">${item.files.slice(0, 4).map((file) => `<span>${escapeHtml(file.relativePath)}</span>`).join("")}${item.files.length > 4 ? `<span>и ещё ${item.files.length - 4}…</span>` : ""}</div></article>`).join("") : `<p class="clean-state">Shelf не нашёл очевидных кандидатов для ручной проверки.</p>`;
  renderChanges(data.changes);
}

function renderChanges(changes) {
  if (!changes || changes.baseline) {
    $("#changeStatus").textContent = "Создана базовая версия";
    $("#changeCounts").innerHTML = `<div class="change-count"><b>—</b><span>Сравним при следующем скане</span></div>`;
    $("#changeList").innerHTML = "";
    return;
  }
  const total = changes.counts.added + changes.counts.modified + changes.counts.removed;
  $("#changeStatus").textContent = total ? `${total} ${plural(total, ["изменение", "изменения", "изменений"])}` : "Без изменений";
  $("#changeCounts").innerHTML = [[changes.counts.added, "добавлено"], [changes.counts.modified, "изменено"], [changes.counts.removed, "исчезло"]].map(([count, label]) => `<div class="change-count"><b>${count}</b><span>${label}</span></div>`).join("");
  const chips = [
    ...changes.added.slice(0, 4).map((file) => [file.relativePath, "added", "+"]),
    ...changes.modified.slice(0, 4).map((file) => [file.relativePath, "", "±"]),
    ...changes.removed.slice(0, 4).map((file) => [file.relativePath, "removed", "−"])
  ];
  $("#changeList").innerHTML = chips.map(([name, kind, sign]) => `<span class="change-chip ${kind}">${sign} ${escapeHtml(name)}</span>`).join("");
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
      state.filtered = state.favoriteOnly ? data.files.filter((file) => state.annotations[file.path]?.favorite) : data.files;
      state.resultTotal = state.favoriteOnly ? state.filtered.length : data.total;
    } catch (error) {
      if (requestId !== state.searchRequest) return;
      showToast(error.message || "Поиск временно недоступен");
      state.filtered = [];
      state.resultTotal = 0;
    }
  } else {
    state.filtered = state.files.filter((file) => (!type || file.type === type) && (!state.favoriteOnly || state.annotations[file.path]?.favorite));
    state.filtered.sort((a, b) => {
      if (sort === "name") return a.name.localeCompare(b.name, "ru");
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
  elements.resultCount.textContent = `${new Intl.NumberFormat("ru-RU").format(resultTotal)} ${plural(resultTotal, ["файл", "файла", "файлов"])}`;
  elements.emptyState.hidden = resultTotal !== 0;
  elements.fileList.hidden = resultTotal === 0;
  elements.fileList.innerHTML = files.map((file) => `
    <button class="file-row" type="button" data-file-id="${file.id}" title="${escapeHtml(file.path)}">
      <div class="file-icon">${escapeHtml((file.extension || "—").slice(0, 4).toUpperCase())}</div>
      <div class="file-main">
        <div class="file-name">${escapeHtml(file.name)}${state.annotations[file.path]?.favorite ? `<span class="favorite-mark" title="В избранном">★</span>` : ""}</div>
        <div class="file-preview">${state.annotations[file.path]?.tags?.length ? `<span class="inline-tags">${escapeHtml(state.annotations[file.path].tags.map((tag) => `#${tag}`).join(" "))}</span>` : ""}${escapeHtml(file.preview || file.type)}</div>
      </div>
      <div class="file-folder">${escapeHtml(file.folder)}</div>
      <div class="file-size">${formatBytes(file.size)}</div>
      <div class="file-date">${formatDate(file.modifiedAt)}</div>
    </button>`).join("");
  if (resultTotal > 500) elements.scanNote.textContent = `Показаны первые 500 из ${resultTotal}`;
}

function openFileDialog(fileId) {
  const file = state.files.find((item) => item.id === fileId);
  if (!file) return;
  state.selectedFile = file;
  $("#fileDialogType").textContent = file.type;
  $("#fileDialogName").textContent = file.name;
  $("#fileDialogPath").textContent = file.path;
  $("#fileDialogMeta").innerHTML = `<div><dt>Размер</dt><dd>${formatBytes(file.size)}</dd></div><div><dt>Изменён</dt><dd>${formatDate(file.modifiedAt)}</dd></div><div><dt>Папка</dt><dd>${escapeHtml(file.folder)}</dd></div>`;
  $("#fileDialogPreview").textContent = file.preview || "Для этого типа файла текстовое превью пока недоступно.";
  const annotation = state.annotations[file.path] || { favorite: false, tags: [], note: "" };
  $("#fileFavorite").checked = annotation.favorite;
  $("#fileTags").value = annotation.tags.join(", ");
  $("#fileNote").value = annotation.note;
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
  showToast("Отчёт сохранён");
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
$("#favoriteFilter").addEventListener("click", () => {
  state.favoriteOnly = !state.favoriteOnly;
  $("#favoriteFilter").setAttribute("aria-pressed", String(state.favoriteOnly));
  applyFilters();
});
elements.fileList.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-file-id]");
  if (button) openFileDialog(button.dataset.fileId);
});
$("#largeFileList").addEventListener("click", (event) => {
  const button = event.target.closest("button[data-file-id]");
  if (button) openFileDialog(button.dataset.fileId);
});
$(".view-switch").addEventListener("click", (event) => {
  const button = event.target.closest("button[data-view]");
  if (!button) return;
  document.querySelectorAll(".view-switch button").forEach((item) => { item.classList.toggle("active", item === button); item.setAttribute("aria-selected", item === button ? "true" : "false"); });
  elements.filesView.hidden = button.dataset.view !== "files";
  elements.insightsView.hidden = button.dataset.view !== "insights";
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
$("#revealFile").addEventListener("click", async () => {
  if (!state.selectedFile) return;
  const response = await fetch("/api/reveal", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ path: state.selectedFile.path }) });
  const data = await response.json();
  if (!response.ok) return showToast(data.error);
  showToast("Файл показан в файловом менеджере");
});
$("#copyPath").addEventListener("click", async () => {
  if (!state.selectedFile) return;
  await navigator.clipboard.writeText(state.selectedFile.path);
  showToast("Путь скопирован");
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
  renderFiles();
  showToast("Пометки сохранены");
});
$("#exportReport").addEventListener("click", exportReport);
$("#cancelScan").addEventListener("click", async () => {
  if (!state.activeScanId) return;
  $("#loadingDetail").textContent = "Останавливаем после текущего файла…";
  await fetch("/api/scan-cancel", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: state.activeScanId }) });
});
elements.helpDialog.addEventListener("click", (event) => { if (event.target === elements.helpDialog) elements.helpDialog.close(); });
document.addEventListener("keydown", (event) => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k" && !elements.workspace.hidden) {
    event.preventDefault();
    elements.search.focus();
  }
});

loadDefaults().catch(() => showToast("Не удалось загрузить быстрые папки"));

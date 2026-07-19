const path = require("node:path");
const { app, BrowserWindow, dialog, ipcMain, Menu, shell } = require("electron");

const APP_NAME = "Shelf";
let mainWindow;
let shelfServer;

function createMenu() {
  const template = [
    ...(process.platform === "darwin" ? [{
      label: APP_NAME,
      submenu: [
        { role: "about", label: "О Shelf" },
        { type: "separator" },
        { role: "hide", label: "Скрыть Shelf" },
        { role: "hideOthers", label: "Скрыть остальные" },
        { role: "unhide", label: "Показать все" },
        { type: "separator" },
        { role: "quit", label: "Завершить Shelf" }
      ]
    }] : []),
    {
      label: "Файл",
      submenu: [
        { label: "Выбрать папку…", accelerator: "CmdOrCtrl+O", click: () => mainWindow?.webContents.send("shelf:choose-directory") },
        { type: "separator" },
        process.platform === "darwin" ? { role: "close", label: "Закрыть окно" } : { role: "quit", label: "Выход" }
      ]
    },
    {
      label: "Правка",
      submenu: [
        { role: "undo", label: "Отменить" }, { role: "redo", label: "Повторить" },
        { type: "separator" },
        { role: "cut", label: "Вырезать" }, { role: "copy", label: "Копировать" }, { role: "paste", label: "Вставить" },
        { role: "selectAll", label: "Выбрать всё" }
      ]
    },
    {
      label: "Вид",
      submenu: [
        { role: "reload", label: "Перезагрузить" },
        { type: "separator" },
        { role: "resetZoom", label: "Фактический размер" }, { role: "zoomIn", label: "Увеличить" }, { role: "zoomOut", label: "Уменьшить" },
        { type: "separator" }, { role: "togglefullscreen", label: "Полный экран" }
      ]
    },
    { label: "Окно", submenu: [{ role: "minimize", label: "Свернуть" }, { role: "zoom", label: "Масштаб" }, ...(process.platform === "darwin" ? [{ role: "front", label: "Все окна вперёд" }] : [])] }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

async function chooseDirectory() {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: "Выберите папку для Shelf",
    buttonLabel: "Выбрать папку",
    properties: ["openDirectory", "createDirectory"]
  });
  return result.canceled ? null : result.filePaths[0];
}

async function createWindow(url) {
  mainWindow = new BrowserWindow({
    title: APP_NAME,
    width: 1280,
    height: 840,
    minWidth: 760,
    minHeight: 600,
    backgroundColor: "#edf0ed",
    show: false,
    autoHideMenuBar: process.platform !== "darwin",
    titleBarStyle: process.platform === "darwin" ? "hiddenInset" : "default",
    trafficLightPosition: process.platform === "darwin" ? { x: 18, y: 18 } : undefined,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  mainWindow.webContents.on("will-navigate", (event, target) => {
    if (!target.startsWith(url)) event.preventDefault();
  });
  mainWindow.once("ready-to-show", () => mainWindow.show());
  mainWindow.on("closed", () => { mainWindow = null; });
  await mainWindow.loadURL(url);
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) app.quit();

app.on("second-instance", () => {
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
});

app.whenReady().then(async () => {
  app.setName(APP_NAME);
  if (process.platform === "win32") app.setAppUserModelId("app.shelf.archive");
  process.env.SHELF_DATA_DIR = path.join(app.getPath("userData"), "data");

  ipcMain.handle("shelf:select-directory", chooseDirectory);
  const { startServer } = require("../server");
  const started = await startServer(0, { trashItem: (filePath) => shell.trashItem(filePath) });
  shelfServer = started.server;
  createMenu();
  await createWindow(started.url);

  app.on("activate", async () => {
    if (BrowserWindow.getAllWindows().length === 0) await createWindow(started.url);
  });
}).catch((error) => {
  dialog.showErrorBox("Shelf не запущен", error.message);
  app.quit();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

app.on("before-quit", () => {
  if (shelfServer?.listening) shelfServer.close();
});

const { app, BrowserWindow, shell, Menu } = require("electron");
const path = require("node:path");

const isDev = !app.isPackaged && process.env.PDFSCANNER_DEV === "1";

function createWindow() {
  const window = new BrowserWindow({
    width: 1320,
    height: 900,
    minWidth: 380,
    minHeight: 520,
    show: false,
    backgroundColor: "#0f1514",
    title: "PDF&Scanner",
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
    },
  });

  window.once("ready-to-show", () => window.show());
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) void shell.openExternal(url);
    return { action: "deny" };
  });

  if (isDev) void window.loadURL("http://localhost:5173");
  else void window.loadFile(path.join(__dirname, "..", "dist", "index.html"));
}

const template = [
  {
    label: "Arquivo",
    submenu: [
      { role: "reload", label: "Recarregar" },
      { type: "separator" },
      { role: "quit", label: "Sair" },
    ],
  },
  {
    label: "Editar",
    submenu: [{ role: "undo", label: "Desfazer" }, { role: "redo", label: "Refazer" }, { type: "separator" }, { role: "cut", label: "Recortar" }, { role: "copy", label: "Copiar" }, { role: "paste", label: "Colar" }, { role: "selectAll", label: "Selecionar tudo" }],
  },
  {
    label: "Exibir",
    submenu: [
      { role: "resetZoom", label: "Zoom padrão" },
      { role: "zoomIn", label: "Aumentar" },
      { role: "zoomOut", label: "Diminuir" },
      { type: "separator" },
      { role: "togglefullscreen", label: "Tela cheia" },
      { role: "toggleDevTools", label: "Ferramentas de desenvolvimento" },
    ],
  },
];

app.whenReady().then(() => {
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

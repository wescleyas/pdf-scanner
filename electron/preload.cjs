// Ponto de extensão isolado. O app inteiro roda na WebView/Chromium sem
// privilégios de Node; nada aqui expõe o sistema de arquivos por padrão.
const { contextBridge } = require("electron");

contextBridge.exposeInMainWorld("pdfscannerDesktop", {
  platform: process.platform,
  version: process.versions.electron,
});

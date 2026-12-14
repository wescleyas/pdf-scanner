import type { CapacitorConfig } from "@capacitor/cli";

// O app é empacotado como SPA em `dist`; a WebView serve esse bundle localmente.
const config: CapacitorConfig = {
  appId: "com.wescleyas.pdfscanner",
  appName: "PDF&Scanner",
  webDir: "dist",
  android: {
    backgroundColor: "#0b1514",
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  server: {
    androidScheme: "https",
  },
};

export default config;

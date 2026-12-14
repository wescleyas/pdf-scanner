import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Single-page build: everything runs in the browser, so there is no SSR pass and
// no server runtime. Electron and Capacitor reuse this same `dist` folder.
export default defineConfig({
  base: process.env["BASE_PATH"] ?? "./",
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: [{ find: "@", replacement: path.resolve(__dirname, "./src") }],
  },
  build: {
    target: "es2022",
    cssCodeSplit: true,
    chunkSizeWarningLimit: 1600,
    rollupOptions: {
      output: {
        // Keep the PDF engine and the media editors out of the first load.
        manualChunks(id) {
          if (!id.includes("node_modules")) return;
          if (id.includes("pdfjs-dist")) return "pdfjs";
          if (id.includes("pdf-lib") || id.includes("fontkit")) return "pdflib";
          if (id.includes("opencv")) return "vision";
          if (id.includes("tesseract")) return "ocr";
          if (id.includes("exceljs") || id.includes("xlsx")) return "spreadsheet";
          if (id.includes("mediabunny")) return "video";
          if (id.includes("epubjs")) return "epub";
          if (id.includes("jspdf")) return "jspdf";
          if (id.includes("react-dom") || id.includes("/react/") || id.includes("react-router")) return "react";
          return;
        },
      },
    },
  },
});

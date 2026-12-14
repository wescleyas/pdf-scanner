import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    environmentOptions: { jsdom: { url: "http://localhost/" } },
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.{test,spec}.{ts,tsx}"],
  },
  resolve: {
    alias: [
      // Tests never load the 10 MB detector; stub its asset URL.
      { find: /^@techstark\/opencv-js\/dist\/opencv\.js\?url$/, replacement: path.resolve(__dirname, "./src/test/opencv-url-stub.ts") },
      { find: "@", replacement: path.resolve(__dirname, "./src") },
    ],
  },
});

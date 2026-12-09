/// <reference types="vitest" />
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const proxy = { "/api": process.env.VITE_PROXY_TARGET || "http://localhost:8000" };

export default defineConfig({
  plugins: [react()],
  server: { port: 5173, host: true, proxy },
  preview: { proxy },
  test: { environment: "jsdom", globals: true, setupFiles: "./src/test-setup.ts" },
});

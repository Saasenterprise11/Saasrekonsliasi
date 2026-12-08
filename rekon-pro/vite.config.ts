import { defineConfig } from "vite";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  base: "./",
  define: { __BUILD__: JSON.stringify(new Date(Date.now() + 7 * 3_600_000).toISOString().slice(5, 16).replace("T", " ")) }, // waktu build (WIB)
  plugins: [tailwindcss()],
  build: { target: "es2022", sourcemap: false },
  test: { environment: "node", include: ["src/**/*.test.ts"] },
} as import("vite").UserConfig & { test: object });

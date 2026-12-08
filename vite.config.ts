import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Puerto fijo: debe coincidir con build.devUrl en src-tauri/tauri.conf.json
export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: { port: 1420, strictPort: true },
  build: { target: "es2022" },
});

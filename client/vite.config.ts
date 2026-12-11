import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

// In development the API and Socket.IO are proxied, so the browser sees one origin (no CORS setup needed).
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
      "@shared": path.resolve(__dirname, "../shared"),
    },
  },
  server: {
    port: 5173,
    proxy: {
      "/api": { target: "http://localhost:5000", changeOrigin: true },
      "/socket.io": { target: "http://localhost:5000", ws: true, changeOrigin: true },
    },
  },
});

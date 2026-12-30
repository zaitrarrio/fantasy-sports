import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

// The sim reads its scoring tables with node:fs; in the browser that one call goes to a shim over the same JSON.
export default defineConfig({
  base: "./",
  plugins: [react(), { name: "plain-tags", transformIndexHtml: { order: "post", handler: (html) => html.replaceAll(" crossorigin", "") } }],
  resolve: { alias: { "node:fs": fileURLToPath(new URL("./src/lib/node-fs-shim.ts", import.meta.url)) } },
  server: { port: Number(process.env.PORT ?? 5173), host: process.env.HOST ?? "127.0.0.1", fs: { allow: [".."] } },
  build: { target: "es2022", modulePreload: false, assetsInlineLimit: 0 },
});

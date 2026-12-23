import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

// base "./" so the built site also works from a GitHub Pages sub-path
// (https://username.github.io/repository-name/).
export default defineConfig({
  base: "./",
  plugins: [react(), tailwindcss()],
});

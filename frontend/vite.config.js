import { resolve } from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rolldownOptions: {
      output: {
        // Libraries change far less often than the site, so they keep their own cached files
        codeSplitting: {
          groups: [
            { name: "react", test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
            { name: "maplibre", test: /node_modules[\\/]maplibre-gl[\\/].*\.mjs$/ },
          ],
        },
      },
      input: {
        main: resolve(import.meta.dirname, "index.html"),
        contact: resolve(import.meta.dirname, "contact.html"),
        docs: resolve(import.meta.dirname, "docs.html"),
        dashboard: resolve(import.meta.dirname, "dashboard.html"),
      },
    },
  },
});

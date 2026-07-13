import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  // Relative assets work at both a repository Pages URL and a custom domain.
  base: process.env.VITE_BASE_PATH ?? "./",
  plugins: [react()],
  test: {
    environment: "node",
  },
});

import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

declare const process: { env: Record<string, string | undefined> };

export default defineConfig({
  plugins: [react()],
  // The preview app assigns a free port through PORT when 5173 is taken
  // Built code goes to /app (hashed names, cached for a year); /assets stays for photos, which are swapped under the same name.
  build: { assetsDir: "app" },
  server: { port: Number(process.env.PORT) || 5173 },
});

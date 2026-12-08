import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";

// Zet het versienummer uit src/version.ts in /version.json, zodat Beheer kan zien of er een nieuwe versie is.
function versieBestand(): Plugin {
  const lees = () => {
    const src = readFileSync(new URL("./src/version.ts", import.meta.url), "utf8");
    return JSON.stringify({ versie: Number(src.match(/BEHEER_VERSIE\s*=\s*(\d+)/)?.[1] ?? 0) });
  };
  return {
    name: "beheer-versie",
    generateBundle() { this.emitFile({ type: "asset", fileName: "version.json", source: lees() }); },
    configureServer(server) {
      server.middlewares.use("/version.json", (_req, res) => { res.setHeader("Content-Type", "application/json"); res.end(lees()); });
    },
  };
}

export default defineConfig({ plugins: [react(), versieBestand()] });

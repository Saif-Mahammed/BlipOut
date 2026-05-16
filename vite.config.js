import path from "path";
import { fileURLToPath } from "url";
import fs from "fs";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react-swc";
import { defineConfig } from "vite";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const staticFallbackRoutes = [
  "platform",
  "app",
  "merchant",
  "merchant/login",
  "merchant/signup",
  "merchant/app",
  "vendor",
  "vendor/login",
  "vendor/signup",
  "vendor/app",
  "driver",
  "driver/login",
  "driver/signup",
  "driver/app",
  "customers",
  "store-owners",
  "delivery-partners",
  "small-vendors",
  "login-customer",
  "login-store",
  "login-partner",
  "login-thela",
  "signup",
  "signup-customer",
  "signup-store",
  "signup-delivery-partner",
  "signup-small-vendor",
  "forgot-password",
  "reset-password",
  "onboarding",
  "store-onboarding",
  "user-dashboard",
  "store-dashboard",
  "delivery-dashboard",
  "thela-dashboard",
  "admin-dashboard",
  "community",
  "terms/customer",
  "terms/store-owner",
  "terms/delivery-partner",
  "terms/thela-vendor",
];

function spaStaticFallbackPlugin() {
  return {
    name: "blipout-spa-static-fallback",
    writeBundle(options) {
      const outDir = path.resolve(__dirname, options.dir || "dist");
      for (const route of staticFallbackRoutes) {
        const routePath = `/${route}`;
        const directory = path.join(outDir, route);
        fs.mkdirSync(directory, { recursive: true });
        fs.writeFileSync(
          path.join(directory, "index.html"),
          `<!doctype html><html><head><meta charset="utf-8"><title>BlipOut</title><script>sessionStorage.setItem("blipout_static_route","${routePath}"+location.search+location.hash);location.replace("/?blipout_refresh="+Date.now());</script></head><body><a href="/">Continue to BlipOut</a></body></html>`,
        );
      }
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), spaStaticFallbackPlugin()],
  build: {
    chunkSizeWarningLimit: 800,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules/lucide-react")) {
            return "icons";
          }
          if (id.includes("node_modules/recharts")) {
            return "charts";
          }
          if (id.includes("node_modules/@react-google-maps") || id.includes("node_modules/@googlemaps")) {
            return "maps";
          }
          if (id.includes("node_modules/framer-motion")) {
            return "motion";
          }
          if (id.includes("node_modules/@radix-ui")) {
            return "ui";
          }
          if (id.includes("node_modules")) {
            return "vendor";
          }
        },
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});

import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { networkInterfaces } from "node:os";
const lanAddress = Object.values(networkInterfaces()).flat().find(
  (network) => network.family === "IPv4" && !network.internal && !network.address.startsWith("169.254."),
)?.address;
export default defineConfig(({ command }) => ({
  base: command === "build" ? "/app/" : "/",
  plugins: [react()],
  define: {
    __DEV_LAN_HOST__: JSON.stringify(command === "serve" ? lanAddress || "" : ""),
  },
  server: {
    host: "0.0.0.0",
    proxy: {
      "/api": "http://127.0.0.1:8000",
      "/storage": "http://127.0.0.1:8000",
    },
  },
}));

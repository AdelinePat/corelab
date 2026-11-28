import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vitest/config";

// https://vite.dev/config/
export default defineConfig({
    plugins: [react(), tailwindcss()],
    resolve: {
        // "@/lib/api-client" instead of "../../../lib/api-client"
        alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
    },
    server: {
        port: Number(process.env.CLIENT_PORT ?? 5173),
        strictPort: true,
        // Docker on Windows does not pass file changes to the container:
        // Vite checks the files itself, so the page updates after each save
        watch: { usePolling: true, interval: 300 },
        proxy: {
            "/api": {
                // server ip is server inside container, in prod should use actual ip or domain name
                target: `http://server:${process.env.SERVER_PORT}`,
                changeOrigin: true,
                ws: true, // the notifications WebSocket (/api/ws/notifications) goes through the proxy too
            },
        },
    },
    test: {
        environment: "jsdom",
        setupFiles: ["./src/test-setup.ts"],
        coverage: {
            provider: "v8",
            include: ["src/**/*.{ts,tsx}"],
            exclude: [
                "src/**/*.test.{ts,tsx}",
                "src/main.tsx",
                "src/**/*.d.ts",
            ],
        },
    },
});

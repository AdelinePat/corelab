import { defineConfig } from "vitest/config";

// starting the Fastify app in a route test can take more than 10 s on a loaded machine
export default defineConfig({
    test: {
        hookTimeout: 30_000,
    },
});
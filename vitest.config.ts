import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["bridge/**/*.test.ts", "scripts/**/*.test.ts"],
    environment: "node",
  },
});

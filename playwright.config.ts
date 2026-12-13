import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";
const installed = "C:/Program Files/Google/Chrome/Application/chrome.exe";
export default defineConfig({
  testDir: "./tests/browser", workers: 1, timeout: 45000,
  use: { baseURL: "http://127.0.0.1:3000", launchOptions: { executablePath: process.env.CHROME_PATH || (existsSync(installed) ? installed : undefined) } },
  webServer: { command: "npm run dev", url: "http://127.0.0.1:3000", reuseExistingServer: true, timeout: 120000 }
});

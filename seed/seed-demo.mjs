#!/usr/bin/env node
// npm run seed:demo — load the fixture into the LOCAL D1 database (never remote).
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { demoSql } from "./demo-data.mjs";

mkdirSync("seed/.generated", { recursive: true });
const file = "seed/.generated/demo.sql";
writeFileSync(file, demoSql());
const wrangler = (args) => execFileSync("npx", ["wrangler", ...args], { stdio: "inherit", shell: process.platform === "win32" });
wrangler(["d1", "migrations", "apply", "DB", "--local"]);
wrangler(["d1", "execute", "DB", "--local", "--file", file]);
console.log("\nDemo data loaded. Sign in with demo@stacks.local / stacks-demo");

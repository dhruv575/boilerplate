#!/usr/bin/env bun
/**
 * bun run seed:demo — demo writers, posts (one draft, one scheduled), likes, comments and
 * follows in the LOCAL D1 database (never remote).
 *
 * Sign in with demo@example.com / starter-demo
 */
import { demoSql } from "./demo-data";
import { wrangler } from "./wrangler";

wrangler(["d1", "migrations", "apply", "DB", "--local"]);

const file = "seed/.generated/demo.sql";
await Bun.write(file, demoSql()); // creates the directory
wrangler(["d1", "execute", "DB", "--local", "--file", file, "--yes"]);
console.log("\nDemo data loaded. Sign in with demo@example.com / starter-demo");

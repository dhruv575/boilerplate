/** Run local Wrangler commands from seed scripts (Bun). Never touches --remote. */

/**
 * Wrangler's JS entry run by this Bun process. Not `bunx wrangler`: on Windows that resolves
 * to a .cmd shim, and Bun refuses SQL containing cmd.exe metacharacters (%, ', ") as args.
 */
const WRANGLER = [process.execPath, "node_modules/wrangler/bin/wrangler.js"];

/** Run `wrangler <args>`; stdout discarded, stderr shown. Throws on failure. */
export function wrangler(args: string[]) {
  const r = Bun.spawnSync([...WRANGLER, ...args], { stdout: "ignore", stderr: "inherit" });
  if (!r.success) throw new Error(`wrangler ${args.join(" ")} failed (${r.exitCode})`);
}

/** Query the LOCAL D1 database and return the result rows. */
export function query<T = Record<string, unknown>>(sql: string): T[] {
  const r = Bun.spawnSync([...WRANGLER, "d1", "execute", "DB", "--local", "--json", "--command", sql], { stdout: "pipe", stderr: "ignore" });
  if (!r.success) throw new Error(`d1 query failed: ${sql.slice(0, 80)}`);
  return JSON.parse(r.stdout.toString())[0].results as T[];
}

export const readJson = async <T>(path: string): Promise<T> => (await Bun.file(path).json()) as T;

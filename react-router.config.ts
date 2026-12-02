import type { Config } from "@react-router/dev/config";

/** React Router framework mode: server-rendered pages on the Cloudflare Worker (src/server/index.ts). */
export default {
  appDirectory: "src/client",
  ssr: true,
} satisfies Config;

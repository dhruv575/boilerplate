import { app } from "./app";
import { refreshFeeds } from "./cron";

export default {
  fetch: app.fetch,
  async scheduled(_controller, env, ctx) {
    ctx.waitUntil(refreshFeeds(env));
  },
} satisfies ExportedHandler<Env>;

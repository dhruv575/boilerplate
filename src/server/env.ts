import type { Context } from "hono";

import type { SessionUser } from "../shared/types";

export type AppEnv = {
  Bindings: Env;
  Variables: { user: SessionUser | null };
};

export type AppContext = Context<AppEnv>;

export function requireUser(c: AppContext): SessionUser {
  const user = c.get("user");
  if (!user) throw new HttpError(401, "Sign in to do that.");
  return user;
}

export class HttpError extends Error {
  constructor(
    public status: 400 | 401 | 403 | 404 | 409 | 422 | 429 | 502,
    message: string,
  ) {
    super(message);
  }
}

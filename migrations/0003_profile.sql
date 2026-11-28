-- Profile fields and onboarding progress (see src/server/routes/profile.ts).
ALTER TABLE "user" ADD COLUMN bio TEXT CHECK (bio IS NULL OR length(bio) <= 160);
-- JSON: {"step":1-5,"categories":[...],"done":bool}; NULL = never started (new users get it on sign-up).
ALTER TABLE "user" ADD COLUMN onboarding TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS user_handle_unique ON "user" (handle);

-- "Save for later" is an independent bookmark, not a reading status. Rating an article moves it
-- to Read; it stays saved until the reader unsaves it. A row with status 'want' is "saved, not
-- read yet" and always has saved_at; 'read'/'shelved' rows may also be saved.
-- The Saved shelf is saved_at IS NOT NULL (partial index below), not status = 'want'.
ALTER TABLE shelf ADD COLUMN saved_at INTEGER;
UPDATE shelf SET saved_at = updated_at WHERE status = 'want';
CREATE INDEX shelf_user_saved_idx ON shelf (user_id, saved_at DESC) WHERE saved_at IS NOT NULL;

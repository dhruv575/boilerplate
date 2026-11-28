-- /api/publications lists publications alphabetically (optimizing-queries Q3, Q6).
-- Without an index on name it scanned the table and sorted it in a temp B-tree.
CREATE INDEX publication_name_idx ON publication (name);
-- Category filter + alphabetical order in one walk; replaces the prefix-only category index.
CREATE INDEX publication_category_name_idx ON publication (category, name);
DROP INDEX IF EXISTS publication_category_idx;

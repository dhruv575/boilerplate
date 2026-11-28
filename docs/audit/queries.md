# Query audit (optimizing-queries skill)

Measured with `bun scripts/measure-queries.ts` on the local seeded catalog: 1,038 publications, 19,891 articles, 133 ratings, demo reader signed in where marked. Single warm run per endpoint (Worker in-process, Miniflare D1). "Rows read" is D1's `meta.rows_read`, which the Free plan bills (5M/day).

| Endpoint                    | Rows read before | after | Statements | ms (local) |
| --------------------------- | ---------------: | ----: | ---------- | ---------- |
| Discover (signed out)       |          123,021 | 3,498 | 37 → 13    | 270 → 154  |
| Discover (signed in)        |          156,315 | 8,502 | 42 → 16    | 292 → 226  |
| Article                     |              147 |     3 | 30 → 4     | 173 → 56   |
| Publication                 |              398 |    52 | 28 → 2     | 143 → 19   |
| Category                    |           13,050 |   140 | 26 → 2     | 124 → 21   |
| Search                      |            1,714 | 1,492 | 26 → 2     | 118 → 31   |
| Shelves                     |              316 |    40 | 28 → 2     | 129 → 26   |
| Following                   |              169 |    25 | 27 → 1     | 160 → 13   |
| Profile                     |              335 |    59 | 32 → 6     | 176 → 68   |
| Me profile                  |              184 |    40 | 29 → 3     | 165 → 35   |
| Onboarding publications     |           44,265 | 2,107 | 27 → 1     | 128 → 16   |
| Onboarding articles         |              148 |     4 | 27 → 1     | 130 → 18   |
| Session                     |              144 |     0 | 26 → 0     | 122 → 1    |
| Article page HTML (SEO)     |                2 |     2 | 1 → 1      | 9 → 24     |
| Publication page HTML (SEO) |              112 |    11 | 2 → 2      | 22 → 18    |
| Sitemap index               |           22,241 | 1,312 | 3 → 3      | 31 → 18    |
| Sitemap articles            |           19,917 |    26 | 1 → 1      | 25 → 11    |
| Sitemap publications        |            3,114 | 1,038 | 1 → 1      | 13 → 29    |
| Cron: pick stalest 45       |            2,076 | 2,076 | 1 → 1      | 6 → 6      |
| Publications list           |            2,076 |   500 | 1 → 1      |            |
| Publications by category    |              403 |   202 | 1 → 1      |            |

Before, Discover cost ~123k rows per signed-out view (~40 views/day on the Free plan); after, ~3.5k (~1,400 views/day).

## What changed

| Finding                                                                                                                         | Fix                                                                                                                                                              | Kept                                            |
| ------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| `COUNT(*)` over `publication`/`article` on every Discover (21k rows)                                                            | `counter` rows maintained by triggers                                                                                                                            | Exact totals                                    |
| Correlated rating `count/avg` per article row in every list                                                                     | `article.rating_count/rating_sum` (triggers)                                                                                                                     | Same `avg`/`ratingCount`                        |
| Per-publication rating/follower counts via correlated joins (suggestions 24k, onboarding 44k, category 4.6k, popular pubs ~25k) | `publication.rating_count/follower_count/article_count/last_published_at` + `publication_popular_idx`, `publication_rated_idx`, `publication_category_rated_idx` | Same order                                      |
| Category shelves / category page walk every article by date checking the publication (8k)                                       | `article.category` copy + `article_category_date_idx`                                                                                                            | Same results                                    |
| Category tiles: GROUP BY over 60 days of articles (27k)                                                                         | One index probe per category via `json_each`                                                                                                                     | Newest covered post per category                |
| "Because you rated" scanned publication OR category over all time (44k)                                                         | Category index, last 60 days, same-publication first                                                                                                             | Same intent, ~4.5k                              |
| Sitemaps: `EXISTS(rating)` per article (20k)                                                                                    | Partial index `article_rated_idx`                                                                                                                                | Same URLs                                       |
| Better Auth rebuilt per request: schema introspection, ~25 statements on every API call                                         | Auth instance memoized per isolate; `cookieCache` 5 min; no lookup without a session cookie                                                                      | Same sessions (revocation visible within 5 min) |
| Shelves refetched per tab                                                                                                       | One `/me/shelves` with every shelf; tabs filter locally                                                                                                          | Same lists and counts                           |

Correctness: `test/counters.test.ts` recomputes every counter from the live tables after rating, re-rating, unrating, following, unfollowing and deleting an article.

## Deliberately kept

- Publication search uses `LIKE '%q%'` over ~1k publications (~1.1k rows); FTS for publications if the catalog grows 10x.
- Discover activity strip scans `rating` (small today); move to counters when ratings pass ~50k.
- Sitemap pages use OFFSET over the partial "rated" index (small set).
- `/api/publications` (A–Z list) scanned and temp-sorted the whole publication table; `publication_name_idx` and `publication_category_name_idx` (migration 0008) walk the index in order and stop at `LIMIT 500`.
- Cron's stalest-45 query is index-ordered (`publication_polled_idx`). Miniflare reports 2,076 rows read locally; remote D1 (stxcks.cc) reports **45**. Remote check of the counters: `SELECT n FROM counter` reads 1 row vs 19,505 for `COUNT(*) FROM article`.

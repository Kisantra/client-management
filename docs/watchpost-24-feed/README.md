# Watchpost 24 · Recover the morning edition after an unreadable feed

At 06:00 WITA, `news:collect --brief` searches Google News, scores the headlines, stores **Berita Terbaru**, then drafts **Brief Harian**. A broken search response can leave both pages empty for the day. The failure occurs before scoring, so retrying the scoring request cannot recover these stories.

Watchpost recorded the scheduler’s exit code 1 without the child command’s output. The test below reproduces that exit code on `main` at `d391b46`. The historical response and failure stage remain unknown.

## What changed

[GoogleNews](../../app/Support/GoogleNews.php) previously retried an HTTP failure but parsed the response only after the retry loop had finished. Truncated XML therefore failed on the first HTTP 200. A well-formed HTML error page was worse. It had no RSS items, so the command could exit successfully with no edition.

Each search now has **two attempts total** to fetch and parse a document containing `/rss/channel`. The delay between attempts remains 500 ms. An empty channel is a valid quiet morning. If both attempts fail, the command keeps the warning for that query and can still use other searches. When the failed search leaves no picks, the scheduled command returns a failure and leaves existing stories intact.

The retry covers one feed GET. It does not repeat a successful search, scoring, article retrieval or drafting. No schedule, configuration, database or UI changes are required.

## Reproduce locally

Run the [six regression cases](../../tests/Feature/NewsFeedTest.php) in the Laravel test environment with a disposable database.

```sh
DB_CONNECTION=sqlite DB_DATABASE=:memory: php vendor/bin/pest tests/Feature/NewsFeedTest.php
```

The tests simulate the feeds and AI provider and disable unexpected HTTP calls. Five cases failed on both `main` and a local combination of [PR 20](https://github.com/Kisantra/client-management/pull/20) and [PR 25](https://github.com/Kisantra/client-management/pull/25). All six pass with this change.

| Search responses | Result after the fix |
|---|---|
| Truncated XML, then RSS | The news and brief are saved. |
| HTML with HTTP 200, then RSS | The error page gets one retry and the edition is saved. |
| Unreadable body, then RSS without a channel | Failure after two attempts. Saved news remains available. |
| HTTP 503, then RSS without a channel | Same failure with no third request. |
| Valid RSS with an empty channel | Success on the first attempt, with no draft request. |
| Three queries with a mix of good feeds, invalid content, HTTP 503 and a connection failure | Both good results survive. The remaining query reports its last error. |

## What the team sees

I ran the scheduled command locally with one simulated search and two example stories. The first response ended mid-item. The next response was complete. The screenshots show local pages with synthetic data in Orca.

| Run | Exit | Feed requests | Stories | Briefs | Suggestions | Backlog items |
|---|---:|---:|---:|---:|---:|---:|
| Main | 1 | 1 | 0 | 0 | 0 | 0 |
| Fixed | 0 | 2 | 2 | 1 | 2 | 0 |
| Fixed rerun after taking a suggestion | 0 | 2 | 2 | 1 | 2 | 1 |

| Page | Before | After |
|---|---|---|
| Berita Terbaru | [![No stored stories](before-news.png)](before-news.png) | [![Two stories for the morning](news.png)](news.png) |
| Brief Harian | [![No brief](before-brief.png)](before-brief.png) | [![Two topics and two suggested ideas](brief.png)](brief.png) |

I chose **Jadikan ide** on the first suggestion. The [updated brief](idea.png) shows **Sudah diambil**. MySQL confirmed one linked backlog record with the original source URL. Running the same morning again left one brief and one linked record.

## Verification

| Code under test | MySQL 9.6 | SQLite |
|---|---:|---:|
| This branch | 583 tests, 7,776 assertions | 583 tests, 7,776 assertions |
| This branch with PRs 20 and 25 | 593 tests, 7,831 assertions | 593 tests, 7,831 assertions |

PHP 8.4 passed all 70 focused news and brief tests on this branch and 80 with the other two PRs. Pint, ESLint, Prettier, TypeScript, 15 report tests and the client and SSR builds passed. PHPStan passed for the changed class. The repository-wide run reported the same 381 findings as the base.

After release, check both pages for the next WITA edition and compare with the scheduler output. If the job fails again, check for `Gagal mencari` and the final search error, then check scoring and drafting separately. If the news is already saved and only the brief is missing, `php artisan news:brief` retries the draft for the current WITA date. That command may incur provider charges.

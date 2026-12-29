# Watchpost 24 · Recover the morning news and daily brief

At 06:00 WITA, `news:collect --brief` searches Google News, scores headlines, selects stories for **Berita Terbaru** and drafts **Brief Harian**. Staff can turn each suggestion into a linked record in **Ide Konten**.

Watchpost recorded the scheduler’s exit code 1. The latest event contains no child process output, HTTP status or failing stage. The underlying cause of that production run is still unknown. The example below reproduces a failure on the same command in a controlled environment.

## Why the second request failed

I simulated one feed that replied with HTTP 429 and `Retry-After: 3` until three seconds had elapsed. On `main` at `d391b46`, the second request arrived at 500 ms and was rejected again. The job exited before scoring. Combining [PR 20](https://github.com/Kisantra/client-management/pull/20), [PR 25](https://github.com/Kisantra/client-management/pull/25) and [PR 26](https://github.com/Kisantra/client-management/pull/26) produced the same result.

[GoogleNews](../../app/Support/GoogleNews.php) and [NewsFeedBusy](../../app/Support/NewsFeedBusy.php) now honor a short `Retry-After` on HTTP 429 and 503. An integer delay or a GMT date up to 60 seconds ahead can defer the second attempt. A missing, zero or elapsed delay keeps the usual 500 ms pause. Retrieval and parsing share at most two attempts per query.

If the delay exceeds a minute, is malformed or is still positive after the last attempt, the job defers the remaining queries to the same endpoint. It keeps earlier results and reports which searches it skipped. With no usable picks after a search failure, it leaves stored stories intact, logs the search stage and reason, and exits 1. A valid empty channel on a healthy feed still counts as a successful search.

## How the fixes work together

| Stage | Behavior |
|---|---|
| Search | Retry truncated XML or an HTML error page once. Require an RSS channel. Report the final status or a short connection error without logging the response body or raw network details. |
| Scoring and drafting | [OpenAiNews](../../app/Support/OpenAiNews.php) retries explicit transient failures once. It avoids replaying a timed-out request or retrying invalid credentials, exhausted quota and long throttles. |
| Same-day recovery | [CollectNews](../../app/Console/Commands/CollectNews.php) can finish a [missing brief](../watchpost-24/README.md) from saved WITA picks when a healthy rerun has no new selections. An existing brief and its linked ideas survive a rerun. |

The original commits from the three PRs are included. Review the [additional feed timing and logging change](https://github.com/Kisantra/client-management/commit/b9479ff78b3963d7c53d683de8bf92347b2b8fe5) separately if those PRs have already been reviewed.

## What the team sees

These Orca screenshots show a local, initially empty database with fictional stories. Both the feed and AI responses were simulated. A real account with an older edition would still see that edition during the outage.

| Run | Second feed request | Exit | AI requests | Stories | Briefs | Suggestions | Ideas taken |
|---|---:|---:|---:|---:|---:|---:|---:|
| Main | 0.5 s | 1 | 0 | 0 | 0 | 0 | 0 |
| PRs 20, 25 and 26 together | 0.5 s | 1 | 0 | 0 | 0 | 0 | 0 |
| With the timing fix | 3 s | 0 | 3 | 2 | 1 | 2 | 0 |
| Rerun after choosing the first idea | 3 s | 0 | 2 | 2 | 1 | 2 | 1 |

| Page | Before | After |
|---|---|---|
| Berita Terbaru | [![Empty edition](before-news.png)](before-news.png) | [![Two selected stories](news.png)](news.png) |
| Brief Harian | [![No saved brief](before-brief.png)](before-brief.png) | [![Two topics and suggestions](brief.png)](brief.png) |

After I clicked **Jadikan ide** and reran the command, the [brief still showed Sudah diambil](idea.png). The SQLite record retained the suggestion’s source URL. There was one brief and one linked backlog item.

## Reproduce and verify

Run the following on a local checkout with a test application key and installed dependencies. The [timing tests](../../tests/Feature/NewsThrottleTest.php) simulate elapsed time and block unexpected HTTP calls.

```sh
DB_CONNECTION=sqlite DB_DATABASE=:memory: php -d memory_limit=768M vendor/bin/pest \
  tests/Feature/NewsThrottleTest.php tests/Feature/NewsFeedTest.php \
  tests/Feature/NewsCollectTest.php tests/Feature/NewsBriefTest.php tests/Feature/NewsReviewTest.php
```

With these same 60 checks, 40 passed on upstream main, 52 on the combined PRs, and all 60 with this fix. The 11 new cases cover both header formats, the 60-second limit, an expired date, missing or invalid delays, retained results, request counts and redaction.

The full PHP suite passed on both MySQL 9.6 and SQLite with 604 tests and 7,900 assertions each. Pint, ESLint, Prettier, TypeScript, 15 report tests and the client and SSR builds passed. PHPStan passed on the five changed application files. Its full scan reported the same 381 findings as upstream main.

## After deployment

Check the next 06:00 WITA run against the dates on both pages. For a new failure, check the application log for `news:collect gagal` and its `stage` and `reason`, or `news:brief gagal` and the affected day. If today’s news is already stored and only the draft is missing, `php artisan news:brief` retries drafting for the current WITA date. A real run can incur provider charges.

---
version: 1
slug: "resources-js-pages-dashboard-tsx"
primary_target: "resources/js/pages/dashboard.tsx"
related_targets: ["resources/js/components/dashboard","resources/js/components/app-sidebar.tsx"]
---

## Scope

The authenticated dashboard at `/dashboard` plus the app shell it sits in (sidebar, header, navigable module placeholders). Visitor mode: **Operate** — this is a daily workspace, not a marketing surface.

## Audience and job

The firm's own digital marketing team, 8–20 people, opening the app at the start of the working day. The user wants today's work, team follow-ups, and stalled leads visible first, including on a phone. News and monthly performance come after those priorities.

## What the surface must answer

- What work is scheduled today, who owns it, and how much is left?
- Which follow-ups are overdue or due today, and who should contact the lead?
- Which active leads have spent the longest in their current stage? Show their owners and links to the lead records. Exclude clients and closed leads.
- Where every lead stands across the six confirmed stages, and how many in each stage have stopped moving.
- Which channel actually produces leads per piece of content published.
- Whether the workload is spread or piled on one person.

## Chosen direction

"Lembut", picked by the user from a four-design visual comparison after two concept-led directions were rejected by sight. Light warm-neutral ground, white surfaces, hairline borders, generous radii, soft offset shadows, teal primary with a single anchored gradient tile. The lesson from the rejected rounds is recorded here on purpose: **this surface is judged on how pleasant and legible it is, not on how clever its concept is.**

## Rules this surface holds

- Red means lateness and nothing else. A pipeline bar shows the stalled share as a red segment inside the teal bar, never a fully red bar.
- No figure ships alone. Every number carries the quantity it is measured against (published vs target, assigned vs capacity, leads vs content published).
- Wide content scrolls inside its own container; the page never scrolls sideways.
- Content is dense but never cramped — the density lever the user disliked in earlier rounds is gone.

## Memorable moment

The pipeline row: one glance shows both the size of a stage and the portion of it that has stopped moving, in the same bar.

## Data and navigation

- Use live records for the modules the user can view. Hide empty queues while retaining the counts for each accessible priority.
- The dashboard agenda opens with Tugas saya first and selected. Tim shows the shared agenda. Follow-ups and stalled leads keep their team scope.
- Today's agenda already includes scheduled follow-ups. The three counts describe overlapping groups of work.
- Keep task filters when opening the full list. The follow-up total leads to the queue. The stalled count opens the matching list across all periods and owners.

---
version: 1
slug: "resources-js-pages-dashboard-tsx"
primary_target: "resources/js/pages/dashboard.tsx"
related_targets: ["resources/js/components/dashboard","resources/js/components/app-sidebar.tsx"]
---

## Scope

The authenticated dashboard at `/dashboard` sits inside the shared sidebar and header. Visitor mode is **Operate**.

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

The team asked to reduce blank space. Keep the greeting and creation actions on a compact line when space permits. Group three widgets above the work. Use the teal task widget to show the share completed today. Show overdue and due-today follow-ups as a divided bar with both counts visible on phones. Keep lead shortcuts beside the stalled count. On laptops, stack the panels independently so a longer queue in one column leaves the next panel in the other column within reach. On phones, show the agenda, then the team queue, before reports.

Keep the six pipeline stages visible together. Place the interactive twelve-month lead trend with the monthly figures when there is history. An empty news edition takes a single line on desktop and retains its link.

## Rules this surface holds

- Red means lateness and nothing else. A pipeline bar shows the stalled share as a red segment inside the teal bar, never a fully red bar.
- No figure ships alone. Every number carries the quantity it is measured against (published vs target, assigned vs capacity, leads vs content published).
- Wide content scrolls inside its own container. Keep the page within the viewport.
- Content is dense but never cramped — the density lever the user disliked in earlier rounds is gone.

## Memorable moment

The pipeline row: one glance shows both the size of a stage and the portion of it that has stopped moving, in the same bar.

## Data and navigation

- Use live records for the modules the user can view. Hide empty queues while retaining the counts for each accessible priority.
- The dashboard agenda opens with Tugas saya first and selected. Tim shows the shared agenda. Follow-ups and stalled leads keep their team scope.
- Today's agenda already includes scheduled follow-ups. The three counts describe overlapping groups of work.
- In the lead widget, show separate counts for active leads without a scheduled follow-up and archived leads due for a revisit. Link each nonzero count to its filtered list.
- Keep task filters when opening the full list. The follow-up total leads to the queue. The stalled count opens the matching list across all periods and owners.

## Recovery tim and My Day (phases 2.5.8.1 and 2.5.8.2)

- **Recovery tim** keeps the whole team's queue across all periods. Show overdue revisits, today's revisits and reactivated leads without an open follow-up in one row. Pair the full lead count with the full estimated value above the five highest-priority leads. Keep the owner, value and reason visible in each compact row. Show **Lihat semua** with Reports access.
- In **Agenda kerja**, offer **Recovery lead** with Tasks and Leads access. **Tugas saya** follows lead ownership. **Tim** includes unassigned leads. Show revisits by date and keep reactivated leads in **Hari ini** until someone schedules a follow-up.
- With **Kelola Leads**, open the same dialog from either panel to log contact, set or change a revisit date, or schedule a follow-up. Use a labelled action in the queue and a compact icon with an accessible name in the agenda.
- In **Catat kontak**, use the same result form as Reports so the team can record the outcome and confirm the suggested next step without leaving the dashboard.

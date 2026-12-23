import assert from 'node:assert/strict';
import test from 'node:test';
import { funnelAnalysis } from '../../resources/js/components/report/funnel.ts';
import {
    changesFor,
    monthlyOutlook,
} from '../../resources/js/components/report/insights.ts';
import { recommendationsFor } from '../../resources/js/components/report/recommendations.ts';

const figure = (key, was, value) => ({ key, was, value });
test('step rates use the previous reach and a gap is distinct from a confirmed loss', () => {
    const funnel = funnelAnalysis([
        { count: 20, dropped: null, closed: 1, stalled: 2 },
        { count: 12, dropped: 8, closed: 3, stalled: 2 },
        { count: 3, dropped: 9, closed: 3, stalled: 0 },
        { count: 0, dropped: 3, closed: 0, stalled: 0 },
        { count: 0, dropped: 0, closed: 0, stalled: 0 },
    ]);
    assert.deepEqual(
        funnel.steps.map((step) => step.rate),
        [60, 25, 0, null, null],
    );
    assert.deepEqual(
        funnel.steps.map((step) => step.gap),
        [8, 9, 3, 0, null],
    );
    assert.equal(funnel.largestGap, 9);
    assert.deepEqual(
        funnel.closed.map((stage) => stage.count),
        [12, 3],
    );
    assert.deepEqual(
        funnel.stalled.map((stage) => stage.count),
        [20, 12],
    );
});

test('zero losses and zero overdue leads do not create a false ranking', () => {
    const result = funnelAnalysis([
        { count: 2, dropped: null, closed: 0, stalled: 0 },
    ]);
    assert.deepEqual(result.closed, []);
    assert.deepEqual(result.stalled, []);
    assert.equal(result.largestGap, 0);
});

const series = (target, actual, elapsed = 15, days = 30) => ({
    target: Array(days).fill(target),
    current: Array(elapsed).fill(actual),
});
const outlook = (chart, overrides = {}, today = '2026-09-15') =>
    monthlyOutlook(
        { eligible: true, month: '2026-09', chart, ...overrides },
        today,
    );

test('growing lead volume and decreasing conversion flag the rate first, in points', () => {
    const changes = changesFor([
        figure('leads', 20, 30),
        figure('signed', 4, 3),
        figure('conversion', 20, 10),
        figure('value', 100, 100),
    ]);
    assert.deepEqual(
        changes.map((c) => c.key),
        ['conversion', 'signed', 'leads'],
    );
    assert.equal(changes[0].difference, -10);
    assert.equal(changes[0].percent, null);
    assert.equal(changes[2].percent, 50);
});

test('late content is adverse, planning and queue size are neutral', () => {
    const changes = changesFor([
        figure('planned', 10, 15),
        figure('published', 5, 8),
        figure('upcoming', 2, 0),
        figure('late', 0, 3),
    ]);
    assert.deepEqual(
        changes.map((c) => c.impact),
        [-1, 1, 0, 0],
    );
    assert.equal(changes[0].percent, null);
    assert.equal(changesFor([figure('late', 5, 1)])[0].impact, 1);
});

test('no invented trends for stable results and missing denominators', () => {
    assert.deepEqual(
        changesFor([
            figure('leads', 0, 0),
            figure('conversion', null, 30),
            figure('conversion', 0, null),
        ]),
        [],
    );
    assert.equal(
        changesFor([figure('conversion', 15.11, 15.1)])[0].difference,
        -0.01,
    );
});

test('forecasts use the final cumulative observation and monthly goal, never sums of cumulative values', () => {
    const leads = series(60, 30);
    leads.current[0] = 1;
    leads.target[0] = 2;
    const result = outlook({
        leads,
        signed: series(10, 3),
        conversion: series(15, 10),
        value: series(50_000_000, 37_500_000),
    });
    assert.equal(result.elapsed, 15);
    assert.deepEqual(
        result.rows.map(({ key, projected, target }) => [
            key,
            projected,
            target,
        ]),
        [
            ['leads', 60, 60],
            ['signed', 6, 10],
            ['conversion', 10, 15],
            ['value', 75_000_000, 50_000_000],
        ],
    );
    assert.equal(result.below, 2);
});

test('forecast counts are whole, rate projections hold steady and null rates are not zero', () => {
    const result = outlook({
        published: series(50, 12, 9),
        on_time: series(95, 96.67, 9),
    });
    assert.deepEqual(
        result.rows.map((r) => r.projected),
        [40, 96.67],
    );
    const missing = outlook({
        leads: series(30, 0),
        conversion: series(15, null),
    });
    assert.equal(missing.rows[0].projected, 0);
    assert.equal(missing.rows[1].projected, null);
    assert.equal(missing.below, 1);
});

test('the calendar and cut-off come from the chart, including leap years and selected partial ranges', () => {
    const leap = outlook(
        { leads: series(30, 5, 10, 29) },
        { month: '2024-02' },
        '2024-02-20',
    );
    assert.equal(leap.rows[0].projected, 15);
    assert.equal(leap.elapsed, 10);
    assert.equal(outlook({ leads: series(10, 9, 3) }).rows[0].projected, 90);
    assert.equal(outlook({ leads: series(10, 9, 2) }).rows[0].projected, null);
});

test('no projection without targets, ineligible ranges, other months or after the last day', () => {
    const chart = { leads: series(50, 20) };
    assert.equal(outlook([]), null);
    assert.equal(outlook(chart, { eligible: false }), null);
    assert.equal(outlook(chart, { month: '2026-08' }), null);
    assert.equal(outlook(chart, { month: '2026-10' }), null);
    assert.equal(outlook({ leads: series(50, 0, 0) }), null);
    assert.equal(
        outlook({ leads: series(50, 20, 30) }, {}, '2026-09-30'),
        null,
    );
});

const today = '2026-09-15';
const actions = (context = {}) =>
    recommendationsFor({
        today,
        end: today,
        figures: [],
        dueToday: 0,
        outlook: null,
        ...context,
    });
const instagram = {
    key: 'instagram',
    label: 'Instagram',
    clients: 0,
    previousLeads: 8,
    leads: 12,
    previousConversion: 25,
    conversion: 16.67,
};
const contact = {
    key: 'kontak',
    label: 'Kontak',
    stalled: 6,
    active: 10,
    closed: 0,
    threshold: 7,
};
const proposal = {
    key: 'proposal',
    label: 'Proposal',
    stalled: 0,
    active: 3,
    closed: 4,
    threshold: 21,
};
const conversion = {
    ...figure('conversion', 25, 16.67),
    cohorts: [
        { leads: 8, converted: 2 },
        { leads: 12, converted: 2 },
    ],
};

test('prioritizes stalled work, a specific falling channel and an at-risk outcome, capped at three', () => {
    const items = actions({
        funnel: funnelAnalysis([contact, proposal]),
        sources: [instagram],
        figures: [conversion],
        outlook: outlook({
            leads: series(40, 12),
            signed: series(8, 2),
            conversion: series(30, 16.67),
        }),
    });
    assert.deepEqual(
        items.map((item) => item.destination),
        [
            { metrik: 'leads', tahap: 'kontak', jalur: 'mandek' },
            { metrik: 'conversion', channel: 'instagram', hasil: 'belum' },
            { metrik: 'leads', tahap: 'proposal', jalur: 'aktif' },
        ],
    );
    assert.match(items[0].reason, /7 hari/);
    assert.match(items[1].reason, /8 ke 12.*25% ke 16,67%/);
    assert.deepEqual(items[2].reason, {
        key: 'signed',
        projected: 4,
        target: 8,
    });
});

test('ranks by conversion drop, then volume, without reordering the source chart or counting active clients', () => {
    const sources = Object.freeze([
        instagram,
        { ...instagram, key: 'web', leads: 20, clients: 6, conversion: 10 },
        { ...instagram, key: 'tiktok', leads: 15, conversion: 10 },
    ]);
    assert.equal(actions({ sources })[0].destination.channel, 'web');
    assert.deepEqual(
        sources.map((source) => source.key),
        ['instagram', 'web', 'tiktok'],
    );

    for (const change of [
        { previousLeads: 4 },
        { previousConversion: null },
        { conversion: null },
        { conversion: 25 },
        { conversion: 50 },
        { leads: 8 },
    ]) {
        assert.deepEqual(
            actions({ sources: [{ ...instagram, ...change }] }),
            [],
        );
    }
});

test('falls back to the full cohort once, and skips comparisons against unfinished periods', () => {
    const context = {
        figures: [conversion],
        outlook: outlook({ conversion: series(30, 16.67) }),
    };
    const items = actions(context);
    assert.equal(items.length, 1);
    assert.deepEqual(items[0].destination, {
        metrik: 'conversion',
        hasil: 'belum',
    });
    assert.match(items[0].title, /10 lead/);
    assert.deepEqual(
        actions({
            figures: [conversion],
            sources: [instagram],
            end: '2026-09-30',
        }),
        [],
    );
    assert.deepEqual(
        actions({
            figures: [
                { ...conversion, cohorts: [{ leads: 4 }, { leads: 12 }] },
            ],
        }),
        [],
    );
});

test('closed leads are for analysis only and stalled proposals do not generate duplicate follow-ups', () => {
    const funnel = funnelAnalysis([proposal]);
    assert.deepEqual(actions({ funnel })[0].destination, {
        metrik: 'leads',
        tahap: 'proposal',
        jalur: 'berhenti',
    });
    const items = actions({
        funnel: funnelAnalysis([{ ...proposal, stalled: 3, closed: 0 }]),
        outlook: outlook({ signed: series(8, 2) }),
    });
    assert.deepEqual(
        items.map((item) => item.destination),
        [{ metrik: 'leads', tahap: 'proposal', jalur: 'mandek' }, 'signed'],
    );
});

test('stable overdue work takes priority over today’s schedule, followed by the target chart', () => {
    const items = actions({
        figures: [figure('late', 4, 4), figure('upcoming', 5, 8)],
        dueToday: 2,
        outlook: outlook({
            published: series(30, 12),
            on_time: series(95, 70),
        }),
    });
    assert.deepEqual(
        items.map((item) => item.destination),
        [
            { metrik: 'late' },
            { metrik: 'upcoming', awal: today, akhir: today },
            'published',
        ],
    );
    assert.deepEqual(items[2].reason, {
        key: 'published',
        projected: 24,
        target: 30,
    });
    assert.equal(
        actions({ outlook: outlook({ on_time: series(95, 80) }) })[0]
            .destination,
        'on_time',
    );
    assert.deepEqual(actions({ figures: [figure('upcoming', 5, 8)] }), []);
});

test('no filler on healthy reports or stale forecasts, falling output opens the previous period', () => {
    assert.deepEqual(actions(), []);
    assert.deepEqual(
        actions({ outlook: outlook({ leads: series(20, 11) }) }),
        [],
    );
    assert.deepEqual(
        actions({ outlook: outlook({ leads: series(20, 0, 2) }) }),
        [],
    );
    assert.deepEqual(
        actions({
            outlook: outlook({ leads: series(20, 1) }),
            end: '2026-09-14',
        }),
        [],
    );

    for (const key of ['leads', 'published']) {
        assert.deepEqual(
            actions({ figures: [figure(key, 11, 8)] })[0].destination,
            { metrik: key, geser: '-1' },
        );
    }
});

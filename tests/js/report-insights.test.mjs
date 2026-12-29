import assert from 'node:assert/strict';
import test from 'node:test';
import {
    channelChange,
    compareChannels,
} from '../../resources/js/components/report/channel-comparison.ts';
import { funnelAnalysis } from '../../resources/js/components/report/funnel.ts';
import {
    changesFor,
    monthlyOutlook,
} from '../../resources/js/components/report/insights.ts';
import {
    rankLosses,
    rankLossGroups,
    revisitTiming,
} from '../../resources/js/components/report/loss-comparison.ts';
import { recommendationsFor } from '../../resources/js/components/report/recommendations.ts';
import {
    rankRecoveryGroups,
    recoveryFunnel,
    recoveryInsights,
    recoveryTimeline,
} from '../../resources/js/components/report/recovery-comparison.ts';
import { rankRecoveryOwners } from '../../resources/js/components/report/recovery-owner-comparison.ts';

import { compareTeam } from '../../resources/js/components/report/team-comparison.ts';

test('recovery owners retain independent appointment, contact and closure samples across periods', () => {
    const current = {
        due: 5,
        onTime: 3,
        pending: 1,
        rate: 60,
        attempts: 4,
        answered: 3,
        responseRate: 75,
    };
    const missed = {
        due: 2,
        onTime: 0,
        pending: 2,
        rate: 0,
        attempts: 0,
        answered: 0,
        responseRate: null,
    };
    const work = [
        { name: 'Bayu', current, previous: null },
        { name: 'Ayu', current: null, previous: current },
        { name: 'Belum ada PJ', current: missed, previous: null },
    ];
    const cohort = { count: 6, signed: 3, rate: 50 };
    const leads = [
        { name: 'Citra', current: cohort, previous: null },
        {
            name: 'Bayu',
            current: { count: 2, signed: 0, rate: 0 },
            previous: cohort,
        },
    ];
    const rows = rankRecoveryOwners(work, leads, 'pending');
    assert.deepEqual(
        rows.map((row) => row.name),
        ['Belum ada PJ', 'Bayu', 'Citra', 'Ayu'],
    );
    assert.equal(rows[0].current.response, null);
    assert.equal(rows[0].current.compliance.rate, 0);
    assert.deepEqual(rows[1].current.response, {
        count: 3,
        total: 4,
        rate: 75,
    });
    assert.deepEqual(rows[1].current.conversion, {
        count: 0,
        total: 2,
        rate: 0,
    });
    assert.equal(rows[1].previous.conversion.rate, 50);
    assert.equal(rows[2].current.compliance, null);
    assert.equal(rows[3].previous.response.rate, 75);
    assert.equal(
        rankRecoveryOwners(work, leads, 'conversion')[0].name,
        'Citra',
    );
    assert.equal(rankRecoveryOwners(work, leads, 'response')[0].name, 'Bayu');
    assert.equal(rankRecoveryOwners(work, leads, 'compliance')[0].name, 'Bayu');
});

test('recovery owner ties prefer a larger base and retain zero responses before missing activity', () => {
    const work = [2, 0, 7].map((n) => ({
        name: String(n),
        previous: null,
        current: {
            due: 0,
            onTime: 0,
            rate: null,
            pending: 0,
            attempts: n,
            answered: 0,
            responseRate: n ? 0 : null,
        },
    }));
    assert.deepEqual(
        rankRecoveryOwners(work, [], 'response').map((row) => row.name),
        ['7', '2', '0'],
    );
    assert.deepEqual(rankRecoveryOwners([], [], 'conversion'), []);
});

test('team rates use total volumes and keep zero results distinct from absent samples', () => {
    const small = { total: 1, done: 1, rate: 100, overdue: 0 };
    const large = { total: 5, done: 0, rate: 0, overdue: 3 };
    const { ranked, overall } = compareTeam([
        { name: 'Andi', current: null, previous: small },
        { name: 'Bayu', current: large, previous: null },
        { name: 'Sari', current: small, previous: null },
    ]);
    assert.deepEqual(
        ranked.map((row) => row.name),
        ['Sari', 'Bayu', 'Andi'],
    );
    assert.deepEqual(overall.current, {
        total: 6,
        done: 1,
        overdue: 3,
        rate: 16.67,
    });
    assert.deepEqual(overall.previous, small);
    assert.equal(compareTeam([]).overall.current, null);
});

const figure = (key, was, value) => ({ key, was, value });
test('channel comparisons sort by the selected measure, keep zero days and include prior-only channels', () => {
    const sample = (conversion, median, value, converted) => ({
        conversion,
        median,
        value,
        converted,
        leads: 10,
    });
    const rows = [
        { key: 'a', current: sample(40, 0, 20, 4), previous: null },
        {
            key: 'b',
            current: sample(70, 3, 30, 7),
            previous: sample(50, 4.5, 80, 5),
        },
        { key: 'c', current: null, previous: sample(10, 12, 5, 1) },
        {
            key: 'd',
            current: sample(0, null, 0, 0),
            previous: sample(10, 1, 5, 1),
        },
        {
            key: 'e',
            current: sample(20, 5, 45, 2),
            previous: sample(30, 1, 5, 3),
        },
    ];
    const ranked = (key) =>
        compareChannels(rows, key).ranked.map((row) => row.key);
    assert.deepEqual(ranked('conversion'), ['b', 'a', 'e', 'd', 'c']);
    assert.deepEqual(ranked('median'), ['a', 'b', 'e', 'd', 'c']);
    assert.deepEqual(ranked('value'), ['e', 'b', 'a', 'd', 'c']);
    assert.equal(compareChannels(rows, 'conversion').longest, 100);
    assert.equal(compareChannels(rows, 'median').longest, 12);
    assert.equal(compareChannels(rows, 'value').longest, 80);
    assert.equal(channelChange(rows[0], 'conversion'), null);
    assert.equal(channelChange(rows[3], 'median'), null);
    assert.deepEqual(channelChange(rows[1], 'median'), {
        difference: -1.5,
        improved: true,
        small: false,
    });
    assert.deepEqual(channelChange(rows[4], 'value'), {
        difference: 40,
        improved: true,
        small: true,
    });
    assert.deepEqual(channelChange(rows[3], 'conversion'), {
        difference: -10,
        improved: false,
        small: false,
    });
});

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

test('loss bars switch between number and value, using each period’s own lost total', () => {
    const data = {
        current: { leads: 40, count: 12, value: 60 },
        previous: { leads: 32, count: 8, value: 48 },
        reasons: [
            {
                label: 'Hilang kontak',
                current: { count: 6, value: 12 },
                previous: { count: 2, value: 6 },
            },
            {
                label: 'Ditolak',
                current: { count: 4, value: 40 },
                previous: { count: 4, value: 24 },
            },
            {
                label: 'Belum butuh sekarang',
                current: { count: 2, value: 8 },
                previous: { count: 2, value: 18 },
            },
        ],
    };
    const counts = rankLosses(data, 'count');
    assert.equal(counts[0].label, 'Hilang kontak');
    assert.equal(counts[0].currentShare, 50);
    assert.equal(counts[0].previousShare, 25);
    const values = rankLosses(data, 'value');
    assert.equal(values[0].label, 'Ditolak');
    assert.equal(values[0].currentShare.toFixed(2), '66.67');
    assert.equal(values[0].previousShare, 50);
    data.current.value = 0;
    data.reasons.forEach((row) => (row.current.value = 0));
    assert.equal(rankLosses(data, 'value')[0].currentShare, null);
    assert.equal(rankLosses(data, 'count')[0].currentShare, 50);
});

test('loss group rankings distinguish volume, rate, zero and no observation', () => {
    const sample = (count, leads) => ({
        count,
        leads,
        rate: (100 * count) / leads,
    });
    const rows = [
        { label: 'Past', current: null, previous: sample(12, 20) },
        { label: 'B', current: sample(4, 8), previous: null },
        { label: 'None', current: sample(0, 7), previous: null },
        { label: 'Small', current: sample(1, 2), previous: null },
        { label: 'A', current: sample(5, 20), previous: sample(6, 10) },
    ];
    const volume = rankLossGroups(rows, 'count');
    const rate = rankLossGroups(rows, 'rate');
    assert.equal(volume.scale, 12);
    assert.equal(rate.scale, 100);
    assert.deepEqual(
        volume.ranked.map((row) => row.label),
        ['A', 'B', 'Small', 'None', 'Past'],
    );
    assert.deepEqual(
        rate.ranked.map((row) => row.label),
        ['B', 'Small', 'A', 'None', 'Past'],
    );
    assert.equal(rows[0].label, 'Past');
});

test('revisit timing uses calendar days across year and leap-day boundaries', () => {
    assert.equal(revisitTiming(null, '2026-12-31'), 'Tanpa jadwal');
    assert.equal(revisitTiming('2026-12-31', '2026-12-31'), 'Hari ini');
    assert.equal(revisitTiming('2027-01-01', '2026-12-31'), 'Besok');
    assert.equal(revisitTiming('2026-12-30', '2027-01-01'), 'Lewat 2 hari');
    assert.equal(revisitTiming('2028-03-01', '2028-02-28'), '2 hari lagi');
});

test('recovery funnel uses unique engaged leads, compares shares and partitions the rest', () => {
    const current = { count: 8, contacted: 4, reopened: 3, signed: 2 };
    const previous = { count: 4, contacted: 2, reopened: 1, signed: 0 };
    const { stages, gaps } = recoveryFunnel({
        current,
        previous,
        engaged: { current: 5, previous: 2 },
    });
    assert.deepEqual(
        stages.map((row) => row.current.share),
        [100, 62.5, 37.5, 25],
    );
    assert.deepEqual(
        stages.map((row) => row.previous.share),
        [100, 50, 25, 0],
    );
    assert.deepEqual(gaps, [
        { filter: 'belum-ditindaklanjuti', count: 3 },
        { filter: 'belum-aktif', count: 2 },
        { filter: 'belum-berhasil', count: 1 },
    ]);
    const missing = recoveryFunnel({
        current: { count: 0, contacted: 0, reopened: 0, signed: 0 },
        previous,
        engaged: { current: 0, previous: 2 },
    });
    assert.ok(missing.stages.every((row) => row.current.share === null));
    assert.deepEqual(missing.gaps, []);
});

test('recovery owners compare the selected measure and retain previous-only PJ after zeros', () => {
    const owners = [
        { name: 'A', current: null, previous: { count: 9, signed: 7 } },
        { name: 'B', current: { count: 1, signed: 1, rate: 100, value: 150 } },
        { name: 'C', current: { count: 6, signed: 3, rate: 50, value: 120 } },
        { name: 'D', current: { count: 2, signed: 1, rate: 50, value: 300 } },
        { name: 'E', current: { count: 1, signed: 0, rate: 0, value: 0 } },
    ];
    const names = (order) =>
        rankRecoveryGroups(owners, order)
            .map((row) => row.name)
            .join('');
    assert.equal(names('signed'), 'CDBEA');
    assert.equal(names('rate'), 'BCDEA');
    assert.equal(names('value'), 'DBCEA');
    assert.equal(owners[0].name, 'A');
});

test('recovery timeline keeps paired denominators, partial observations and same-day durations', () => {
    const timing = (days, rate) => ({
        medians: {
            kontak: { count: 1, median: 0 },
            aktif: { count: 0, median: null },
            berhasil: { count: 2, median: days },
        },
        horizons: [
            { days: 7, rate },
            { days: 14, rate: null },
        ],
    });
    const result = recoveryTimeline({
        timing: { current: timing(3, 0), previous: timing(8.5, 25) },
    });
    assert.equal(result.scale, 8.5);
    assert.equal(result.medians[0].current.median, 0);
    assert.equal(result.medians[1].current.median, null);
    assert.equal(result.horizons[0].current.rate, 0);
    assert.equal(result.horizons[0].previous.rate, 25);
    assert.equal(result.horizons[1].current.rate, null);
    assert.equal(
        recoveryTimeline({
            timing: { current: timing(0, null), previous: timing(0, null) },
        }).scale,
        1,
    );
});

test('recovery channels retain original keys when sorting by rate, volume or value', () => {
    const channels = [
        {
            key: 'web',
            name: 'Web/SEO',
            current: { count: 10, signed: 4, rate: 40, value: 250 },
        },
        {
            key: 'instagram',
            name: 'Instagram',
            current: { count: 4, signed: 3, rate: 75, value: 100 },
        },
        {
            key: 'tiktok',
            name: 'TikTok',
            current: null,
            previous: { count: 8, signed: 5, rate: 62.5, value: 750 },
        },
    ];
    assert.equal(rankRecoveryGroups(channels, 'rate')[0].key, 'instagram');
    assert.equal(rankRecoveryGroups(channels, 'signed')[0].key, 'web');
    assert.equal(rankRecoveryGroups(channels, 'value')[2].key, 'tiktok');
});

test('recovery insights compare successive stages, rank setbacks before gains, and open the exact affected leads', () => {
    const data = {
        current: { count: 20, reopened: 6, signed: 3 },
        previous: { count: 20, reopened: 12, signed: 4 },
        engaged: { current: 12, previous: 16 },
    };
    const rows = recoveryInsights(data, 'funnel');
    assert.deepEqual(
        rows.map(({ change }) => change),
        [-25, -20, 16.67],
    );
    assert.deepEqual(rows[0].current, { value: 50, count: 12, reached: 6 });
    assert.deepEqual(rows[0].previous, { value: 75, count: 16, reached: 12 });
    assert.deepEqual(rows[0].target, ['belum-aktif', 'current']);
    assert.match(rows[0].action, /6 lead belum aktif/);
    assert.deepEqual(rows[1].target, ['belum-ditindaklanjuti', 'current']);
    assert.match(rows[1].action, /8 lead/);
    assert.equal(rows[2].improved, true);
    assert.deepEqual(rows[2].target, ['berhasil', 'current']);
    const inverse = recoveryInsights(
        {
            current: data.previous,
            previous: data.current,
            engaged: { current: 16, previous: 12 },
        },
        'funnel',
    );
    assert.deepEqual(inverse[0].target, ['belum-berhasil', 'current']);
    assert.deepEqual(inverse[1].target, ['aktif', 'current']);
    assert.deepEqual(inverse[2].target, ['ditindaklanjuti', 'current']);
});

test('recovery comparisons require five observations on both sides of each step and ignore unchanged rates', () => {
    const current = { count: 5, reopened: 1, signed: 1 };
    const previous = { count: 10, reopened: 5, signed: 2 };
    const run = (now, before) =>
        recoveryInsights(
            { current, previous, engaged: { current: now, previous: before } },
            'funnel',
        );
    assert.deepEqual(run(4, 8), []);
    assert.deepEqual(run(2, 4), []);
    assert.equal(run(5, 10).length, 1);
    assert.equal(run(5, 10)[0].change, -30);
    assert.equal(run(5, 5).length, 2);
    const none = { count: 0, reopened: 0, signed: 0 };
    assert.deepEqual(
        recoveryInsights(
            { current: none, previous, engaged: { current: 0, previous: 8 } },
            'funnel',
        ),
        [],
    );
    assert.deepEqual(
        recoveryInsights(
            { current, previous: none, engaged: { current: 4, previous: 0 } },
            'funnel',
        ),
        [],
    );
});

test('median duration uses the lead count per milestone and shorter is better even for zero days', () => {
    const sample = (median, count = 5) => ({ median, count });
    const data = {
        timing: {
            current: {
                medians: {
                    kontak: sample(0),
                    aktif: sample(8.5),
                    berhasil: sample(35, 4),
                },
            },
            previous: {
                medians: {
                    kontak: sample(3),
                    aktif: sample(8),
                    berhasil: sample(2),
                },
            },
        },
    };
    const results = () => recoveryInsights(data, 'timing');
    assert.deepEqual(
        results().map(({ change, improved }) => [change, improved]),
        [
            [0.5, false],
            [-3, true],
        ],
    );
    assert.deepEqual(results()[0].target, [
        'aktif',
        'current',
        { durasi_pemulihan: '1' },
    ]);
    data.timing.previous.medians.aktif = sample(null, 0);
    assert.equal(results().length, 1);
});

test('channel and original PJ recommendations keep filter keys, exclude tiny samples, and cap ranked results', () => {
    const group = (key, count, signed, before) => ({
        name: key.toUpperCase(),
        key,
        current: { count, signed },
        previous: { count: 10, signed: before },
    });
    const channels = [
        group('web', 10, 3, 1),
        group('email', 5, 0, 2),
        group('instagram', 10, 1, 3),
        group('wa', 4, 0, 10),
        group('linkedin', 10, 2, 1),
        group('stable', 10, 1, 1),
        { name: 'new', current: { count: 20, signed: 20 }, previous: null },
    ];
    const results = recoveryInsights({ channels }, 'channel');
    assert.equal(results.length, 3);
    assert.deepEqual(
        results.map((row) => row.target),
        [
            ['peluang', 'current', { channel: 'instagram' }],
            ['peluang', 'current', { channel: 'email' }],
            ['berhasil', 'current', { channel: 'web' }],
        ],
    );
    assert.equal(results[1].current.value, 0);
    const owners = channels.map(({ name, current, previous }) => ({
        name,
        current,
        previous,
    }));
    assert.deepEqual(recoveryInsights({ owners }, 'owner')[0].target, [
        'peluang',
        'current',
        { pj_pemulihan: 'INSTAGRAM' },
    ]);
    assert.deepEqual(
        recoveryInsights(
            { channels: [channels[3], channels[5], channels[6]] },
            'channel',
        ),
        [],
    );
});

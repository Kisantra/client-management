<?php

namespace App\Http\Controllers;

use App\Support\DayAgenda;
use App\Support\LeadsReport;
use App\Support\Pipeline;
use App\Support\Report;
use App\Support\ReportDetails;
use App\Support\ReportLosses;
use App\Support\ReportLossGroups;
use App\Support\ReportMetrics;
use App\Support\ReportRecovery;
use App\Support\ReportRecoveryActivity;
use App\Support\ReportRecoveryPerformance;
use App\Support\ReportRecoveryPriority;
use App\Support\ReportRecoveryTiming;
use App\Support\ReportTargets;
use App\Support\ReportTiming;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * The month, or the week, written up.
 *
 * Two shapes of the same reading. The page is for a person — figures beside
 * the period before them, so a number can be judged rather than merely read —
 * and it prints, because the thing anybody is actually asked for is a PDF and
 * the browser already makes one. The CSV is for a spreadsheet, and carries the
 * rows the tables were summed from rather than the sums themselves: a report
 * you cannot check is a report somebody has to redo by hand.
 *
 * No PDF library is installed and none is needed. A print stylesheet turns the
 * page itself into the document, which also means the printed page and the
 * page on screen can never drift apart.
 */
class ReportController extends Controller
{
    public function __invoke(Request $request): Response
    {
        $report = $this->asked($request);

        $content = $request->query('jenis') === 'konten';
        $metrics = ReportMetrics::forPeriod($report, $content);

        return Inertia::render('report', [
            'kind' => $content ? 'konten' : 'leads',
            'today' => DayAgenda::today()->toDateString(),
            'period' => $report->toArray(),
            'contributions' => $report->contentContributions(),
            'targets' => ReportTargets::forReport($report, $content, $metrics['trend']),
            'previous' => $report->previous()->toArray(),
            /* Each step is the query that opens the neighbouring period, so a
               custom range steps by its own length with no special case on
               the page. */
            'steps' => [
                'back' => $report->shifted(-1)->query(),
                /* Null at the newest period there is: a report of a month that
                   has not started counts nothing and reads as a fault. */
                'forward' => $report->isOpen()
                    ? null
                    : $report->shifted(1)->query(),
            ],
            ...$metrics,
            ...($content ? [
                'channels' => $report->byChannel(),
                'owners' => $report->byOwner(),
                'top' => $report->topContent(),
                'patterns' => $report->patterns(),
            ] : [
                'sources' => $report->leadSources(),
                'timing' => ReportTiming::forPeriod($report),
                ...LeadsReport::between($report->start->toImmutable(), $report->end->toImmutable())->breakdown(),
            ]),
            'generatedAt' => Report::shortDate(DayAgenda::today()),
        ]);
    }

    public function updateTargets(Request $request): RedirectResponse
    {
        $count = ['present', 'nullable', 'integer', 'between:1,999999999'];
        $percentage = ['present', 'nullable', 'numeric', 'decimal:0,2', 'between:0.01,100'];
        $data = $request->validate([
            'month' => ['required', 'date_format:Y-m', 'regex:/^[1-9][0-9]{3}-[0-9]{2}$/'],
            'revision' => ['required', 'integer', 'min:0'],
            'leads' => $count,
            'signed' => $count,
            'conversion' => $percentage,
            'value' => ['present', 'nullable', 'integer', 'between:1,999999999999999'],
            'published' => $count,
            'on_time' => $percentage,
        ], [
            'month.*' => 'Pilih bulan dan tahun yang valid.',
            'value.between' => 'Masukkan nilai antara Rp 1 dan Rp 999.999.999.999.999.',
            'conversion.*' => 'Masukkan 0,01 sampai 100 dengan maksimal dua desimal.',
            'on_time.*' => 'Masukkan 0,01 sampai 100 dengan maksimal dua desimal.',
            '*.integer' => 'Masukkan bilangan bulat.',
            '*.between' => 'Masukkan angka antara 1 dan 999.999.999.',
        ]);

        ReportTargets::save($data, $request->user()->id);
        $month = Report::make(Report::MONTHLY, $data['month'].'-01');
        $this->toast('Target '.$month->label().' disimpan.');

        return back();
    }

    public function details(Request $request): JsonResponse
    {
        $details = $this->detailQuery($request, $request->query('jenis') === 'konten');

        return response()->json($details->page())->header('Cache-Control', 'private, no-store');
    }

    private function detailQuery(Request $request, bool $content): ReportDetails
    {
        $activityRules = [
            $content || $request->query('metrik') !== 'leads' ? 'prohibited' : 'sometimes',
            'string', 'prohibits:prioritas,pemulihan,alasan,kembali,tindak_lanjut,durasi,awal,akhir,tahap,jalur,aktif,berhenti,hasil',
        ];
        $filters = $request->validate([
            'jenis' => ['sometimes', $content ? 'in:konten' : 'in:leads'],
            'metrik' => ['required', 'string', Rule::in(ReportMetrics::keys($content))],
            'geser' => ['sometimes', 'integer', 'between:-5,0'],
            'awal' => ['required_with:akhir', 'date_format:Y-m-d'],
            'akhir' => ['required_with:awal', 'date_format:Y-m-d', 'after_or_equal:awal'],
            'channel' => ['sometimes', 'string', 'max:100'],
            'pj' => ['sometimes', 'string', 'max:255'],
            'layanan' => [$content ? 'prohibited' : 'sometimes', 'string', 'max:255'],
            'hasil' => [$content ? 'prohibited' : 'sometimes', 'in:semua,berhasil,belum'],
            'performa_channel' => [
                $content || $request->query('metrik') !== 'conversion' ? 'prohibited' : 'sometimes',
                'string', 'in:1', 'prohibits:kohor,asal_konten,awal,akhir,tahap,jalur,aktif,berhenti',
            ],
            'performa_pj' => [
                $content || $request->query('metrik') !== 'conversion' ? 'prohibited' : 'sometimes',
                'string', 'in:1', 'prohibits:performa_channel,kohor,asal_konten,awal,akhir,tahap,jalur,aktif,berhenti',
            ],
            'alasan' => [
                $content || $request->query('metrik') !== 'leads' ? 'prohibited' : 'sometimes',
                'string', Rule::in(['semua', ...array_keys(ReportLosses::labels())]),
                'prohibits:tindak_lanjut,durasi,awal,akhir,tahap,jalur,aktif,berhenti,hasil',
            ],
            'hasil_kontak' => [
                ...$activityRules, 'prohibits:kepatuhan', Rule::in(['semua', ...array_keys(ReportRecoveryActivity::outcomes())]),
            ],
            'kepatuhan' => [...$activityRules, Rule::in(['semua', ...array_keys(ReportRecoveryActivity::COMPLIANCE)])],
            'pj_aktivitas' => [
                'sometimes', 'required', 'string', 'max:255',
                'prohibits:pj,pj_pemulihan,hari_pemulihan,durasi_pemulihan',
                Rule::prohibitedIf(! $request->filled('kepatuhan') && ! $request->filled('hasil_kontak')
                    && $request->query('pemulihan') !== 'peluang'),
            ],
            'prioritas' => [
                $content || $request->query('metrik') !== 'leads' ? 'prohibited' : 'sometimes',
                'string', Rule::in(['semua', ...array_keys(ReportRecoveryPriority::LABELS)]),
                'prohibits:geser,alasan,kembali,pemulihan,tindak_lanjut,durasi,awal,akhir,tahap,jalur,aktif,berhenti,hasil',
            ],
            'cakupan_prioritas' => ['sometimes', 'in:periode', Rule::prohibitedIf(! $request->filled('prioritas'))],
            'urut_prioritas' => ['sometimes', 'in:nilai', Rule::prohibitedIf(! $request->filled('prioritas'))],
            'pj_pemulihan' => [
                'sometimes', 'required', 'string', 'max:255', 'prohibits:pj',
                Rule::prohibitedIf(! $request->filled('pemulihan')),
            ],
            'durasi_pemulihan' => [
                'sometimes', 'required', 'string', 'in:1', 'prohibits:pj_pemulihan',
                Rule::prohibitedIf(! in_array($request->query('pemulihan'), array_keys(ReportRecoveryTiming::MILESTONES), true)),
            ],
            'hari_pemulihan' => [
                'sometimes', 'required', 'string', Rule::in(ReportTiming::HORIZONS), 'prohibits:pj_pemulihan',
                Rule::prohibitedIf($request->query('pemulihan') !== 'peluang'),
            ],
            'pemulihan' => [
                $content || $request->query('metrik') !== 'leads' ? 'prohibited' : 'sometimes',
                'string', Rule::in(ReportRecoveryPerformance::FILTERS),
                'prohibits:alasan,kembali,kelompok,titik,tindak_lanjut,durasi,awal,akhir,tahap,jalur,aktif,berhenti',
                Rule::prohibitedIf($request->has('hasil') && ! $request->filled('hari_pemulihan')),
            ],
            'kembali' => [
                'sometimes', 'required', 'string', Rule::in(['semua', ...array_keys(ReportRecovery::LABELS)]),
                'prohibited_unless:alasan,belum_butuh',
            ],
            'titik' => [
                'required_with:kelompok', 'string', Rule::in(ReportLossGroups::DIMENSIONS),
                'prohibited_unless:alasan,semua',
            ],
            'kelompok' => [
                'required_with:titik', 'string', 'max:255', 'prohibited_unless:alasan,semua',
            ],
            'tindak_lanjut' => [
                $content || $request->query('metrik') !== 'leads' ? 'prohibited' : 'sometimes',
                'string', 'in:semua,selesai,belum,terlambat', 'prohibits:durasi,awal,akhir,tahap,jalur,aktif,berhenti,hasil',
            ],
            'kohor' => [
                $content || $request->query('metrik') !== 'conversion' ? 'prohibited' : 'sometimes',
                'string', Rule::in(ReportTiming::HORIZONS),
                'prohibits:asal_konten,awal,akhir,tahap,jalur,aktif,berhenti',
            ],
            'durasi' => [
                $content || $request->query('metrik') !== 'leads' ? 'prohibited' : 'sometimes',
                'string', Rule::in(array_keys(ReportTiming::measures())),
                'prohibits:awal,akhir,tahap,jalur,aktif,berhenti,hasil',
            ],
            'asal_konten' => $content || $request->query('metrik') !== 'conversion'
                ? ['prohibited']
                : ['sometimes', 'required', 'string', 'regex:/^(tanpa|[1-9][0-9]{0,17})$/D'],
            'tahap' => [
                $content ? 'prohibited' : 'required_with:jalur', 'string',
                Rule::in($request->query('jalur') === 'belum' ? array_slice(Pipeline::keys(), 0, -1) : Pipeline::keys()),
            ],
            'jalur' => [
                $content || $request->query('metrik') !== 'leads' ? 'prohibited' : 'sometimes',
                'string', 'in:belum,aktif,mandek,berhenti', 'prohibits:aktif,berhenti',
            ],
            'berhenti' => [$content ? 'prohibited' : 'sometimes', 'in:1'],
            'aktif' => [$content ? 'prohibited' : 'sometimes', 'in:1'],
            'page' => ['sometimes', 'integer', 'between:1,1000000'],
        ]);
        // The conversion column uses the same first-closure attribution as the funnel.
        if (isset($filters['pj_aktivitas'], $filters['pemulihan'])) {
            $filters['pj_pemulihan'] = $filters['pj_aktivitas'];
        }
        $base = $this->asked($request);
        $shift = (int) ($filters['geser'] ?? 0);
        abort_if(isset($filters['kembali']) && $shift !== 0, 422);
        $period = $base->shifted($shift);
        $selection = isset($filters['awal']) ? Report::between($filters['awal'], $filters['akhir']) : $period;
        abort_if($selection->start->lt($period->start) || $selection->end->gt($period->end), 422);

        $until = isset($filters['prioritas']) ? DayAgenda::today() : null;
        $compared = ['durasi', 'performa_channel', 'performa_pj', 'tindak_lanjut', 'alasan', 'pemulihan', 'hasil_kontak', 'kepatuhan'];
        if (array_intersect($compared, array_keys($filters))) {
            abort_if($shift < -1, 422);
            $today = DayAgenda::today();
            $until = $shift === 0 ? $today : ReportTiming::previousCutoff($base, $today);
            if (isset($filters['hari_pemulihan'])) {
                abort_unless(ReportRecoveryPerformance::mature($period, $until, (int) $filters['hari_pemulihan']), 422);
            }
        } elseif (isset($filters['kohor'])) {
            $until = DayAgenda::today();
            abort_unless(ReportTiming::mature($period, $until, (int) $filters['kohor']), 422);
        }

        $byActivity = isset($filters['tindak_lanjut']) || isset($filters['hasil_kontak']) || isset($filters['kepatuhan']);
        if ($byActivity && $until && $until->gte($period->start) && $until->lt($period->end->copy()->startOfDay())) {
            $selection = Report::between($period->start->toDateString(), $until->toDateString());
        }

        return new ReportDetails($period, $selection, $content, $filters, $until);
    }

    /**
     * The period's own rows, as a file a spreadsheet opens.
     *
     * Two files rather than one: content and leads have nothing in common but
     * the dates they fall between, and a single sheet holding both would be a
     * sheet nobody can sort.
     */
    public function export(Request $request, string $part): StreamedResponse
    {
        abort_unless(in_array($part, ['konten', 'lead'], true), 404);

        if ($request->has('metrik')) {
            $details = $this->detailQuery($request, $part === 'konten');
            $rows = $details->csv();
            $metric = match (true) {
                $request->has('tindak_lanjut') => 'follow-up',
                $request->has('hasil_kontak') => 'kontak-recovery',
                $request->has('kepatuhan') => 'kepatuhan-recovery',
                $request->has('prioritas') => 'prioritas-recovery',
                $request->has('pemulihan') => 'hasil-recovery',
                $request->has('kembali') => 'hubungi-kembali',
                $request->has('alasan') => 'tidak-lanjut',
                default => $request->query('metrik'),
            };
            $scope = $request->has('prioritas') && ! $request->has('cakupan_prioritas')
                ? 'semua-periode-'.DayAgenda::today()->toDateString() : $details->selection->slug();
            $name = 'kisantra-'.$metric.'-'.$scope.'.csv';
        } else {
            $report = $this->asked($request);
            $rows = $part === 'konten' ? $report->contentRows() : $report->leadRows();
            $name = 'kisantra-'.$part.'-'.$report->slug().'.csv';
        }

        return response()->streamDownload(function () use ($rows) {
            $out = fopen('php://output', 'w');
            if ($out === false) {
                throw new \RuntimeException('Ekspor laporan gagal dibuka.');
            }

            /*
             | The byte order mark is not decoration: without it Excel reads a
             | UTF-8 file as the local codepage and every "Rp" and every name
             | with an accent in it arrives as mojibake.
             */
            fwrite($out, "\xEF\xBB\xBF");

            $first = true;
            foreach ($rows as $row) {
                if ($first) {
                    fputcsv($out, array_keys($row), escape: '');
                    $first = false;
                }
                // Keep user-entered labels as text in spreadsheet applications.
                fputcsv($out, array_map(static fn ($cell) => is_string($cell) && preg_match('/^\s*[=+@-]/u', $cell)
                    ? "'".$cell : $cell, array_values($row)), escape: '');
            }
            if ($first) {
                fputcsv($out, ['Tidak ada data pada periode ini'], escape: '');
            }

            fclose($out);
        }, $name, [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }

    private function asked(Request $request): Report
    {
        if (! $request->hasAny(['periode', 'pada', 'dari', 'sampai'])) {
            $today = DayAgenda::today();

            return Report::between($today->copy()->startOfMonth()->toDateString(), $today->toDateString());
        }

        if ($request->query('periode') === Report::CUSTOM || $request->hasAny(['dari', 'sampai'])) {
            return Report::between(
                is_string($request->query('dari')) ? $request->query('dari') : null,
                is_string($request->query('sampai')) ? $request->query('sampai') : null,
            );
        }

        return Report::make(
            $request->query('periode') === Report::WEEKLY ? Report::WEEKLY : Report::MONTHLY,
            is_string($request->query('pada')) ? $request->query('pada') : null,
        );
    }
}

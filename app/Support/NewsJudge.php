<?php

namespace App\Support;

use Anthropic\Beta\Messages\BetaTextBlock;
use Anthropic\Client;
use Anthropic\Core\Exceptions\APIException;
use Anthropic\Core\Exceptions\AuthenticationException;
use Illuminate\Support\Collection;
use JsonException;
use RuntimeException;

/**
 * Claude, reading the day's headlines the way the content team would.
 *
 * Each story gets a score from 0 to 10 for whether the team should make
 * content from it, one of the five categories the feed has always used, and a
 * sentence saying why — the sentence is what lets a person disagree with a
 * score instead of just overriding it.
 *
 * The model sees only what the feed gives: a headline, a publisher and a
 * time. Google News carries no summary, so the rubric tells it to judge the
 * headline and not to imagine the article behind it.
 *
 * A batch that fails — the API down, a refusal, an answer that does not parse
 * — leaves its stories unscored rather than guessed at. They are counted, and
 * the next run can try them again.
 *
 * Scoring alone left the day at two hundred stories and the same event six
 * times over, which is a pile, not a feed. So there is a second pass: Claude
 * as the desk editor, reading only what scored high, folding each event's
 * coverage into one story from the most credible outlet, and keeping the few
 * that matter most.
 *
 * @phpstan-type Verdict array{score: int, category: string, reason: string}
 * @phpstan-type Usage array{input: int, output: int, cache_write: int, cache_read: int}
 * @phpstan-type Pick array{fingerprint: string, topic: string, also: list<string>}
 */
final class NewsJudge
{
    /** The feed's own taxonomy, the one the sheet wrote and the page filters by. */
    public const CATEGORIES = ['Kebijakan', 'Regulasi', 'DJP/Operasional', 'Ekonomi Makro', 'Lainnya'];

    /**
     * The rubric. A first draft, written to be argued with: the trial review
     * exists to find where the team's judgement and this one part ways.
     */
    private const RUBRIC = <<<'TEXT'
    Kamu membantu tim digital marketing Kisantra, firma konsultan pajak dan bisnis
    di Indonesia. Setiap pagi tim memilih berita untuk dijadikan konten edukasi
    pajak di Instagram, TikTok, LinkedIn dan blog. Audiensnya pemilik usaha, UMKM,
    perusahaan, dan wajib pajak orang pribadi termasuk karyawan.

    Kamu menerima daftar berita dari Google News: judul, media, dan waktu terbit.
    Isi artikel TIDAK tersedia. Nilai dari judulnya saja dan jangan mengarang isi.

    Beri setiap berita skor 0-10: seberapa layak berita ini dijadikan konten untuk
    audiens itu, hari ini.

    9-10  Berdampak langsung dan baru: aturan pajak pusat yang terbit atau berubah
          (UU, PP, PMK, PER DJP), tenggat atau kewajiban yang akan datang, langkah
          DJP yang mengenai banyak wajib pajak (Coretax, SP2DK, pemeriksaan,
          sanksi, penagihan, email atau surat massal), rencana kebijakan yang
          sedang dibahas dan menyangkut banyak orang (misalnya PTKP), insentif
          pajak baru.
    7-8   Masih relevan tapi tidak mendesak: tanya-jawab teknis DJP, analisis
          atau opini yang kredibel tentang topik di atas, data penerimaan pajak
          nasional, isu profesi konsultan pajak.
    4-6   Bisa dipakai dengan sudut tertentu: pajak daerah yang mengenai pelaku
          usaha (pajak restoran, hotel, BPHTB, PBB), berita ekonomi dengan sudut
          pajak, aturan pajak negara lain yang mungkin berdampak ke Indonesia.
    0-3   Tidak layak: pemutihan atau diskon pajak kendaraan, acara seremonial
          pemerintah daerah (gebyar, undian, penghargaan, kunjungan), berita
          pajak luar negeri tanpa kaitan dengan Indonesia, promosi atau iklan,
          berita yang hanya menyebut kata pajak sambil lalu.

    Beberapa media sering memuat berita yang sama. Nilai setiap baris apa adanya;
    jangan menurunkan skor karena ada baris lain yang mirip.

    Kategori, pilih satu:
    - Kebijakan: rencana, wacana, atau arah kebijakan pemerintah yang belum
      menjadi aturan.
    - Regulasi: aturan yang sudah terbit atau resmi berlaku.
    - DJP/Operasional: layanan, sistem, pengawasan, dan penegakan oleh DJP.
    - Ekonomi Makro: penerimaan negara, APBN, dan kondisi ekonomi.
    - Lainnya: yang tidak masuk kategori di atas.

    Alasan: satu kalimat pendek dalam Bahasa Indonesia, menyebut kenapa skornya
    segitu. Nilai setiap id yang diberikan, tepat satu kali.
    TEXT;

    /** The second pass: from what scored high, the few the team will read. */
    private const EDITOR = <<<'TEXT'
    Kamu editor berita harian untuk tim digital marketing Kisantra, firma konsultan
    pajak dan bisnis di Indonesia. Tim hanya sempat membaca sedikit berita setiap
    pagi, jadi pilihanmu harus sedikit dan penting.

    Kamu menerima kandidat yang sudah dinilai layak, dengan skor 0-10 dan kategori
    di dalam kurung siku, serta judul yang sudah tampil beberapa hari terakhir.

    Aturan:
    - Satu peristiwa, satu berita. Kelompokkan kandidat yang membahas peristiwa
      atau kebijakan yang sama walaupun judulnya berbeda. Pilih satu wakil: judul
      yang paling jelas dari sumber yang paling kredibel. Utamakan media pajak dan
      ekonomi nasional serta situs resmi (DJP, Kemenkeu, IKPI) daripada agregator,
      blog, atau media yang menyalin. Isi same_as dengan id kandidat lain yang
      membahas peristiwa yang sama.
    - Jangan pilih peristiwa yang sudah tampil beberapa hari terakhir, kecuali
      judulnya menunjukkan perkembangan baru yang nyata.
    - Urutkan dari yang paling penting untuk audiens Kisantra.
    - Jangan melebihi jumlah yang diminta. Kalau yang benar-benar penting lebih
      sedikit, pilih lebih sedikit; jangan mengisi kuota.
    - topic: label 2-6 kata dalam Bahasa Indonesia untuk peristiwanya.
    TEXT;

    /** The third pass: what each chosen article says, for the team to decide on. */
    private const SUMMARY = <<<'TEXT'
    Kamu menulis ringkasan berita untuk tim digital marketing Kisantra, firma
    konsultan pajak dan bisnis di Indonesia. Tim membaca ringkasan ini untuk
    memutuskan apakah berita layak dijadikan konten.

    Untuk setiap artikel, tulis 2-3 kalimat dalam Bahasa Indonesia yang lugas:
    apa yang terjadi, lalu apa artinya bagi wajib pajak atau pelaku usaha.

    Aturan:
    - Hanya dari teks artikel yang diberikan. Jangan menambahkan angka, tanggal,
      nama, atau aturan yang tidak tertulis di sana.
    - Teks bisa memuat sisa menu, iklan, atau judul berita lain; abaikan itu.
    - Kalau teksnya tidak memuat isi berita itu, isi summary dengan string kosong.
    - Langsung ke isi, tanpa pembuka seperti "Artikel ini membahas".
    TEXT;

    /** @param array<string, mixed> $config */
    public function __construct(
        private readonly Client $client,
        private readonly array $config,
        private readonly bool $configured,
    ) {}

    public static function make(): self
    {
        return new self(
            app(Client::class),
            config('news.judge'),
            filled(config('services.anthropic.key')),
        );
    }

    public function configured(): bool
    {
        return $this->configured;
    }

    /**
     * Scores for every story that could be judged, keyed by fingerprint.
     *
     * @param  Collection<int, NewsStory>  $stories
     * @return array{verdicts: array<string, Verdict>, failed: list<string>, usage: Usage}
     */
    public function judge(Collection $stories): array
    {
        $verdicts = [];
        $failed = [];
        $usage = self::nothingUsed();

        foreach ($stories->values()->chunk(max(1, (int) $this->config['batch'])) as $batch) {
            $batch = $batch->values();

            try {
                [$answer, $used] = $this->request(
                    self::RUBRIC,
                    "Berita hari ini:\n\n".$this->listing($batch),
                    self::verdictSchema(),
                    'Claude menolak menilai satu kelompok berita.',
                );
            } catch (AuthenticationException) {
                /* Every batch after this one would be refused the same way. */
                $failed[] = 'API key Anthropic ditolak. Periksa ANTHROPIC_API_KEY.';

                break;
            } catch (APIException|JsonException|RuntimeException $e) {
                $failed[] = $e->getMessage();

                continue;
            }

            $usage = self::add($usage, $used);

            foreach ($answer['items'] ?? [] as $row) {
                /* Ids are the story's place in this batch, counted from one,
                   which keeps them short enough to cost nothing to repeat. */
                $story = $batch->get(((int) $row['id']) - 1);

                if ($story === null) {
                    continue;
                }

                $verdicts[$story->fingerprint] = [
                    'score' => max(0, min(10, (int) $row['score'])),
                    'category' => in_array($row['category'], self::CATEGORIES, true) ? $row['category'] : 'Lainnya',
                    'reason' => trim((string) $row['reason']),
                ];
            }
        }

        return ['verdicts' => $verdicts, 'failed' => $failed, 'usage' => $usage];
    }

    /**
     * The day's edition: at most $limit stories, one per event, most important
     * first.
     *
     * When the editor cannot be reached the day still gets its news: the
     * highest scores, in order, with no folding of the same event — worse
     * than an edited page, better than an empty one.
     *
     * @param  Collection<int, NewsStory>  $shortlist  Already scored worth showing, best first.
     * @param  array<string, Verdict>  $verdicts
     * @param  list<string>  $recent  Headlines shown over the last few days.
     * @return array{picks: list<Pick>, failed: string|null, usage: Usage}
     */
    public function pick(Collection $shortlist, array $verdicts, array $recent, int $limit): array
    {
        $shortlist = $shortlist->values();

        $fallback = fn (string $problem) => [
            'picks' => array_values(array_map(
                fn (NewsStory $story) => ['fingerprint' => $story->fingerprint, 'topic' => '', 'also' => []],
                $shortlist->take($limit)->all(),
            )),
            'failed' => $problem,
            'usage' => self::nothingUsed(),
        ];

        if ($shortlist->isEmpty() || $limit < 1) {
            return ['picks' => [], 'failed' => null, 'usage' => self::nothingUsed()];
        }

        $shown = $recent === []
            ? 'Belum ada.'
            : collect($recent)->map(fn (string $title) => '- '.$title)->implode("\n");

        try {
            [$answer, $used] = $this->request(
                self::EDITOR,
                "Pilih paling banyak {$limit} berita.\n\n"
                    ."Sudah tampil beberapa hari terakhir:\n{$shown}\n\n"
                    ."Kandidat hari ini:\n".$this->listing($shortlist, $verdicts),
                self::pickSchema(),
                'Claude menolak memilih berita hari ini.',
            );
        } catch (APIException|JsonException|RuntimeException $e) {
            return $fallback($e->getMessage());
        }

        $picks = [];
        $taken = [];

        foreach ($answer['picks'] ?? [] as $row) {
            $story = $shortlist->get(((int) $row['id']) - 1);

            /* A story is either a pick or covered by one, never both, and a
               pick the editor repeats counts once. */
            if ($story === null || isset($taken[$story->fingerprint]) || count($picks) >= $limit) {
                continue;
            }

            $taken[$story->fingerprint] = true;
            $also = [];

            foreach ($row['same_as'] ?? [] as $id) {
                $same = $shortlist->get(((int) $id) - 1);

                if ($same !== null && ! isset($taken[$same->fingerprint])) {
                    $taken[$same->fingerprint] = true;
                    $also[] = $same->fingerprint;
                }
            }

            $picks[] = [
                'fingerprint' => $story->fingerprint,
                'topic' => trim((string) $row['topic']),
                'also' => $also,
            ];
        }

        return ['picks' => $picks, 'failed' => null, 'usage' => $used];
    }

    /**
     * Two or three sentences per article, from the article's own text.
     *
     * One request for the whole morning: a dozen articles is one prompt, and
     * the instructions are paid for once. An article the model finds nothing
     * in comes back without a summary rather than with an invented one.
     *
     * @param  list<array{title: string, source: string, text: string}>  $articles
     * @return array{summaries: array<int, string>, failed: string|null, usage: Usage}
     */
    public function summarize(array $articles): array
    {
        if ($articles === []) {
            return ['summaries' => [], 'failed' => null, 'usage' => self::nothingUsed()];
        }

        $listing = collect($articles)->map(fn (array $article, int $index) => sprintf(
            "Artikel %d: %s — %s\n%s",
            $index + 1,
            $article['title'],
            $article['source'],
            $article['text'],
        ))->implode("\n\n---\n\n");

        try {
            [$answer, $used] = $this->request(
                self::SUMMARY,
                $listing,
                self::listOf('items', ['id' => ['type' => 'integer'], 'summary' => ['type' => 'string']]),
                'Claude menolak meringkas berita pagi ini.',
            );
        } catch (APIException|JsonException|RuntimeException $e) {
            return ['summaries' => [], 'failed' => $e->getMessage(), 'usage' => self::nothingUsed()];
        }

        $summaries = [];

        foreach ($answer['items'] ?? [] as $row) {
            $index = ((int) $row['id']) - 1;
            $summary = trim((string) $row['summary']);

            if (isset($articles[$index]) && $summary !== '') {
                $summaries[$index] = $summary;
            }
        }

        return ['summaries' => $summaries, 'failed' => null, 'usage' => $used];
    }

    /**
     * What a run's tokens came to at the configured list prices, in dollars.
     *
     * @param  Usage  $usage
     */
    public function cost(array $usage): float
    {
        $total = 0.0;

        foreach ($this->config['price'] as $kind => $perMillion) {
            $total += ($usage[$kind] ?? 0) * $perMillion / 1_000_000;
        }

        return $total;
    }

    /**
     * @param  Usage  $a
     * @param  Usage  $b
     * @return Usage
     */
    public static function add(array $a, array $b): array
    {
        return [
            'input' => $a['input'] + $b['input'],
            'output' => $a['output'] + $b['output'],
            'cache_write' => $a['cache_write'] + $b['cache_write'],
            'cache_read' => $a['cache_read'] + $b['cache_read'],
        ];
    }

    /** @return Usage */
    public static function nothingUsed(): array
    {
        return ['input' => 0, 'output' => 0, 'cache_write' => 0, 'cache_read' => 0];
    }

    /**
     * Stories as numbered lines, with their verdict in front when there is one.
     *
     * @param  Collection<int, NewsStory>  $stories
     * @param  array<string, Verdict>  $verdicts
     */
    private function listing(Collection $stories, array $verdicts = []): string
    {
        $zone = config('news.timezone');

        return $stories->values()->map(function (NewsStory $story, int $index) use ($verdicts, $zone) {
            $verdict = $verdicts[$story->fingerprint] ?? null;

            return sprintf(
                '%d. %s%s — %s (%s)',
                $index + 1,
                $verdict ? "[{$verdict['score']} · {$verdict['category']}] " : '',
                $story->title,
                $story->source,
                $story->publishedAt->setTimezone($zone)->format('d M H:i'),
            );
        })->implode("\n");
    }

    /**
     * One request, answered in the given shape.
     *
     * @param  array<string, mixed>  $schema
     * @return array{0: array<string, mixed>, 1: Usage}
     *
     * @throws APIException|JsonException|RuntimeException
     */
    private function request(string $system, string $user, array $schema, string $refused): array
    {
        $message = $this->client->beta->messages->create(
            maxTokens: 16000,
            messages: [['role' => 'user', 'content' => $user]],
            model: $this->config['model'],
            system: [['type' => 'text', 'text' => $system, 'cacheControl' => ['type' => 'ephemeral']]],
            outputConfig: [
                'effort' => $this->config['effort'],
                'format' => ['type' => 'json_schema', 'schema' => $schema],
            ],
            /* A story about tax enforcement can read, out of context, like
               something a safety check stops. Rather than lose the request,
               the API reruns it on the fallback model it picks for that case. */
            fallbacks: 'default',
            betas: ['server-side-fallback-2026-07-01'],
        );

        if ($message->stopReason === 'refusal') {
            throw new RuntimeException($refused);
        }

        if ($message->stopReason === 'max_tokens') {
            throw new RuntimeException('Jawaban Claude terpotong; kecilkan NEWS_JUDGE_BATCH.');
        }

        $text = '';

        foreach ($message->content as $block) {
            if ($block instanceof BetaTextBlock) {
                $text = $block->text;

                break;
            }
        }

        $answer = json_decode($text, true, 512, JSON_THROW_ON_ERROR);

        return [
            is_array($answer) ? $answer : [],
            [
                'input' => $message->usage->inputTokens,
                'output' => $message->usage->outputTokens,
                'cache_write' => $message->usage->cacheCreationInputTokens ?? 0,
                'cache_read' => $message->usage->cacheReadInputTokens ?? 0,
            ],
        ];
    }

    /**
     * The only shape a score may take.
     *
     * @return array<string, mixed>
     */
    private static function verdictSchema(): array
    {
        return self::listOf('items', [
            'id' => ['type' => 'integer'],
            'score' => ['type' => 'integer'],
            'category' => ['type' => 'string', 'enum' => self::CATEGORIES],
            'reason' => ['type' => 'string'],
        ]);
    }

    /**
     * The only shape the edition may take.
     *
     * @return array<string, mixed>
     */
    private static function pickSchema(): array
    {
        return self::listOf('picks', [
            'id' => ['type' => 'integer'],
            'topic' => ['type' => 'string'],
            'same_as' => ['type' => 'array', 'items' => ['type' => 'integer']],
        ]);
    }

    /**
     * @param  array<string, array<string, mixed>>  $fields
     * @return array<string, mixed>
     */
    private static function listOf(string $key, array $fields): array
    {
        return [
            'type' => 'object',
            'properties' => [
                $key => [
                    'type' => 'array',
                    'items' => [
                        'type' => 'object',
                        'properties' => $fields,
                        'required' => array_keys($fields),
                        'additionalProperties' => false,
                    ],
                ],
            ],
            'required' => [$key],
            'additionalProperties' => false,
        ];
    }
}

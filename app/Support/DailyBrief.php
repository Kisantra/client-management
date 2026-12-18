<?php

namespace App\Support;

use App\Models\NewsItem;
use Illuminate\Support\Collection;
use Illuminate\Support\Str;
use RuntimeException;

/**
 * @phpstan-import-type Usage from NewsJudge
 *
 * @phpstan-type Entry array{title: string, body: string, url: string|null}
 */
final class DailyBrief
{
    private const INSTRUCTIONS = <<<'TEXT'
    Tulis brief pagi dalam bahasa Indonesia untuk tim konten Kisantra, konsultan pajak dan bisnis.
    Gunakan hanya berita pilihan yang diberikan. Setiap butir merujuk ke satu source_id dari daftar.
    Utamakan berita dengan ringkasan. Bila hanya ada judul, batasi isi pada informasi di judul.
    Jangan menambah tanggal, angka, ketentuan, kutipan atau saran hukum. Bedakan usulan dari aturan berlaku.
    Tulis teks biasa tanpa markdown dan tanpa tautan.

    topics: pilih 1 sampai 3 isu terpenting yang berbeda. Beri judul pendek dan jelaskan dalam
    1 atau 2 kalimat apa yang terjadi dan siapa yang perlu memperhatikan.
    ideas: usulkan 1 sampai 5 ide konten edukasi yang berbeda untuk pemilik usaha, UMKM atau karyawan.
    Setiap judul harus siap dipakai. Dalam 1 atau 2 kalimat, sebutkan format dan sudut pembahasan
    yang konkret. Gunakan lebih sedikit ide jika beritanya terbatas. Jangan mengulang judul.
    TEXT;

    public function __construct(private readonly OpenAiNews $client) {}

    /**
     * @param  Collection<int, NewsItem>  $stories
     * @return array{topics: list<Entry>, ideas: list<Entry>, raw: string, usage: Usage}
     */
    public function write(Collection $stories, string $day): array
    {
        $stories = $stories->values();
        $sources = $stories->map(fn (NewsItem $item, int $index) => [
            'source_id' => $index + 1,
            'title' => $item->title,
            'source' => $item->source,
            'summary' => $item->summary,
        ]);

        $fields = [
            'source_id' => ['type' => 'integer', 'enum' => $sources->pluck('source_id')->all()],
            'title' => ['type' => 'string'],
            'body' => ['type' => 'string'],
        ];

        [$answer, $usage] = $this->client->request(
            'daily_brief',
            self::INSTRUCTIONS,
            "Edisi {$day} WITA\n".$sources->toJson(JSON_UNESCAPED_UNICODE),
            ['topics' => $fields, 'ideas' => $fields],
        );

        $topics = $this->entries($answer['topics'], $stories, 3);
        $ideas = $this->entries($answer['ideas'], $stories, 5);

        $raw = "### Topik Panas Hari Ini\n".$this->markdown($topics)
            ."\n\n### Ide Konten\n".$this->markdown($ideas);

        return compact('topics', 'ideas', 'raw', 'usage');
    }

    /**
     * Resolve every link locally so the model never supplies a URL.
     *
     * @param  list<array<string, mixed>>  $rows
     * @param  Collection<int, NewsItem>  $stories
     * @return list<Entry>
     */
    private function entries(array $rows, Collection $stories, int $limit): array
    {
        $entries = [];
        foreach ($rows as $row) {
            $story = $stories->get((int) $row['source_id'] - 1);
            $title = Str::squish($row['title']);
            $body = Str::squish($row['body']);

            if (! $story || $title === '' || $body === '' || mb_strlen($title) > 512) {
                continue;
            }

            $url = $story->article_url ?: $story->url;
            $entries[mb_strtolower($title)] = compact('title', 'body', 'url');

            if (count($entries) >= $limit) {
                break;
            }
        }

        if ($entries === []) {
            throw new RuntimeException('Brief tidak memuat topik dan ide yang lengkap dengan sumber valid.');
        }

        return array_values($entries);
    }

    /**
     * @param  list<Entry>  $entries
     */
    private function markdown(array $entries): string
    {
        return implode("\n", array_map(fn (array $entry) => trim(
            "- **{$entry['title']}** — {$entry['body']}\n{$entry['url']}"
        ), $entries));
    }
}

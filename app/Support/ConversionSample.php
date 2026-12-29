<?php

namespace App\Support;

/** A filtered arrival sample for channel and team comparisons. */
final class ConversionSample
{
    private int $leads = 0;

    private int $estimate = 0;

    /** @var list<int> */
    private array $days = [];

    public function record(?int $closing, int $estimate): void
    {
        $this->leads++;
        if ($closing !== null) {
            $this->days[] = $closing;
            $this->estimate += $estimate;
        }
    }

    /** @return array{leads: int, converted: int, conversion: float|null, median: float|null, value: int} */
    public function summary(): array
    {
        $sample = ReportTiming::sample($this->days);

        return [
            'leads' => $this->leads,
            'converted' => $sample['count'],
            'conversion' => ReportMetrics::conversionRate($sample['count'], $this->leads),
            'median' => $sample['median'],
            'value' => $this->estimate,
        ];
    }
}

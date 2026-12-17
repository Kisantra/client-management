<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('leads', function (Blueprint $table) {
            $table->json('service_choices')->nullable();
        });

        // Freeze the original names here so later catalogue edits don't change this migration.
        // Unrecognised free text remains intact until the team chooses a replacement.
        $legacy = [
            'Legal' => ['Pendirian PT'],
            'Pajak' => [
                'PPh Badan', 'PPN', 'Payroll & PPh 21', 'Tax Planning', 'Audit Internal',
                'Restitusi Pajak', 'Konsultasi Umum', 'SP2DK', 'Pendampingan pemeriksaan pajak',
            ],
        ];

        foreach ($legacy as $main => $names) {
            foreach ($names as $name) {
                DB::table('leads')->where('service', $name)->update([
                    'service_choices' => json_encode([$main => [$name]], JSON_THROW_ON_ERROR),
                ]);
            }
        }
    }

    public function down(): void
    {
        Schema::table('leads', function (Blueprint $table) {
            $table->dropColumn('service_choices');
        });
    }
};

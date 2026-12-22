<?php

use App\Support\LeadIdentity;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('leads', function (Blueprint $table) {
            foreach (LeadIdentity::COLUMNS as $column) {
                $table->char($column, 64)->nullable()->index();
            }
        });

        // A backfill must not change timestamps, record activities or trigger handoffs.
        DB::table('leads')->select('id', 'company', 'phone', 'email', 'npwp')
            ->chunkById(500, function ($rows) {
                foreach ($rows as $row) {
                    DB::table('leads')->where('id', $row->id)->update(LeadIdentity::keys((array) $row));
                }
            });
    }

    public function down(): void
    {
        Schema::table('leads', function (Blueprint $table) {
            foreach (LeadIdentity::COLUMNS as $column) {
                $table->dropIndex([$column]);
            }
            $table->dropColumn(LeadIdentity::COLUMNS);
        });
    }
};

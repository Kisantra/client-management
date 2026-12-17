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
            $table->string('entity')->nullable()->change();
        });
    }

    public function down(): void
    {
        // Preserve names without inventing a PT prefix for leads created after this migration.
        DB::table('leads')->whereNull('entity')->update(['entity' => '']);
        Schema::table('leads', function (Blueprint $table) {
            $table->string('entity')->default('PT')->change();
        });
    }
};

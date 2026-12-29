<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('lead_recovery_events', function (Blueprint $table) {
            $table->string('outcome', 48)->nullable();
            $table->text('result_note')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('lead_recovery_events', function (Blueprint $table) {
            $table->dropColumn(['outcome', 'result_note']);
        });
    }
};

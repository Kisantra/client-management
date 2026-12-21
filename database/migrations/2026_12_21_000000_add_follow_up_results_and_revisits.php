<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('lead_follow_ups', function (Blueprint $table) {
            $table->string('outcome', 40)->nullable();
            $table->text('result_note')->nullable();
            $table->timestamp('completed_at')->nullable();
            $table->string('completed_by')->nullable();
            $table->index(['done', 'scheduled_for']);
        });

        Schema::table('leads', function (Blueprint $table) {
            $table->date('revisit_on')->nullable()->index();
        });
    }

    public function down(): void
    {
        Schema::table('leads', function (Blueprint $table) {
            $table->dropIndex(['revisit_on']);
            $table->dropColumn('revisit_on');
        });

        Schema::table('lead_follow_ups', function (Blueprint $table) {
            $table->dropIndex(['done', 'scheduled_for']);
            $table->dropColumn(['outcome', 'result_note', 'completed_at', 'completed_by']);
        });
    }
};

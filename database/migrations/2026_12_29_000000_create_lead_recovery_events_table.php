<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('lead_recovery_events', function (Blueprint $table) {
            $table->id();
            $table->foreignId('lead_id')->constrained()->cascadeOnDelete();
            $table->foreignId('closure_id')->nullable()->constrained('lead_recovery_events')->cascadeOnDelete();
            $table->string('kind', 24);
            $table->date('occurred_on')->nullable();
            $table->string('reason')->nullable();
            $table->string('stage');
            $table->string('owner')->nullable();
            $table->string('actor')->nullable();
            $table->unsignedBigInteger('value')->default(0);
            $table->date('previous_on')->nullable();
            $table->date('revisit_on')->nullable();
            $table->string('via')->nullable();
            $table->timestamp('created_at')->nullable();
            $table->index(['lead_id', 'id']);
            $table->index(['kind', 'reason', 'occurred_on', 'lead_id'], 'recovery_period');
            $table->index(['closure_id', 'id']);
        });

        // Only the current closure is known. Never infer earlier history from free text.
        DB::table('leads')->where('status', 'tidak_lanjut')
            ->select(['id', 'closed_at', 'closed_reason', 'stage', 'owner', 'value', 'revisit_on'])
            ->chunkById(100, function ($leads) {
                DB::table('lead_recovery_events')->insert($leads->map(fn ($lead) => [
                    'lead_id' => $lead->id,
                    'kind' => 'closed',
                    'occurred_on' => $lead->closed_at ? substr($lead->closed_at, 0, 10) : null,
                    'reason' => $lead->closed_reason,
                    'stage' => $lead->stage,
                    'owner' => $lead->owner,
                    'value' => $lead->value,
                    'revisit_on' => $lead->revisit_on ? substr($lead->revisit_on, 0, 10) : null,
                ])->all());
            });
    }

    public function down(): void
    {
        Schema::dropIfExists('lead_recovery_events');
    }
};

<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('report_targets', function (Blueprint $table) {
            $table->char('month', 7)->primary();
            $table->unsignedInteger('leads')->nullable();
            $table->unsignedInteger('signed')->nullable();
            $table->decimal('conversion', 5, 2)->nullable();
            $table->unsignedBigInteger('value')->nullable();
            $table->unsignedInteger('published')->nullable();
            $table->decimal('on_time', 5, 2)->nullable();
            $table->unsignedInteger('revision');
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('report_targets');
    }
};

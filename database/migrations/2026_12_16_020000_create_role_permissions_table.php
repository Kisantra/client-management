<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('role_permissions', function (Blueprint $table) {
            $table->string('role', 16)->primary();
            $table->json('permissions')->nullable();
            $table->unsignedInteger('revision')->default(0);
        });

        // A null value inherits the original CRM defaults.
        DB::table('role_permissions')->insert([
            ['role' => 'direktur'], ['role' => 'manager'], ['role' => 'none'],
        ]);
    }

    public function down(): void
    {
        Schema::dropIfExists('role_permissions');
    }
};

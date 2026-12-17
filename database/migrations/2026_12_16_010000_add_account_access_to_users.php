<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            // The existing role field is a free-form job title, never an access grant.
            $table->string('access_role', 16)->nullable();
            $table->boolean('is_active')->default(true);
        });

        // Only the original, verified account from DatabaseSeeder gets initial access.
        DB::table('users')->where('id', 1)->where('email', 'admin@gmail.com')
            ->where('name', 'Admin')->whereNotNull('email_verified_at')
            ->update(['access_role' => 'admin']);
    }

    public function down(): void
    {
        Schema::table('users', fn (Blueprint $table) => $table->dropColumn(['access_role', 'is_active']));
    }
};

<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        DB::table('role_permissions')->insertOrIgnore(['role' => 'staff']);

        Schema::table('leads', function (Blueprint $table) {
            $table->softDeletes();
            $table->index('deleted_at');
        });

        // Preserve the original label. An ambiguous or historical name stays unlinked.
        $owners = DB::table('users')->select('name')->selectRaw('min(id) as id')
            ->groupBy('name')->havingRaw('count(*) = 1')->pluck('id', 'name');
        foreach (['leads', 'contents'] as $name) {
            Schema::table($name, function (Blueprint $table) {
                $table->foreignId('owner_id')->nullable()->index()->constrained('users')->nullOnDelete();
            });
            DB::table($name)->select('id', 'owner')->whereNotNull('owner')->chunkById(500, function ($rows) use ($owners, $name) {
                foreach ($rows->groupBy('owner') as $owner => $records) {
                    if ($id = $owners->get($owner)) {
                        DB::table($name)->whereIn('id', $records->pluck('id'))->update(['owner_id' => $id]);
                    }
                }
            });
        }
    }

    public function down(): void
    {
        foreach (['contents', 'leads'] as $name) {
            Schema::table($name, function (Blueprint $table) {
                $table->dropForeign(['owner_id']);
                $table->dropIndex(['owner_id']);
                $table->dropColumn('owner_id');
            });
        }
        Schema::table('leads', function (Blueprint $table) {
            $table->dropIndex(['deleted_at']);
            $table->dropSoftDeletes();
        });
        DB::table('role_permissions')->where('role', 'staff')->delete();
    }
};

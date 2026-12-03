<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * What the app's own news desk records about a story it chose.
 *
 * Rows from the old sheet leave both empty, which is also how the two sources
 * stay told apart.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('news_items', function (Blueprint $table) {
            /* The WITA morning the story was chosen for. A second run that
               morning replaces that morning's choices and no other's. */
            $table->date('picked_on')->nullable()->index()->after('fingerprint');

            /* The event it stands for, in a few words. The coverage of one
               event is folded into one story; this is what it was folded by. */
            $table->string('topic', 120)->nullable()->after('picked_on');
        });
    }

    public function down(): void
    {
        Schema::table('news_items', function (Blueprint $table) {
            $table->dropIndex(['picked_on']);
            $table->dropColumn(['picked_on', 'topic']);
        });
    }
};

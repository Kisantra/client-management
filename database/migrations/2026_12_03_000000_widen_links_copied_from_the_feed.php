<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Room for the links the feed hands on.
 *
 * news_items.url became TEXT because 77% of the feed's Google News links run
 * past 255 characters, but the columns those links are copied into stayed
 * varchar(255). "Jadikan ide" then failed on three stories in four (Watchpost
 * #22), and scheduling the idea would have failed on its reference next. The
 * idea's title gets the 512 its story and brief already have, for the same
 * reason.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('content_ideas', function (Blueprint $table) {
            $table->string('title', 512)->change();
            $table->text('source_url')->nullable()->change();
        });

        Schema::table('contents', function (Blueprint $table) {
            $table->text('reference_url')->nullable()->change();
        });
    }

    public function down(): void
    {
        Schema::table('contents', function (Blueprint $table) {
            $table->string('reference_url')->nullable()->change();
        });

        Schema::table('content_ideas', function (Blueprint $table) {
            $table->string('source_url')->nullable()->change();
            $table->string('title')->change();
        });
    }
};

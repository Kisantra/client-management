<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * What the desk learns by opening a story's article.
 *
 * `url` stays the Google News redirect the story arrived with; this is where
 * that redirect actually leads, and the publisher's own cover picture. Both
 * are empty when the article could not be read.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('news_items', function (Blueprint $table) {
            $table->text('article_url')->nullable()->after('url');
            $table->text('image_url')->nullable()->after('article_url');
        });
    }

    public function down(): void
    {
        Schema::table('news_items', function (Blueprint $table) {
            $table->dropColumn(['article_url', 'image_url']);
        });
    }
};

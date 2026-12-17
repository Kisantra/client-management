<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $this->call(RoleSeeder::class);
        $this->call(RoleAccountSeeder::class);

        /* Real dates, not samples: the tax deadlines and fixed national days
           the content calendar has to plan around. */
        $this->call(KeyDateSeeder::class);

        /* The letters the office sends, in its own words. Only what is
           missing is written, so an edited template is never overwritten. */
        $this->call(LetterTemplateSeeder::class);
        $this->call(RequestedDocumentTypeSeeder::class);

        // $this->call(LeadSeeder::class);
        // $this->call(ContentSeeder::class);
        // $this->call(ContentIdeaSeeder::class);
    }
}

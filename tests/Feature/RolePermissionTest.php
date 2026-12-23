<?php

use App\Models\Activity;
use App\Models\Content;
use App\Models\Lead;
use App\Models\Letter;
use App\Models\LetterTemplate;
use App\Models\NewsItem;
use App\Models\Task;
use App\Models\User;
use App\Support\RolePermissions;
use Illuminate\Support\Facades\DB;

beforeEach(function () {
    $this->admin = User::factory()->create(['access_role' => 'admin']);
    $this->manager = User::factory()->create(['access_role' => 'manager']);
    $this->director = User::factory()->create(['access_role' => 'direktur']);
    $this->member = User::factory()->create();
    $this->url = route('team.permissions.update', 'manager');
    $this->defaults = RolePermissions::defaults('manager');
    $this->actingAs($this->admin);
});

it('exposes the permission editor only to admins while preserving existing access', function () {
    $this->get(route('team'))->assertInertia(fn ($page) => $page
        ->has('rolePermissions.modules', 8)
        ->where('permissions.team', 'manage')
        ->where('rolePermissions.roles.none.allowed.team', 'off')
        ->where('rolePermissions.roles.staff.allowed.team', 'view'));
    foreach ([$this->director, $this->manager, $this->member] as $actor) {
        $this->actingAs($actor)->get(route('team'))->assertInertia(fn ($page) => $page
            ->where('rolePermissions', null)
            ->where('canManage', $actor->access_role !== 'staff')
            ->where('permissions.leads', 'manage'));
        $this->patch($this->url, ['revision' => 0, 'permissions' => $this->defaults])->assertForbidden();
    }
    $this->actingAs($this->admin)->patch('/team/permissions/admin')->assertNotFound();
    $this->patch('/team/permissions/unknown')->assertNotFound();
});

it('validates every module and rejects elevation, bad dependencies and stale writes', function () {
    foreach ([['team' => 'owner'], ['activity' => 'manage'], ['leads' => 'off'], ['unrecognized' => 'view']] as $bad) {
        $this->patch($this->url, ['permissions' => $bad + $this->defaults, 'revision' => 0])->assertSessionHasErrors();
    }
    $this->patch($this->url, ['permissions' => ['leads' => 'manage'], 'revision' => 0])->assertSessionHasErrors();
    $this->patch(route('team.permissions.update', 'staff'), ['permissions' => $this->defaults, 'revision' => 0])->assertSessionHasErrors('permissions.team');

    $this->patch($this->url, ['permissions' => ['team' => 'view'] + $this->defaults, 'revision' => 0])->assertRedirectToRoute('team');
    $this->patch($this->url, ['permissions' => $this->defaults, 'revision' => 0])->assertSessionHasErrors('revision');
    expect(Activity::where('subject_label', 'Hak akses Manager')->count())->toBe(1);
    $this->actingAs($this->manager)->get(route('team'))->assertInertia(fn ($page) => $page
        ->where('permissions.team', 'view')->where('canManage', false));
    $this->patch(route('team.status', $this->member), ['is_active' => false])->assertForbidden();
    $this->actingAs($this->admin)->patch($this->url, ['permissions' => $this->defaults, 'revision' => 1])->assertRedirectToRoute('team');
    expect(DB::table('role_permissions')->where('role', 'manager')->value('permissions'))->toBeNull();
    $this->actingAs($this->manager)->get(route('team'))->assertInertia(fn ($page) => $page->where('canManage', true));
});

it('prevents an account manager from granting or taking over stronger roles and protects the last admin', function () {
    $this->patch(route('team.update', $this->admin), ['access_role' => 'direktur'])->assertSessionHasErrors('access_role');
    $this->delete(route('profile.destroy'), ['password' => 'password'])->assertSessionHasErrors('password');
    $this->patch($this->url, ['permissions' => ['tasks' => 'view'] + $this->defaults, 'revision' => 0])->assertSessionHasNoErrors();
    $this->actingAs($this->manager);
    foreach ([$this->admin, $this->director, $this->member] as $stronger) {
        $this->patch(route('team.update', $stronger), ['password' => 'changed123'])->assertForbidden();
        $this->patch(route('team.status', $stronger), ['is_active' => false])->assertForbidden();
        $this->delete(route('team.destroy', $stronger), ['handover' => 'keep'])->assertForbidden();
    }
    $this->patch(route('team.update', $this->manager), ['access_role' => 'admin'])->assertForbidden();
    $this->patch(route('team.update', $this->manager), ['access_role' => 'staff'])->assertForbidden();
    $this->post(route('team.store'), ['name' => 'Baru', 'email' => 'new@example.test', 'password' => 'password', 'access_role' => 'direktur'])->assertForbidden();
    expect(User::count())->toBe(4);
});

it('lets readers open modules but blocks direct writes, creation forms and exports', function () {
    $this->patch($this->url, ['permissions' => array_fill_keys(array_keys($this->defaults), 'view'), 'revision' => 0])->assertSessionHasNoErrors();
    $this->actingAs($this->manager);
    foreach (['leads', 'content', 'tasks', 'clients', 'team', 'letters', 'report', 'activity'] as $page) {
        $this->get(route($page))->assertOk();
    }
    foreach (['leads.create', 'content.create', 'letters.create', 'letters.settings', 'letters.templates', 'report.performance.pdf'] as $page) {
        $this->get(route($page))->assertForbidden();
    }
    foreach (['leads.store', 'content.store', 'tasks.store', 'team.store', 'letters.store', 'performance.refresh', 'content.ideas.store'] as $action) {
        $this->post(route($action))->assertForbidden();
    }
    $this->delete(route('clients.destroy'))->assertForbidden();
    $this->get(route('report.export', 'lead'))->assertForbidden();
    $this->getJson(route('report.details', ['metrik' => 'leads']))->assertOk();
    $this->get(route('report.export', ['part' => 'lead', 'metrik' => 'leads']))->assertForbidden();
    $this->actingAs($this->director)->get(route('leads.create'))->assertOk();
});

it('excludes blocked data from dashboards, activity, sidebars and related modules', function () {
    $lead = Lead::create(['company' => 'Rahasia', 'pic' => 'Rini', 'service' => 'PPN', 'channel' => 'whatsapp', 'stage' => 'lead', 'entered_at' => today(), 'stage_changed_at' => today()]);
    $lead->followUps()->create(['scheduled_for' => today(), 'via' => 'Telepon', 'note' => 'Catatan internal']);
    $piece = Content::create(['title' => 'Pengingat', 'channels' => ['web'], 'status' => 'draft', 'scheduled_for' => today(), 'type' => 'videos', 'status_changed_at' => today()]);
    $lead->update(['content_id' => $piece->id]);
    $this->patch($this->url, ['permissions' => ['leads' => 'off', 'letters' => 'off', 'reports' => 'off', 'team' => 'off', 'content' => 'view'] + $this->defaults, 'revision' => 0])->assertSessionHasNoErrors();
    $this->actingAs($this->manager);
    foreach (['leads', 'letters', 'report', 'clients', 'team'] as $module) {
        $this->get(route($module))->assertForbidden();
    }
    $this->get(route('leads.show', $lead))->assertForbidden();
    $this->getJson(route('report.details', ['metrik' => 'leads']))->assertForbidden();
    $this->get(route('dashboard'))->assertInertia(fn ($page) => $page
        ->where('counts.leads', 0)->where('counts.team', 0)->where('monthlyLeads', [])->where('followUps', [])
        ->missing('summary.leads')->missing('summary.stalled')->where('agenda.counts.followup.today', 0));
    $this->get(route('activity'))->assertDontSee('Rahasia');
    $this->get(route('content', ['konten' => $piece->id]))->assertInertia(fn ($page) => $page->where('selected.leads', []));
    $this->post(route('content.status.store', $piece), ['status' => 'published'])->assertForbidden();
    $this->post(route('content.field.store', $piece), ['field' => 'type', 'value' => 'carousel'])->assertForbidden();
    $this->delete(route('content.destroy', $piece))->assertForbidden();
    $this->get(route('tasks'))->assertInertia(fn ($page) => $page->where('agenda.board.columns.0.items.0.destinations', []));
    $this->post(route('tasks.store'), ['title' => 'Cek', 'assigned_to' => $this->manager->id, 'due_on' => today()->toDateString()])->assertSessionHasNoErrors();
    expect(Task::count())->toBe(1);
});

it('checks linked mutations from leads and letters', function () {
    $lead = Lead::create(['company' => 'Mitra', 'pic' => 'Rini', 'service' => 'PPN', 'channel' => 'whatsapp', 'stage' => 'lead', 'entered_at' => today(), 'stage_changed_at' => today()]);
    LetterTemplate::seedDefaults();
    $letter = Letter::draft(LetterTemplate::offer(), $lead, $this->admin);
    $this->patch($this->url, ['permissions' => ['leads' => 'view'] + $this->defaults, 'revision' => 0]);
    $this->actingAs($this->manager)->post(route('letters.issue.store', $letter))->assertForbidden();
    $this->post(route('leads.stage.store', $lead), ['stage' => 'kontak'])->assertForbidden();
    $this->post(route('leads.notes.store', $lead), ['body' => 'Catatan'])->assertForbidden();
    expect($lead->refresh()->stage)->toBe('lead');
    $this->actingAs($this->admin)->patch($this->url, ['permissions' => ['letters' => 'view'] + $this->defaults, 'revision' => 1]);
    $this->actingAs($this->manager)->post(route('leads.store'), ['after' => 'penawaran'])->assertForbidden();
    expect(Letter::count())->toBe(1);
});

it('locks unassigned accounts to the empty dashboard and profile even with old stored permissions', function () {
    DB::table('role_permissions')->where('role', 'none')->update(['permissions' => json_encode($this->defaults)]);
    $this->patch('/team/permissions/none', ['permissions' => $this->defaults, 'revision' => 0])->assertNotFound();
    $this->member->forceFill(['access_role' => null])->save();
    $this->actingAs($this->member)->get(route('dashboard'))->assertInertia(fn ($page) => $page
        ->where('team', [])->where('notifications', null)->where('summary', [])
        ->where('agenda.members', [])->where('agenda.items', [])->where('permissions.tasks', 'off'));
    foreach (['install.qr', 'team', 'leads', 'clients', 'content', 'content.news', 'content.ideas', 'notifications.feed', 'letters', 'activity', 'report', 'performance', 'tasks'] as $route) {
        $this->get(route($route))->assertForbidden();
    }
    $this->get(route('profile.edit'))->assertOk();
    $this->withHeader('X-Inertia', 'true')->from(route('dashboard'))->post(route('tasks.store'))
        ->assertRedirectToRoute('dashboard')->assertSessionHasErrors('permission');
    expect(Task::count())->toBe(0);
});

it('hides the content picker, workload and news when content is blocked', function () {
    NewsItem::create([
        'title' => 'Berita internal', 'source' => 'Media', 'score' => 10,
        'published_at' => now(), 'picked_on' => now('Asia/Makassar')->toDateString(),
    ]);
    $this->patch($this->url, ['permissions' => ['content' => 'off', 'reports' => 'off'] + $this->defaults, 'revision' => 0])->assertSessionHasNoErrors();
    $this->actingAs($this->manager);
    $this->get(route('leads.create'))->assertInertia(fn ($page) => $page->where('contents', []));
    $this->get(route('team'))->assertInertia(fn ($page) => $page->where('totals.active', 0));
    $this->get(route('dashboard'))->assertInertia(fn ($page) => $page->where('load', [])->where('hotNews', null)->missing('summary.published')->where('counts.content', 0));
    // The bell still covers leads. Content receipts remain restricted.
    $this->getJson(route('notifications.feed'))->assertOk()->assertJsonCount(0, 'items');
    $piece = Content::create(['title' => 'Internal', 'channels' => ['web'], 'status' => 'draft', 'scheduled_for' => today(), 'type' => 'videos', 'status_changed_at' => today()]);
    $this->post(route('notifications.read-comments', $piece))->assertForbidden();
});

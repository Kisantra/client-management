<?php

namespace App\Http\Controllers;

use App\Models\Task;
use App\Models\User;
use App\Notifications\TaskAssigned;
use App\Support\DayAgenda;
use App\Support\RolePermissions;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class TaskController extends Controller
{
    public function index(Request $request): Response
    {
        // Resolve the assignment when opened, since its date and status can change after delivery.
        $task = $request->integer('task');
        $assigned = null;
        if ($task > 0) {
            $request->merge(['view' => 'daftar', 'scope' => 'mine', 'kind' => 'task', 'agendaPage' => 1]);
            $assigned = Task::where('assigned_to', $request->user()->id)->find($task);
            if ($assigned) {
                $today = DayAgenda::today();
                $tab = match (true) {
                    $assigned->completed_at !== null => 'done',
                    $assigned->due_on->lt($today) => 'late',
                    $assigned->due_on->gt($today) => 'upcoming',
                    default => 'today',
                };
                $request->merge(['agenda' => $tab]);
            } else {
                $this->toast('Tugas ini sudah dihapus atau dialihkan', null, 'warning');
            }
        }

        // Bookmarked agenda tabs still open the corresponding list.
        $board = $request->query('view', $request->has('agenda') ? 'daftar' : 'papan') !== 'daftar';

        return Inertia::render('tasks', ['agenda' => DayAgenda::forUser($request, 15, $board, focusTask: $assigned?->id)]);
    }

    public function store(Request $request): RedirectResponse
    {
        $task = Task::create([
            ...$this->fields($request),
            'created_by' => $request->user()->id,
        ]);
        TaskAssigned::send($task, $request->user());

        $this->toast('Tugas ditambahkan');

        return back();
    }

    public function update(Request $request, Task $task): RedirectResponse
    {
        $this->authorizeChange($request->user(), $task);

        if ($request->has('progress')) {
            $move = DayAgenda::requestedProgress($request);
            $task->update([
                'started_at' => $move === 'todo' ? null : ($task->started_at ?? now()),
                'completed_at' => $move === 'done' ? ($task->completed_at ?? now()) : null,
            ]);
            $this->toast('Tugas dipindahkan ke '.DayAgenda::COLUMNS[$move]);
        } elseif ($request->has('done')) {
            $request->validate(['done' => ['required', 'boolean']]);
            $task->update(['completed_at' => $request->boolean('done') ? ($task->completed_at ?? now()) : null]);
            $this->toast($task->completed_at ? 'Tugas selesai' : 'Tugas dibuka lagi');
        } else {
            $task->update($this->fields($request, $task));
            if ($task->wasChanged('assigned_to')) {
                TaskAssigned::send($task, $request->user());
            }
            $this->toast('Tugas diperbarui');
        }

        return back();
    }

    public function destroy(Request $request, Task $task): RedirectResponse
    {
        abort_unless($request->user()->id === $task->created_by, 403);
        $task->delete();
        $this->toast('Tugas dihapus');

        return back();
    }

    private function authorizeChange(User $user, Task $task): void
    {
        abort_unless($task->created_by === $user->id || $task->assigned_to === $user->id, 403);
    }

    /** @return array<string, mixed> */
    private function fields(Request $request, ?Task $task = null): array
    {
        return $request->validate([
            'title' => ['required', 'string', 'max:180'],
            'assigned_to' => ['required', 'integer', Rule::exists('users', 'id')
                ->when($task === null || $request->integer('assigned_to') !== $task->assigned_to,
                    fn ($rule) => $rule->where('is_active', true)->whereIn('access_role', RolePermissions::rolesWithAccess('tasks')))],
            'due_on' => ['required', 'date_format:Y-m-d'],
            'due_time' => ['nullable', 'date_format:H:i'],
        ], [
            'title.required' => 'Isi nama tugas.',
            'title.max' => 'Nama tugas maksimal 180 karakter.',
            'assigned_to.required' => 'Pilih penanggung jawab.',
            'assigned_to.exists' => 'Pilih anggota aktif yang memiliki akses ke Tugas.',
            'due_on.required' => 'Pilih tanggal tenggat.',
            'due_on.date_format' => 'Tanggal tenggat tidak valid.',
            'due_time.date_format' => 'Jam tenggat tidak valid.',
        ]);
    }
}

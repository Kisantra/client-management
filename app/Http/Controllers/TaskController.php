<?php

namespace App\Http\Controllers;

use App\Models\Task;
use App\Models\User;
use App\Support\DayAgenda;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class TaskController extends Controller
{
    public function index(Request $request): Response
    {
        return Inertia::render('tasks', ['agenda' => DayAgenda::forUser($request, 15)]);
    }

    public function store(Request $request): RedirectResponse
    {
        Task::create([
            ...$this->fields($request),
            'created_by' => $request->user()->id,
        ]);

        $this->toast('Tugas ditambahkan');

        return back();
    }

    public function update(Request $request, Task $task): RedirectResponse
    {
        $this->authorizeChange($request->user(), $task);

        if ($request->has('done')) {
            $request->validate(['done' => ['required', 'boolean']]);
            $task->update(['completed_at' => $request->boolean('done') ? ($task->completed_at ?? now()) : null]);
            $this->toast($task->completed_at ? 'Tugas selesai' : 'Tugas dibuka lagi');
        } else {
            $task->update($this->fields($request));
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
    private function fields(Request $request): array
    {
        return $request->validate([
            'title' => ['required', 'string', 'max:180'],
            'assigned_to' => ['required', 'integer', 'exists:users,id'],
            'due_on' => ['required', 'date_format:Y-m-d'],
            'due_time' => ['nullable', 'date_format:H:i'],
        ], [
            'title.required' => 'Isi nama tugas.',
            'title.max' => 'Nama tugas maksimal 180 karakter.',
            'assigned_to.required' => 'Pilih penanggung jawab.',
            'assigned_to.exists' => 'Akun ini sudah tidak tersedia.',
            'due_on.required' => 'Pilih tanggal tenggat.',
            'due_on.date_format' => 'Tanggal tenggat tidak valid.',
            'due_time.date_format' => 'Jam tenggat tidak valid.',
        ]);
    }
}

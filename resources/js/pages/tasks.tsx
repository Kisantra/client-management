import { Head } from '@inertiajs/react';
import { MyDay } from '@/components/dashboard/my-day';
import type { Agenda } from '@/data/agenda';
import { asDate } from '@/data/leads';
import { tasks } from '@/routes';

export default function Tasks({ agenda }: { agenda: Agenda }) {
    return (
        <>
            <Head title="Tugas" />
            <div className="animate-settle mx-auto flex w-full max-w-4xl min-w-0 flex-col gap-5 p-4 sm:p-6">
                <header>
                    <h1 className="text-2xl font-extrabold tracking-[-0.03em] sm:text-[1.5625rem]">
                        Tugas
                    </h1>
                    <p className="mt-1 text-sm text-muted-foreground">
                        {asDate(agenda.today).toLocaleDateString('id-ID', {
                            weekday: 'long',
                            day: 'numeric',
                            month: 'long',
                            year: 'numeric',
                        })}
                    </p>
                </header>
                <MyDay agenda={agenda} full />
            </div>
        </>
    );
}

Tasks.layout = {
    breadcrumbs: [{ title: 'Tugas', href: tasks() }],
};

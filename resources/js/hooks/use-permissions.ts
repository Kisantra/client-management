import { usePage } from '@inertiajs/react';

export type AccessLevel = 'off' | 'view' | 'manage';
export type Module =
    | 'leads'
    | 'content'
    | 'letters'
    | 'tasks'
    | 'performance'
    | 'reports'
    | 'team'
    | 'activity';
export type Permissions = Record<Module, AccessLevel>;

export function usePermissions() {
    const { permissions } = usePage<{ permissions: Permissions }>().props;

    return (module: Module, level: 'view' | 'manage' = 'manage') =>
        permissions[module] === 'manage' ||
        (level === 'view' && permissions[module] === 'view');
}

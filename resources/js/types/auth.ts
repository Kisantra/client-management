export type User = {
    id: number;
    name: string;
    email: string;
    avatar?: string;
    email_verified_at: string | null;
    two_factor_enabled?: boolean;
    created_at: string;
    updated_at: string;
    [key: string]: unknown;
};

export type Auth = {
    user: User;
};

export type Passkey = {
    id: number;
    name: string;
    authenticator: string | null;
    created_at_diff: string;
    last_used_at_diff: string | null;
};

export type TwoFactorSetupData = {
    svg: string;
    url: string;
};

export type TwoFactorSecretKey = {
    secretKey: string;
};

/** An app on Kisantra Platform the signed-in user may open. */
export type KisantraApp = {
    slug: string;
    name: string;
    tile: string;
    arm: string;
    url: string;
};

/** From kisantra/sso-laravel; null when the session did not come through SSO. */
export type SsoSwitcher = {
    apps: KisantraApp[];
    launcher: string;
    logout: string;
} | null;

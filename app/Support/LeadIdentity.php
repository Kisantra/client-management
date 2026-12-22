<?php

namespace App\Support;

/** Equality keys for lookups. Keep the spelling and formatting entered by the team. */
final class LeadIdentity
{
    public const COLUMNS = ['npwp_key', 'phone_key', 'email_key', 'company_key'];

    /**
     * @param  array<string, mixed>  $fields
     * @return array<string, string|null>
     */
    public static function keys(array $fields): array
    {
        $email = mb_strtolower(trim($fields['email'] ?? ''));
        $npwp = preg_replace('/\D/', '', $fields['npwp'] ?? '');

        // Do not index a second plain-text copy of contact or tax information.
        return array_map(
            static fn (?string $value) => $value === null ? null : hash('sha256', $value),
            [
                'npwp_key' => preg_match('/^(?!0+$)\d{15,16}$/', $npwp) ? str_pad($npwp, 16, '0', STR_PAD_LEFT) : null,
                'phone_key' => self::phone($fields['phone'] ?? ''),
                'email_key' => str_contains($email, '@') ? $email : null,
                'company_key' => self::company($fields['company'] ?? ''),
            ],
        );
    }

    private static function company(string $value): ?string
    {
        // Older entries sometimes include the legal form in the name itself.
        $name = preg_replace('/^(?:p\.?t|c\.?v|u\.?d|koperasi|perorangan)(?:\.\s*|\s+)/u', '', mb_strtolower(trim($value)));
        $name = preg_replace('/[^\pL\pN]/u', '', $name);

        return mb_strlen($name) >= 3 ? $name : null;
    }

    private static function phone(string $value): ?string
    {
        $number = preg_replace('/\D/', '', $value);
        if (! preg_match('/^(?!0+$)\d{8,16}$/', $number)) {
            return null;
        }

        if (str_starts_with($number, '00')) {
            $number = substr($number, 2);
        } elseif (! str_starts_with(trim($value), '+') && ! str_starts_with($number, '62')) {
            $number = '62'.preg_replace('/^0/', '', $number);
        }

        // The local zero is sometimes retained in +62 (0)812... .
        return preg_replace('/^620(?=8)/', '62', $number);
    }
}

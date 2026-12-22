import { Head, Link, router, usePage } from '@inertiajs/react';
import { ArrowLeft, CalendarDays, Check, FileText, Info } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { AttachmentField } from '@/components/leads/attachment-field';
import type { Attachment } from '@/components/leads/attachment-field';
import { ChannelIcon } from '@/components/leads/channel-icon';
import {
    DuplicateNotice,
    DuplicateReview,
} from '@/components/leads/duplicate-review';
import { Field, FormSection } from '@/components/leads/form-field';
import type { OfficePoint } from '@/components/leads/office-coordinates';
import { OfficeLocation } from '@/components/leads/office-location';
import { ServicePicker } from '@/components/leads/service-picker';
import {
    initialServices,
    serviceGroups,
    servicePayload,
} from '@/components/leads/service-selection';
import { STAGE_DOT } from '@/components/leads/stage-mark';
import { useLeadDuplicates } from '@/components/leads/use-lead-duplicates';
import type { DuplicateCheck } from '@/components/leads/use-lead-duplicates';
import { useOfficeLocation } from '@/components/leads/use-office-location';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@/components/ui/popover';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { CHANNEL_LABELS } from '@/data/dashboard';
import type { ChannelKey } from '@/data/dashboard';
import {
    asDate,
    contractLength,
    shortRupiah,
    SIGNED_STAGES,
} from '@/data/leads';
import type { OfficePrecision, ServiceChoices } from '@/data/leads';
import { usePermissions } from '@/hooks/use-permissions';
import {
    useFollowUpPlan,
    usePipeline,
    useStageLabels,
} from '@/hooks/use-pipeline';
import { cn } from '@/lib/utils';
import { clients, leads } from '@/routes';
import { store as leadsStore, update as leadsUpdate } from '@/routes/leads';
import { create as lettersCreate } from '@/routes/letters';
import type { SharedProps } from '@/types/shared';

const ENTITIES = ['PT', 'CV', 'UD', 'Koperasi', 'Perorangan'];

/** WhatsApp publishes nothing, so its ways in are a short fixed list. */
const WHATSAPP_SOURCES = [
    'Chat langsung',
    'Broadcast WhatsApp',
    'Referensi dari client lain',
];

/** Chosen when the source is not on the calendar, or not content at all. */
const CUSTOM_SOURCE = '__lainnya_asal__';

/** A published piece the form can name as the source. */
export type ContentOption = { id: number; title: string };

/**
 * Where an existing lead's source select should start: its piece, if it is
 * on the calendar; a WhatsApp way in; or the free text it was typed as.
 */
function initialSource(lead: EditableLead | null): {
    pick: string;
    custom: string;
} {
    if (!lead || !lead.source) {
        return { pick: '', custom: '' };
    }

    if (lead.contentId) {
        return { pick: String(lead.contentId), custom: '' };
    }

    if (lead.channel === 'whatsapp' && WHATSAPP_SOURCES.includes(lead.source)) {
        return { pick: lead.source, custom: '' };
    }

    return { pick: CUSTOM_SOURCE, custom: lead.source };
}

const dateLabel = new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
});

export type EditableLead = {
    id: number;
    entity: string | null;
    company: string;
    pic: string | null;
    picRole: string | null;
    phone: string | null;
    email: string | null;
    npwp: string | null;
    address: string | null;
    city: string | null;
    office: OfficePoint;
    officePrecision: OfficePrecision;
    channel: ChannelKey;
    source: string | null;
    /** The piece on the calendar the source names, when it is one. */
    contentId: number | null;
    service: string;
    serviceChoices: ServiceChoices;
    value: number;
    /** Null for a client engaged on the spot. */
    contractMonths: number | null;
    contractStart: string | null;
    stage: string;
    owner: string | null;
    enteredAt: string;
};

/** Quick picks for the term; anything else is typed. */
const CONTRACT_PRESETS = [3, 6, 12, 24];

type Errors = Partial<Record<string, string>>;

const thousands = (digits: string) =>
    digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');

const estimateFormat = new Intl.NumberFormat('id-ID', {
    notation: 'compact',
    compactDisplay: 'long',
    maximumFractionDigits: 12,
});

function estimateHint(amount: number) {
    // Only repeat the amount when it reads naturally without rounding.
    const parts = estimateFormat.formatToParts(amount);

    if (
        amount < 1_000 ||
        parts.some(({ type, value }) => type === 'fraction' && value.length > 2)
    ) {
        return 'Total untuk semua layanan.';
    }

    return `${parts.map(({ value }) => value).join('')} rupiah`;
}

export function LeadForm({
    lead,
    services,
    contents,
    initialStage = 'lead',
    after = null,
    offer = null,
}: {
    lead: EditableLead | null;
    services: ServiceChoices;
    /** What is live on each publishing channel, from the calendar. */
    contents: Record<string, ContentOption[]>;
    /** Where a new lead starts. The Client page opens the form on 'client'. */
    initialStage?: string;
    /** 'surat' when opened from the letter form: saving goes back there. */
    after?: 'surat' | null;
    /** The offer template's name, when one exists to draft after saving. */
    offer?: string | null;
}) {
    const can = usePermissions();
    const { stages, requirements } = usePipeline();
    const today = asDate(useFollowUpPlan().today);
    const stageLabels = useStageLabels();

    /* The real team, shared on every page: accounts plus the names the work
       already carries. A hardcoded list would go stale the day somebody joins. */
    const team = (usePage<SharedProps>().props.team ?? []).filter(
        (member) => member.canOwnLead || member.name === lead?.owner,
    );

    const [entity, setEntity] = useState(lead?.entity ?? '');
    const [company, setCompany] = useState(lead?.company ?? '');
    const [npwp, setNpwp] = useState(lead?.npwp ?? '');
    const [pic, setPic] = useState(lead?.pic ?? '');
    const [role, setRole] = useState(lead?.picRole ?? '');
    const [phone, setPhone] = useState(lead?.phone ?? '');
    const [email, setEmail] = useState(lead?.email ?? '');
    const duplicates = useLeadDuplicates(
        { company, email, phone, npwp },
        lead?.id,
    );
    const [review, setReview] = useState<DuplicateCheck | null>(null);

    const location = useOfficeLocation(lead);
    const {
        address,
        city,
        point: office,
        invalid: invalidCoordinates,
    } = location;
    const coordinateMessage =
        'Masukkan lintang dari -90 sampai 90 dan bujur dari -180 sampai 180, misalnya -0.5022, 117.1536.';

    const [choices, setChoices] = useState(() =>
        initialServices(lead?.serviceChoices),
    );
    const legacyService =
        lead && !Object.keys(lead.serviceChoices).length
            ? lead.service
            : undefined;
    const selected = serviceGroups(services, choices);
    const [attachments, setAttachments] = useState<Attachment[]>([]);
    const [value, setValue] = useState(
        lead?.value ? thousands(String(lead.value)) : '',
    );
    const [note, setNote] = useState('');

    const [channel, setChannel] = useState<ChannelKey | ''>(
        lead?.channel ?? '',
    );
    const [sourcePick, setSourcePick] = useState(
        () => initialSource(lead).pick,
    );
    const [customSource, setCustomSource] = useState(
        () => initialSource(lead).custom,
    );
    const [entryAt, setEntryAt] = useState<Date | undefined>(
        lead ? asDate(lead.enteredAt) : today,
    );
    const [dateOpen, setDateOpen] = useState(false);

    const [stage, setStage] = useState(lead?.stage ?? initialStage);
    const [thenOffer, setThenOffer] = useState(false);
    const [owner, setOwner] = useState(lead?.owner ?? '');

    const [contractMonths, setContractMonths] = useState(
        lead?.contractMonths ? String(lead.contractMonths) : '',
    );
    /* Undefined until picked: a new client's term then starts the day it
       became one, and an existing lead's starts today. */
    const [contractStart, setContractStart] = useState<Date | undefined>(
        lead?.contractStart ? asDate(lead.contractStart) : undefined,
    );
    const [contractOpen, setContractOpen] = useState(false);

    const [errors, setErrors] = useState<Errors>({});
    const officeError =
        location.touched && invalidCoordinates
            ? coordinateMessage
            : (errors.office_lat ?? errors.office_lng);
    const [saving, setSaving] = useState(false);

    const numericValue = Number(value.replace(/\D/g, ''));

    /* Only a signed client has a contract; before that the section stays
       hidden, and nothing it held is sent. */
    const evidence = stage !== lead?.stage ? requirements[stage] : undefined;
    const signed = SIGNED_STAGES.includes(stage);
    const months = signed ? Number(contractMonths) : 0;
    const startDate = contractStart ?? (lead ? today : (entryAt ?? today));
    const fullName = company ? `${entity} ${company}`.trim() : '';

    /*
     | Opened from the Client page: same form, but the copy says what it is
     | doing, and the way back leads to where the client will appear.
     */
    const creatingClient = lead === null && initialStage === 'client';
    const forLetter = lead === null && after === 'surat';
    const back = forLetter
        ? lettersCreate()
        : creatingClient
          ? clients()
          : leads();
    const backLabel = forLetter
        ? 'Buat surat'
        : creatingClient
          ? 'Client'
          : 'Leads';
    /*
     | An offer goes to someone not yet sent one: a new lead still before
     | Proposal. Issuing it is what moves the lead there, so starting the lead
     | at Proposal or later would leave the offer with nothing to do.
     */
    const stageIndex = stages.findIndex((item) => item.key === stage);
    const proposalIndex = stages.findIndex((item) => item.key === 'proposal');
    const canOffer =
        can('letters') &&
        !lead &&
        after !== 'surat' &&
        offer !== null &&
        stageIndex < proposalIndex;
    const offering = canOffer && thenOffer;

    const saveLabel = saving
        ? 'Menyimpan…'
        : location.loading
          ? 'Mencari lokasi…'
          : offering
            ? 'Simpan & buat penawaran'
            : lead
              ? 'Simpan Perubahan'
              : creatingClient
                ? 'Simpan Client'
                : 'Simpan Lead';

    /*
     | The source is picked, not typed: a published piece from the calendar,
     | so the chain back to it is a real link. A piece since pulled from the
     | calendar stays selectable for the lead that came from it.
     */
    const sourceOptions: ContentOption[] =
        channel && channel !== 'whatsapp'
            ? [
                  ...(contents[channel] ?? []),
                  ...(lead?.contentId &&
                  lead.channel === channel &&
                  !(contents[channel] ?? []).some(
                      (item) => item.id === lead.contentId,
                  )
                      ? [{ id: lead.contentId, title: lead.source ?? '' }]
                      : []),
              ]
            : [];
    const pickedContent = sourceOptions.find(
        (item) => String(item.id) === sourcePick,
    );
    const resolvedSource =
        sourcePick === CUSTOM_SOURCE
            ? customSource.trim()
            : pickedContent
              ? pickedContent.title
              : channel === 'whatsapp'
                ? sourcePick
                : '';
    const contentId = pickedContent?.id ?? null;
    const sourceHint = !channel
        ? 'Pilih channel dulu untuk melihat daftar kontennya.'
        : channel !== 'whatsapp' && sourceOptions.length === 0
          ? 'Belum ada konten tayang di channel ini. Pilih Lainnya dan tulis judulnya.'
          : undefined;

    const submit = (event: React.FormEvent) => {
        event.preventDefault();

        if (location.loading || saving || review) {
            return;
        }

        const next: Errors = {};

        if (invalidCoordinates) {
            next.office = coordinateMessage;
            location.setTouched(true);
        }

        if (!company.trim()) {
            next.company = 'Nama client wajib diisi.';
        }

        if (!channel) {
            next.channel = 'Pilih dari mana lead ini datang.';
        }

        if (!selected.length && !legacyService) {
            next.service = 'Pilih minimal satu layanan utama.';
        }

        if (email && !/^\S+@\S+\.\S+$/.test(email)) {
            next.email = 'Format email belum benar.';
        }

        if (evidence && !attachments.length) {
            next.files = evidence.label + ' wajib dilampirkan untuk tahap ini.';
            document.getElementById('attachments')?.focus();
        }

        setErrors(next);

        if (selected.some((group) => group.error)) {
            const field = event.currentTarget.querySelector<HTMLInputElement>(
                '[data-subservice][aria-invalid="true"]',
            );
            const section = field?.closest('details');

            if (section) {
                section.open = true;
            }

            field?.focus();

            return;
        }

        if (Object.keys(next).length > 0) {
            toast.error('Beberapa isian belum lengkap', {
                description: 'Yang perlu diperbaiki ditandai merah.',
            });

            return;
        }

        if (duplicates.result) {
            setReview(duplicates.result);

            return;
        }

        save();
    };

    const save = (confirmation?: string) => {
        setReview(null);
        let receivedMatches = false;
        const payload = {
            duplicate_confirmation: confirmation ?? '',
            entity,
            company: company.trim(),
            pic: pic.trim(),
            pic_role: role.trim(),
            phone: phone.trim(),
            email: email.trim(),
            npwp: npwp.trim(),
            address: address.trim(),
            city: city.trim(),
            office_lat: office?.lat ?? '',
            office_lng: office?.lng ?? '',
            office_precision: location.precision ?? '',
            channel,
            source: resolvedSource,
            content_id: contentId ?? '',
            entered_at: toIso(entryAt ?? today),
            ...(selected.length
                ? { services: servicePayload(services, selected) }
                : { service: legacyService }),
            value: numericValue,
            contract_months: months > 0 ? months : '',
            contract_start: months > 0 ? toIso(startDate) : '',
            note: note.trim(),
            stage,
            owner: owner.trim(),
            files: attachments.map((item) => item.file),
            after: offering ? 'penawaran' : (after ?? ''),
        };

        router.post(
            lead ? leadsUpdate(lead.id).url : leadsStore().url,
            payload,
            {
                forceFormData: true,
                onStart: () => setSaving(true),
                onFinish: () => setSaving(false),
                onFlash: (flash) => {
                    // The live lookup can miss a record created just before this save.
                    if (flash.leadDuplicates) {
                        const latest = flash.leadDuplicates as DuplicateCheck;
                        receivedMatches = true;
                        duplicates.updateFromSave(latest);
                        setReview(latest);
                    }
                },
                onError: (serverErrors) => {
                    if (serverErrors.duplicates && receivedMatches) {
                        return;
                    }

                    setErrors({
                        ...serverErrors,
                        files:
                            serverErrors.files ??
                            Object.entries(serverErrors).find(([key]) =>
                                key.startsWith('files.'),
                            )?.[1],
                        service:
                            serverErrors.service ??
                            Object.entries(serverErrors).find(
                                ([key]) =>
                                    key === 'services' ||
                                    key.startsWith('services.'),
                            )?.[1],
                    });

                    toast.error('Belum bisa disimpan', {
                        description:
                            Object.values(serverErrors)[0] ??
                            'Periksa lagi isiannya.',
                    });
                },
            },
        );
    };

    return (
        <>
            <Head
                title={
                    lead
                        ? `Ubah ${lead.company}`
                        : creatingClient
                          ? 'Tambah Client'
                          : 'Tambah Lead'
                }
            />

            <form
                onSubmit={submit}
                noValidate
                className="animate-settle flex flex-1 flex-col gap-6 p-4 sm:p-6"
            >
                <div className="flex flex-wrap items-end justify-between gap-4">
                    <div>
                        <Link
                            href={back}
                            className="inline-flex items-center gap-1.5 text-xs font-bold text-muted-foreground transition-colors hover:text-primary-deep"
                        >
                            <ArrowLeft
                                className="size-3.5"
                                strokeWidth={2.5}
                                aria-hidden
                            />
                            Kembali ke {backLabel}
                        </Link>
                        <h1 className="mt-2 text-2xl font-extrabold tracking-[-0.03em] sm:text-[1.5625rem]">
                            {lead
                                ? 'Ubah Lead'
                                : creatingClient
                                  ? 'Tambah Client'
                                  : 'Tambah Lead'}
                        </h1>
                        <p className="mt-1 text-sm text-muted-foreground">
                            {lead
                                ? `Mengubah ${[lead.entity, lead.company].filter(Boolean).join(' ')}. Perpindahan tahap dari sini tercatat di perjalanan lead.`
                                : creatingClient
                                  ? 'Client yang sudah berjalan sebelum sistem ini dipakai. Ia masuk langsung ke tahap Client aktif, terhitung sejak tanggal yang dipilih di bawah.'
                                  : 'Isi nama client, asal lead, dan layanan. Detail lainnya bisa dilengkapi nanti.'}
                        </p>
                    </div>

                    <div className="hidden gap-2.5 sm:flex sm:flex-wrap">
                        <Button
                            size="lg"
                            type="submit"
                            className="shadow-teal"
                            disabled={saving || location.loading}
                        >
                            <Check strokeWidth={2.5} aria-hidden />
                            {saveLabel}
                        </Button>
                        <Button size="lg" variant="outline" asChild>
                            <Link href={back}>Batal</Link>
                        </Button>
                    </div>
                </div>

                <div className="grid gap-5 xl:grid-cols-[1.6fr_1fr] xl:items-start">
                    <div className="flex min-w-0 flex-col gap-5">
                        <FormSection
                            title="Client"
                            description="Nama client dan kontak yang bisa dihubungi."
                        >
                            <Field
                                id="entity"
                                label="Badan usaha"
                                optional
                                error={errors.entity}
                            >
                                <Select
                                    value={entity}
                                    onValueChange={(value) =>
                                        setEntity(value === 'none' ? '' : value)
                                    }
                                >
                                    <SelectTrigger
                                        id="entity"
                                        className="w-full"
                                        aria-invalid={Boolean(errors.entity)}
                                        aria-describedby={
                                            errors.entity
                                                ? 'entity-error'
                                                : undefined
                                        }
                                    >
                                        <SelectValue placeholder="Pilih badan usaha" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="none">
                                            Kosongkan pilihan
                                        </SelectItem>
                                        {ENTITIES.map((item) => (
                                            <SelectItem key={item} value={item}>
                                                {item}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </Field>

                            <Field
                                id="company"
                                label="Nama client"
                                error={errors.company}
                                hint={
                                    entity
                                        ? `Tidak perlu menulis ${entity} lagi di nama client.`
                                        : 'Nama ditampilkan tanpa awalan.'
                                }
                            >
                                <Input
                                    id="company"
                                    maxLength={120}
                                    value={company}
                                    onChange={(event) =>
                                        setCompany(event.target.value)
                                    }
                                    placeholder="Sinar Rejeki"
                                    aria-invalid={Boolean(errors.company)}
                                    aria-describedby={
                                        errors.company
                                            ? 'company-error'
                                            : 'company-hint'
                                    }
                                />
                            </Field>

                            <Field
                                id="pic"
                                label="PIC di sisi client"
                                optional
                                error={errors.pic}
                            >
                                <Input
                                    id="pic"
                                    value={pic}
                                    onChange={(event) =>
                                        setPic(event.target.value)
                                    }
                                    placeholder="Dewi Wijaya"
                                    aria-invalid={Boolean(errors.pic)}
                                    aria-describedby={
                                        errors.pic ? 'pic-error' : undefined
                                    }
                                />
                            </Field>

                            <Field id="role" label="Jabatan PIC" optional>
                                <Input
                                    id="role"
                                    value={role}
                                    onChange={(event) =>
                                        setRole(event.target.value)
                                    }
                                    placeholder="Finance Manager"
                                />
                            </Field>

                            <Field
                                id="phone"
                                label="Telepon / WhatsApp"
                                optional
                            >
                                <Input
                                    id="phone"
                                    maxLength={40}
                                    type="tel"
                                    inputMode="tel"
                                    value={phone}
                                    onChange={(event) =>
                                        setPhone(event.target.value)
                                    }
                                    placeholder="0812 3456 7890"
                                />
                            </Field>

                            <Field
                                id="email"
                                label="Email"
                                optional
                                error={errors.email}
                            >
                                <Input
                                    id="email"
                                    maxLength={120}
                                    type="email"
                                    value={email}
                                    onChange={(event) =>
                                        setEmail(event.target.value)
                                    }
                                    placeholder="dewi@sinarrejeki.co.id"
                                    aria-invalid={Boolean(errors.email)}
                                    aria-describedby={
                                        errors.email ? 'email-error' : undefined
                                    }
                                />
                            </Field>

                            <Field
                                id="npwp"
                                label="NPWP"
                                optional
                                hint="Boleh dikosongkan sampai masuk tahap Proposal."
                                className="sm:col-span-2"
                            >
                                <Input
                                    id="npwp"
                                    maxLength={30}
                                    inputMode="numeric"
                                    value={npwp}
                                    onChange={(event) =>
                                        setNpwp(event.target.value)
                                    }
                                    placeholder="00.000.000.0-000.000"
                                    aria-describedby="npwp-hint"
                                />
                            </Field>

                            <DuplicateNotice {...duplicates} />
                        </FormSection>

                        <OfficeLocation
                            location={location}
                            error={officeError}
                        />

                        <FormSection
                            title="Asal lead"
                            description="Konten mana yang membawanya masuk. Ini yang membuat performa konten bisa ditelusuri sampai ke client."
                        >
                            <Field
                                id="channel"
                                label="Channel"
                                error={errors.channel}
                            >
                                <Select
                                    value={channel}
                                    onValueChange={(next) => {
                                        setChannel(next as ChannelKey);
                                        setSourcePick('');
                                        setCustomSource('');
                                    }}
                                >
                                    <SelectTrigger
                                        id="channel"
                                        className="w-full"
                                        aria-invalid={Boolean(errors.channel)}
                                    >
                                        <SelectValue placeholder="Pilih channel" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {(
                                            Object.keys(
                                                CHANNEL_LABELS,
                                            ) as ChannelKey[]
                                        ).map((key) => (
                                            <SelectItem key={key} value={key}>
                                                <ChannelIcon channel={key} />
                                                {CHANNEL_LABELS[key]}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </Field>

                            <Field
                                id="source"
                                label={
                                    channel === 'whatsapp'
                                        ? 'Jalur masuk'
                                        : 'Konten yang membawanya'
                                }
                                optional
                                hint={sourceHint}
                            >
                                <Select
                                    value={sourcePick}
                                    onValueChange={setSourcePick}
                                    disabled={!channel}
                                >
                                    <SelectTrigger
                                        id="source"
                                        className="w-full"
                                        aria-describedby={
                                            sourceHint
                                                ? 'source-hint'
                                                : undefined
                                        }
                                    >
                                        <SelectValue
                                            placeholder={
                                                channel === 'whatsapp'
                                                    ? 'Pilih jalur masuk'
                                                    : 'Pilih konten'
                                            }
                                        />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {channel === 'whatsapp'
                                            ? WHATSAPP_SOURCES.map((title) => (
                                                  <SelectItem
                                                      key={title}
                                                      value={title}
                                                  >
                                                      {title}
                                                  </SelectItem>
                                              ))
                                            : sourceOptions.map((item) => (
                                                  <SelectItem
                                                      key={item.id}
                                                      value={String(item.id)}
                                                  >
                                                      {item.title}
                                                  </SelectItem>
                                              ))}
                                        <SelectItem value={CUSTOM_SOURCE}>
                                            Lainnya…
                                        </SelectItem>
                                    </SelectContent>
                                </Select>
                            </Field>

                            {sourcePick === CUSTOM_SOURCE ? (
                                <Field
                                    id="custom-source"
                                    label="Sebutkan asalnya"
                                    optional
                                    className="sm:col-span-2"
                                    hint="Konten yang belum ada di kalender, atau jalur lain yang belum tercatat."
                                >
                                    <Input
                                        id="custom-source"
                                        value={customSource}
                                        onChange={(event) =>
                                            setCustomSource(event.target.value)
                                        }
                                        placeholder="Webinar Coretax, Mei 2026"
                                        autoFocus
                                        aria-describedby="custom-source-hint"
                                    />
                                </Field>
                            ) : null}

                            <Field
                                id="entry"
                                label={
                                    creatingClient
                                        ? 'Client sejak'
                                        : 'Tanggal masuk'
                                }
                                className="sm:col-span-2"
                                error={errors.entered_at}
                            >
                                <Popover
                                    open={dateOpen}
                                    onOpenChange={setDateOpen}
                                >
                                    <PopoverTrigger asChild>
                                        <button
                                            type="button"
                                            id="entry"
                                            className="flex h-9 w-full items-center gap-2 rounded-md border border-input bg-transparent px-3 text-left text-sm shadow-xs transition-[color,box-shadow] outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
                                        >
                                            <CalendarDays
                                                className="size-4 shrink-0 text-muted-foreground"
                                                strokeWidth={1.75}
                                                aria-hidden
                                            />
                                            {entryAt
                                                ? dateLabel.format(entryAt)
                                                : 'Pilih tanggal'}
                                        </button>
                                    </PopoverTrigger>
                                    <PopoverContent
                                        align="start"
                                        className="w-auto p-3"
                                    >
                                        <Calendar
                                            mode="single"
                                            selected={entryAt}
                                            onSelect={(date) => {
                                                setEntryAt(date);
                                                setDateOpen(false);
                                            }}
                                            disabled={{ after: today }}
                                            defaultMonth={entryAt}
                                            autoFocus
                                        />
                                    </PopoverContent>
                                </Popover>
                            </Field>
                        </FormSection>

                        <FormSection
                            title="Kebutuhan"
                            description="Pilih satu atau beberapa layanan utama. Untuk sublayanan, pilih dari daftar atau ketik sendiri."
                        >
                            <ServicePicker
                                catalog={services}
                                groups={selected}
                                legacy={legacyService}
                                error={errors.service}
                                onChange={(main, input) => {
                                    setChoices((current) => {
                                        const next = { ...current };

                                        if (input) {
                                            next[main] = input;
                                        } else {
                                            delete next[main];
                                        }

                                        return next;
                                    });

                                    if (errors.service) {
                                        setErrors((current) => ({
                                            ...current,
                                            service: undefined,
                                        }));
                                    }
                                }}
                            />

                            <div className="@container min-w-0 border-t border-border pt-4 sm:col-span-2">
                                <Field
                                    id="value"
                                    label="Estimasi nilai"
                                    optional
                                    className="@min-[32rem]:grid @min-[32rem]:grid-cols-2 @min-[32rem]:gap-x-4 @min-[32rem]:gap-y-1"
                                    hint={estimateHint(numericValue)}
                                    error={errors.value}
                                >
                                    <label
                                        htmlFor="value"
                                        className={cn(
                                            'flex h-12 min-w-0 cursor-text self-stretch overflow-hidden rounded-md border border-input transition-colors focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/30 @min-[32rem]:row-span-2 @min-[32rem]:self-center',
                                            errors.value &&
                                                'border-destructive focus-within:border-destructive focus-within:ring-destructive/20',
                                        )}
                                    >
                                        <span
                                            aria-hidden
                                            className="flex w-12 shrink-0 items-center justify-center border-r border-input bg-neutral-soft text-sm font-bold text-secondary-foreground"
                                        >
                                            Rp
                                        </span>
                                        <Input
                                            id="value"
                                            inputMode="numeric"
                                            value={value}
                                            onChange={(event) => {
                                                setValue(
                                                    thousands(
                                                        event.target.value.replace(
                                                            /\D/g,
                                                            '',
                                                        ),
                                                    ),
                                                );

                                                if (errors.value) {
                                                    setErrors((current) => ({
                                                        ...current,
                                                        value: undefined,
                                                    }));
                                                }
                                            }}
                                            placeholder="0"
                                            className="h-full flex-1 rounded-none border-0 px-3 text-right text-lg font-bold shadow-none placeholder:font-medium focus-visible:ring-0 aria-invalid:ring-0 md:text-lg"
                                            data-numeric
                                            aria-invalid={!!errors.value}
                                            aria-describedby={
                                                errors.value
                                                    ? 'value-error'
                                                    : 'value-hint'
                                            }
                                        />
                                    </label>
                                </Field>
                            </div>

                            {lead || !can('leads') ? null : (
                                <Field
                                    id="note"
                                    label="Catatan awal"
                                    optional
                                    className="sm:col-span-2"
                                    hint="Apa yang ditanyakan, kapan mau mulai, kendala yang disebut."
                                >
                                    <Textarea
                                        id="note"
                                        value={note}
                                        onChange={(event) =>
                                            setNote(event.target.value)
                                        }
                                        placeholder="Menanyakan biaya penyusunan SPT Badan untuk tahun buku 2025…"
                                        aria-describedby="note-hint"
                                    />
                                </Field>
                            )}

                            {can('leads') && (
                                <Field
                                    id="attachments"
                                    label={evidence?.label ?? 'Lampiran'}
                                    optional={!evidence}
                                    className="sm:col-span-2"
                                    error={errors.files}
                                    hint={
                                        evidence?.hint ??
                                        (lead
                                            ? 'Berkas baru masuk sebagai catatan. Lampiran lama tetap di halaman lead.'
                                            : undefined)
                                    }
                                >
                                    <div
                                        tabIndex={-1}
                                        id="attachments"
                                        className="scroll-mt-24 rounded-lg focus-visible:ring-2 focus-visible:ring-ring"
                                        aria-describedby={
                                            errors.files
                                                ? 'attachments-error'
                                                : undefined
                                        }
                                    >
                                        <AttachmentField
                                            hint={
                                                evidence
                                                    ? 'PDF, JPG, PNG, atau WebP · Maksimal 10 MB per berkas'
                                                    : undefined
                                            }
                                            items={attachments}
                                            onChange={(items) => {
                                                setAttachments(items);
                                                setErrors((prev) => ({
                                                    ...prev,
                                                    files: undefined,
                                                }));
                                            }}
                                        />
                                    </div>
                                </Field>
                            )}
                        </FormSection>

                        <FormSection
                            title="Penanganan"
                            description="Di mana lead ini masuk ke papan, dan siapa yang memegangnya."
                        >
                            <Field
                                id="stage"
                                label={lead ? 'Tahap' : 'Tahap awal'}
                                hint={
                                    evidence
                                        ? `Lampirkan ${evidence.label.toLowerCase()} di bagian sebelumnya.`
                                        : lead
                                          ? 'Mengubah tahap di sini mencatat perpindahan hari ini.'
                                          : creatingClient
                                            ? 'Kerja samanya sudah berjalan, jadi langsung Client aktif. Turunkan kalau ternyata masih proses.'
                                            : 'Biasanya Lead. Naikkan kalau sudah pernah dihubungi.'
                                }
                            >
                                <Select
                                    value={stage}
                                    onValueChange={(value) => {
                                        setStage(value);
                                        setErrors((prev) => ({
                                            ...prev,
                                            files: undefined,
                                        }));
                                    }}
                                >
                                    <SelectTrigger
                                        id="stage"
                                        className="w-full"
                                        aria-describedby="stage-hint"
                                    >
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {stages.map((item) => (
                                            <SelectItem
                                                key={item.key}
                                                value={item.key}
                                            >
                                                <span
                                                    className={cn(
                                                        'size-2 shrink-0 rounded-full',
                                                        STAGE_DOT[item.key],
                                                    )}
                                                />
                                                {item.label}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </Field>

                            <Field id="owner" label="Penanggung jawab" optional>
                                <Select value={owner} onValueChange={setOwner}>
                                    <SelectTrigger
                                        id="owner"
                                        className="w-full"
                                    >
                                        <SelectValue placeholder="Belum ditentukan" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {team.map((member) => (
                                            <SelectItem
                                                key={member.name}
                                                value={member.name}
                                            >
                                                {member.name}
                                                {/* What they are holding, not
                                                    a share of a capacity the
                                                    app cannot yet state. */}
                                                <span className="ml-auto text-xs text-muted-foreground">
                                                    {member.hasAccount
                                                        ? ''
                                                        : 'tanpa akun · '}
                                                    {member.active} konten
                                                </span>
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </Field>

                            {canOffer ? (
                                <label className="flex items-start gap-3 rounded-lg bg-primary-soft p-3.5 sm:col-span-2">
                                    <Checkbox
                                        checked={thenOffer}
                                        onCheckedChange={(checked) =>
                                            setThenOffer(checked === true)
                                        }
                                        className="mt-0.5 bg-card"
                                    />
                                    <span className="min-w-0">
                                        <span className="flex items-center gap-1.5 text-[0.8438rem] font-bold text-primary-deep">
                                            <FileText
                                                className="size-3.5"
                                                strokeWidth={2.5}
                                                aria-hidden
                                            />
                                            Langsung buat {offer}
                                        </span>
                                        <span className="mt-1 block text-xs leading-relaxed text-secondary-foreground">
                                            Setelah disimpan, draft suratnya
                                            langsung dibuka dengan client ini.
                                            Begitu surat terbit, lead pindah ke
                                            Proposal dengan PDF-nya terlampir.
                                        </span>
                                    </span>
                                </label>
                            ) : null}
                        </FormSection>

                        {signed ? (
                            <FormSection
                                title="Kontrak"
                                description="Berapa lama kerja samanya berjalan. Client on spot, yang dikerjakan sekali, tidak punya durasi."
                            >
                                <Field
                                    id="contract-months"
                                    label="Durasi kontrak"
                                    optional
                                    error={errors.contract_months}
                                    hint={
                                        months > 0
                                            ? `${contractLength(months)}, berakhir ${dateLabel.format(contractEnd(startDate, months))}.`
                                            : 'Kosongkan untuk client on spot.'
                                    }
                                >
                                    <div className="relative">
                                        <Input
                                            id="contract-months"
                                            inputMode="numeric"
                                            value={contractMonths}
                                            onChange={(event) =>
                                                setContractMonths(
                                                    event.target.value
                                                        .replace(/\D/g, '')
                                                        .slice(0, 3),
                                                )
                                            }
                                            placeholder="On spot"
                                            className="pr-16"
                                            aria-invalid={Boolean(
                                                errors.contract_months,
                                            )}
                                            aria-describedby={
                                                errors.contract_months
                                                    ? 'contract-months-error'
                                                    : 'contract-months-hint'
                                            }
                                        />
                                        <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm font-semibold text-muted-foreground">
                                            bulan
                                        </span>
                                    </div>
                                    <div className="flex flex-wrap gap-1.5">
                                        {[0, ...CONTRACT_PRESETS].map(
                                            (preset) => {
                                                const active =
                                                    preset === months;

                                                return (
                                                    <button
                                                        key={preset}
                                                        type="button"
                                                        aria-pressed={active}
                                                        onClick={() =>
                                                            setContractMonths(
                                                                preset === 0
                                                                    ? ''
                                                                    : String(
                                                                          preset,
                                                                      ),
                                                            )
                                                        }
                                                        className={cn(
                                                            'rounded-full px-2.5 py-1 text-xs font-bold transition-colors',
                                                            active
                                                                ? 'bg-primary-soft text-primary-deep'
                                                                : 'bg-neutral-soft text-secondary-foreground hover:bg-accent',
                                                        )}
                                                    >
                                                        {preset === 0
                                                            ? 'On spot'
                                                            : contractLength(
                                                                  preset,
                                                              )}
                                                    </button>
                                                );
                                            },
                                        )}
                                    </div>
                                </Field>

                                {months > 0 ? (
                                    <Field
                                        id="contract-start"
                                        label="Mulai kontrak"
                                        error={errors.contract_start}
                                    >
                                        <Popover
                                            open={contractOpen}
                                            onOpenChange={setContractOpen}
                                        >
                                            <PopoverTrigger asChild>
                                                <button
                                                    type="button"
                                                    id="contract-start"
                                                    className="flex h-9 w-full items-center gap-2 rounded-md border border-input bg-transparent px-3 text-left text-sm shadow-xs transition-[color,box-shadow] outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
                                                >
                                                    <CalendarDays
                                                        className="size-4 shrink-0 text-muted-foreground"
                                                        strokeWidth={1.75}
                                                        aria-hidden
                                                    />
                                                    {dateLabel.format(
                                                        startDate,
                                                    )}
                                                </button>
                                            </PopoverTrigger>
                                            <PopoverContent
                                                align="start"
                                                className="w-auto p-3"
                                            >
                                                <Calendar
                                                    mode="single"
                                                    selected={startDate}
                                                    onSelect={(date) => {
                                                        setContractStart(date);
                                                        setContractOpen(false);
                                                    }}
                                                    defaultMonth={startDate}
                                                    autoFocus
                                                />
                                            </PopoverContent>
                                        </Popover>
                                    </Field>
                                ) : null}
                            </FormSection>
                        ) : null}
                    </div>

                    {/* Consequence, not decoration: the card the form is building. */}
                    <aside className="xl:sticky xl:top-6">
                        <div className="rounded-xl border border-border bg-card p-5 shadow-lift">
                            <h2 className="flex items-center gap-1.5 text-[0.6875rem] font-bold tracking-[0.1em] text-muted-foreground uppercase">
                                <Info
                                    className="size-3.5"
                                    strokeWidth={2.5}
                                    aria-hidden
                                />
                                Tampil di papan
                            </h2>

                            <div className="mt-3.5 rounded-lg border border-border bg-card px-3.5 py-3 shadow-lift">
                                <p className="flex items-start gap-2">
                                    <span className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-neutral-soft py-0.5 pr-2.5 pl-1.5 text-[0.6875rem] font-bold text-secondary-foreground">
                                        {channel ? (
                                            <>
                                                <ChannelIcon
                                                    channel={channel}
                                                />
                                                {CHANNEL_LABELS[channel]}
                                            </>
                                        ) : (
                                            'Channel belum dipilih'
                                        )}
                                    </span>
                                </p>

                                <h3
                                    className={cn(
                                        'mt-2 line-clamp-2 text-sm leading-snug font-bold',
                                        !fullName && 'text-muted-foreground',
                                    )}
                                >
                                    {fullName || 'Nama client'}
                                </h3>

                                <p className="mt-1 truncate text-xs text-muted-foreground">
                                    {resolvedSource || 'Konten belum dipilih'}
                                </p>

                                <p className="mt-3 flex items-center gap-2 border-t border-border pt-2.5 text-xs">
                                    <span className="min-w-0 truncate text-muted-foreground">
                                        <span
                                            className="font-bold text-foreground"
                                            data-numeric
                                        >
                                            {numericValue > 0
                                                ? shortRupiah(numericValue)
                                                : 'Rp —'}
                                        </span>
                                        {pic.trim() && ` · ${pic.trim()}`}
                                    </span>
                                    <span className="ml-auto shrink-0 text-muted-foreground">
                                        {lead ? '' : '0 hari'}
                                    </span>
                                </p>
                            </div>

                            <dl className="mt-4 flex flex-col gap-2.5 text-xs">
                                <div className="flex items-baseline justify-between gap-3">
                                    <dt className="text-muted-foreground">
                                        Masuk ke kolom
                                    </dt>
                                    <dd className="inline-flex items-center gap-1.5 font-bold">
                                        <span
                                            className={cn(
                                                'size-2 rounded-full',
                                                STAGE_DOT[stage],
                                            )}
                                            aria-hidden
                                        />
                                        {stageLabels[stage]}
                                    </dd>
                                </div>
                                <div className="flex items-baseline justify-between gap-3">
                                    <dt className="text-muted-foreground">
                                        Layanan
                                    </dt>
                                    <dd className="min-w-0 space-y-2 text-right font-bold">
                                        {selected.length
                                            ? selected.map(
                                                  ({ main, subservices }) => (
                                                      <div key={main}>
                                                          {main}
                                                          {subservices.length >
                                                              0 && (
                                                              <div className="mt-0.5 text-xs font-medium wrap-anywhere text-muted-foreground">
                                                                  {subservices.join(
                                                                      ', ',
                                                                  )}
                                                              </div>
                                                          )}
                                                      </div>
                                                  ),
                                              )
                                            : legacyService || '—'}
                                    </dd>
                                </div>
                                {signed ? (
                                    <div className="flex items-baseline justify-between gap-3">
                                        <dt className="text-muted-foreground">
                                            Kontrak
                                        </dt>
                                        <dd className="truncate font-bold">
                                            {months > 0
                                                ? contractLength(months)
                                                : 'On spot'}
                                        </dd>
                                    </div>
                                ) : null}
                                <div className="flex items-baseline justify-between gap-3">
                                    <dt className="text-muted-foreground">
                                        Penanggung jawab
                                    </dt>
                                    <dd className="truncate font-bold">
                                        {owner || 'Belum ditentukan'}
                                    </dd>
                                </div>
                                <div className="flex items-baseline justify-between gap-3">
                                    <dt className="text-muted-foreground">
                                        Lampiran
                                    </dt>
                                    <dd className="font-bold" data-numeric>
                                        {attachments.length > 0
                                            ? `${attachments.length} berkas`
                                            : '—'}
                                    </dd>
                                </div>
                                <div className="flex items-baseline justify-between gap-3">
                                    <dt className="text-muted-foreground">
                                        Lokasi kantor
                                    </dt>
                                    <dd className="truncate font-bold">
                                        {office
                                            ? city || 'Titik ditandai'
                                            : 'Belum ditandai'}
                                    </dd>
                                </div>
                            </dl>

                            <p className="mt-4 border-t border-border pt-3.5 text-xs leading-relaxed text-muted-foreground">
                                {lead
                                    ? 'Perubahan berlaku begitu disimpan, termasuk di papan dan dashboard.'
                                    : offering
                                      ? `Setelah disimpan, lead masuk ke papan dan draft ${offer} langsung dibuka.`
                                      : creatingClient
                                        ? 'Setelah disimpan, client langsung tampil di daftar Client dan ikut terhitung di dashboard.'
                                        : 'Setelah disimpan, lead langsung masuk ke papan dan ikut terhitung di dashboard.'}
                            </p>
                        </div>
                    </aside>
                </div>

                {/* On a phone the save sits where the thumb already is, and
                    stays there however far down the form has been scrolled. */}
                <div className="sticky bottom-0 -mx-4 -mb-4 flex gap-2.5 border-t border-border bg-background px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:hidden">
                    <Button
                        size="lg"
                        type="submit"
                        className="flex-1 shadow-teal"
                        disabled={saving || location.loading}
                    >
                        <Check strokeWidth={2.5} aria-hidden />
                        {saveLabel}
                    </Button>
                    <Button size="lg" variant="outline" asChild>
                        <Link href={back}>Batal</Link>
                    </Button>
                </div>
            </form>
            {review && (
                <DuplicateReview
                    result={review}
                    editing={Boolean(lead)}
                    onCancel={() => setReview(null)}
                    onConfirm={save}
                />
            )}
        </>
    );
}

/**
 * The term's last day, as the server works it out: the same date so many
 * months on, held to the end of a shorter month, less one day.
 */
function contractEnd(start: Date, months: number): Date {
    const year = start.getFullYear();
    const month = start.getMonth() + months;
    const lastDay = new Date(year, month + 1, 0).getDate();

    return new Date(year, month, Math.min(start.getDate(), lastDay) - 1);
}

/** Dates travel as plain calendar days; the server never sees a timezone. */
function toIso(date: Date): string {
    return [
        date.getFullYear(),
        String(date.getMonth() + 1).padStart(2, '0'),
        String(date.getDate()).padStart(2, '0'),
    ].join('-');
}

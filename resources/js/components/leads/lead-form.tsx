import { Head, Link, router, usePage } from '@inertiajs/react';
import { ArrowLeft, CalendarDays, Check, FileText, Info } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { AttachmentField } from '@/components/leads/attachment-field';
import type { Attachment } from '@/components/leads/attachment-field';
import { ChannelIcon } from '@/components/leads/channel-icon';
import { Field, FormSection } from '@/components/leads/form-field';
import {
    formatOfficeCoordinates,
    parseOfficeCoordinates,
} from '@/components/leads/office-coordinates';
import type { OfficePoint } from '@/components/leads/office-coordinates';
import { OfficeMap } from '@/components/leads/office-map';
import { STAGE_DOT } from '@/components/leads/stage-mark';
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
    TODAY,
} from '@/data/leads';
import { usePipeline, useStageLabels } from '@/hooks/use-pipeline';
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

/** Chosen when the enquiry does not match any listed service. */
const CUSTOM_SERVICE = '__lainnya__';

const dateLabel = new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
});

export type EditableLead = {
    id: number;
    entity: string;
    company: string;
    pic: string;
    picRole: string | null;
    phone: string | null;
    email: string | null;
    npwp: string | null;
    address: string | null;
    city: string | null;
    office: OfficePoint;
    channel: ChannelKey;
    source: string | null;
    /** The piece on the calendar the source names, when it is one. */
    contentId: number | null;
    service: string;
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

export function LeadForm({
    lead,
    services,
    contents,
    initialStage = 'lead',
    after = null,
    offer = null,
}: {
    lead: EditableLead | null;
    services: string[];
    /** What is live on each publishing channel, from the calendar. */
    contents: Record<string, ContentOption[]>;
    /** Where a new lead starts. The Client page opens the form on 'client'. */
    initialStage?: string;
    /** 'surat' when opened from the letter form: saving goes back there. */
    after?: 'surat' | null;
    /** The offer template's name, when one exists to draft after saving. */
    offer?: string | null;
}) {
    const { stages } = usePipeline();
    const stageLabels = useStageLabels();

    /* The real team, shared on every page: accounts plus the names the work
       already carries. A hardcoded list would go stale the day somebody joins. */
    const team = usePage<SharedProps>().props.team ?? [];

    const [entity, setEntity] = useState(lead?.entity ?? 'PT');
    const [company, setCompany] = useState(lead?.company ?? '');
    const [npwp, setNpwp] = useState(lead?.npwp ?? '');
    const [pic, setPic] = useState(lead?.pic ?? '');
    const [role, setRole] = useState(lead?.picRole ?? '');
    const [phone, setPhone] = useState(lead?.phone ?? '');
    const [email, setEmail] = useState(lead?.email ?? '');

    const [address, setAddress] = useState(lead?.address ?? '');
    const [city, setCity] = useState(lead?.city ?? '');
    const [coordinates, setCoordinates] = useState(() => ({
        text: formatOfficeCoordinates(lead?.office ?? null),
        recenter: false,
    }));
    const [coordinatesTouched, setCoordinatesTouched] = useState(false);
    const office = parseOfficeCoordinates(coordinates.text);
    const invalidCoordinates =
        coordinates.text.trim() !== '' && office === null;
    const coordinateMessage =
        'Masukkan lintang dari -90 sampai 90 dan bujur dari -180 sampai 180, misalnya -0.5022, 117.1536.';

    // A service the firm has since renamed still has to edit cleanly.
    const listed = lead === null || services.includes(lead.service);

    const [service, setService] = useState(
        lead === null ? '' : listed ? lead.service : CUSTOM_SERVICE,
    );
    const [customService, setCustomService] = useState(
        lead === null || listed ? '' : lead.service,
    );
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
        lead ? asDate(lead.enteredAt) : TODAY,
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
        coordinatesTouched && invalidCoordinates
            ? coordinateMessage
            : (errors.office_lat ?? errors.office_lng);
    const [saving, setSaving] = useState(false);

    const numericValue = Number(value.replace(/\D/g, ''));

    /* Only a signed client has a contract; before that the section stays
       hidden, and nothing it held is sent. */
    const signed = SIGNED_STAGES.includes(stage);
    const months = signed ? Number(contractMonths) : 0;
    const startDate = contractStart ?? (lead ? TODAY : (entryAt ?? TODAY));
    const resolvedService =
        service === CUSTOM_SERVICE ? customService.trim() : service;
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
        !lead &&
        after !== 'surat' &&
        offer !== null &&
        stageIndex < proposalIndex;
    const offering = canOffer && thenOffer;

    const saveLabel = saving
        ? 'Menyimpan…'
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

        const next: Errors = {};

        if (invalidCoordinates) {
            next.office = coordinateMessage;
            setCoordinatesTouched(true);
        }

        if (!company.trim()) {
            next.company = 'Nama client wajib diisi.';
        }

        if (!pic.trim()) {
            next.pic = 'Sebutkan siapa yang dihubungi di sisi client.';
        }

        if (!channel) {
            next.channel = 'Pilih dari mana lead ini datang.';
        }

        if (!service) {
            next.service = 'Pilih layanan yang ditanyakan.';
        } else if (service === CUSTOM_SERVICE && !customService.trim()) {
            next.customService = 'Tuliskan nama layanannya.';
        }

        if (email && !/^\S+@\S+\.\S+$/.test(email)) {
            next.email = 'Format email belum benar.';
        }

        setErrors(next);

        if (Object.keys(next).length > 0) {
            toast.error('Beberapa isian belum lengkap', {
                description: 'Yang perlu diperbaiki ditandai merah.',
            });

            return;
        }

        const payload = {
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
            channel,
            source: resolvedSource,
            content_id: contentId ?? '',
            entered_at: toIso(entryAt ?? TODAY),
            service: resolvedService,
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
                onError: (serverErrors) => {
                    setErrors({
                        ...serverErrors,
                        customService:
                            service === CUSTOM_SERVICE
                                ? serverErrors.service
                                : undefined,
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
                                ? `Mengubah ${entity} ${lead.company}. Perpindahan tahap dari sini tercatat di perjalanan lead.`
                                : creatingClient
                                  ? 'Client yang sudah berjalan sebelum sistem ini dipakai. Ia masuk langsung ke tahap Client aktif, terhitung sejak tanggal yang dipilih di bawah.'
                                  : 'Hanya nama client, PIC, asal, dan layanan yang wajib — sisanya bisa dilengkapi belakangan.'}
                        </p>
                    </div>

                    <div className="hidden gap-2.5 sm:flex sm:flex-wrap">
                        <Button
                            size="lg"
                            type="submit"
                            className="shadow-teal"
                            disabled={saving}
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
                            description="Siapa yang menghubungi, dan atas nama badan usaha apa."
                        >
                            <Field id="entity" label="Badan usaha">
                                <Select
                                    value={entity}
                                    onValueChange={setEntity}
                                >
                                    <SelectTrigger
                                        id="entity"
                                        className="w-full"
                                    >
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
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
                                hint="Tanpa PT/CV — bagian itu sudah dipilih di sebelah."
                            >
                                <Input
                                    id="company"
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
                                    inputMode="numeric"
                                    value={npwp}
                                    onChange={(event) =>
                                        setNpwp(event.target.value)
                                    }
                                    placeholder="00.000.000.0-000.000"
                                    aria-describedby="npwp-hint"
                                />
                            </Field>
                        </FormSection>

                        <FormSection
                            title="Lokasi kantor"
                            description="Kalau client punya kantor yang bisa dikunjungi, tandai titiknya. Seluruh bagian ini opsional."
                        >
                            <Field
                                id="address"
                                label="Alamat kantor"
                                optional
                                className="sm:col-span-2"
                            >
                                <Input
                                    id="address"
                                    value={address}
                                    onChange={(event) =>
                                        setAddress(event.target.value)
                                    }
                                    placeholder="Jl. Ahmad Yani No. 12, Ruko Blok B"
                                />
                            </Field>

                            <Field id="city" label="Kota" optional>
                                <Input
                                    id="city"
                                    value={city}
                                    onChange={(event) =>
                                        setCity(event.target.value)
                                    }
                                    placeholder="Samarinda"
                                />
                            </Field>

                            <Field
                                id="office-coordinates"
                                label="Koordinat kantor"
                                optional
                                hint="Ketik atau tempel lintang, lalu bujur. Peta akan berpindah ke titiknya."
                                error={officeError}
                            >
                                <Input
                                    id="office-coordinates"
                                    value={coordinates.text}
                                    onChange={(event) =>
                                        setCoordinates({
                                            text: event.target.value,
                                            recenter: true,
                                        })
                                    }
                                    onBlur={() => setCoordinatesTouched(true)}
                                    placeholder="-0.5022, 117.1536"
                                    autoComplete="off"
                                    spellCheck={false}
                                    aria-invalid={Boolean(officeError)}
                                    aria-describedby={
                                        officeError
                                            ? 'office-coordinates-error'
                                            : 'office-coordinates-hint'
                                    }
                                />
                            </Field>
                            <OfficeMap
                                className="sm:col-span-2"
                                point={office}
                                recenter={coordinates.recenter}
                                onChange={(point) =>
                                    setCoordinates({
                                        text: formatOfficeCoordinates(point),
                                        recenter: false,
                                    })
                                }
                            />
                        </FormSection>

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
                                            disabled={{ after: TODAY }}
                                            defaultMonth={entryAt}
                                            autoFocus
                                        />
                                    </PopoverContent>
                                </Popover>
                            </Field>
                        </FormSection>

                        <FormSection
                            title="Kebutuhan"
                            description="Apa yang ditanyakan, dan seberapa besar potensinya."
                        >
                            <Field
                                id="service"
                                label="Layanan yang ditanyakan"
                                error={errors.service}
                            >
                                <Select
                                    value={service}
                                    onValueChange={setService}
                                >
                                    <SelectTrigger
                                        id="service"
                                        className="w-full"
                                        aria-invalid={Boolean(errors.service)}
                                    >
                                        <SelectValue placeholder="Pilih layanan" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {services.map((item) => (
                                            <SelectItem key={item} value={item}>
                                                {item}
                                            </SelectItem>
                                        ))}
                                        <SelectItem value={CUSTOM_SERVICE}>
                                            Lainnya…
                                        </SelectItem>
                                    </SelectContent>
                                </Select>
                            </Field>

                            {service === CUSTOM_SERVICE ? (
                                <Field
                                    id="custom-service"
                                    label="Nama layanan"
                                    error={errors.customService}
                                    hint="Tulis apa adanya; daftar di atas bisa ditambah nanti."
                                >
                                    <Input
                                        id="custom-service"
                                        value={customService}
                                        onChange={(event) =>
                                            setCustomService(event.target.value)
                                        }
                                        placeholder="Pendampingan pemeriksaan pajak"
                                        autoFocus
                                        aria-invalid={Boolean(
                                            errors.customService,
                                        )}
                                        aria-describedby={
                                            errors.customService
                                                ? 'custom-service-error'
                                                : 'custom-service-hint'
                                        }
                                    />
                                </Field>
                            ) : null}

                            <Field
                                id="value"
                                label="Estimasi nilai"
                                optional
                                hint={
                                    numericValue > 0
                                        ? `Terbaca ${shortRupiah(numericValue)}`
                                        : 'Perkiraan kasar sudah cukup; bisa diubah kapan saja.'
                                }
                            >
                                <div className="relative">
                                    <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm font-semibold text-muted-foreground">
                                        Rp
                                    </span>
                                    <Input
                                        id="value"
                                        inputMode="numeric"
                                        value={value}
                                        onChange={(event) =>
                                            setValue(
                                                thousands(
                                                    event.target.value.replace(
                                                        /\D/g,
                                                        '',
                                                    ),
                                                ),
                                            )
                                        }
                                        placeholder="65.000.000"
                                        className="pl-9"
                                        aria-describedby="value-hint"
                                    />
                                </div>
                            </Field>

                            {lead ? null : (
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

                            <Field
                                id="attachments"
                                label="Lampiran"
                                optional
                                className="sm:col-span-2"
                                hint={
                                    lead
                                        ? 'Berkas baru masuk sebagai catatan; lampiran lama tetap di halaman lead.'
                                        : undefined
                                }
                            >
                                <AttachmentField
                                    items={attachments}
                                    onChange={setAttachments}
                                />
                            </Field>
                        </FormSection>

                        <FormSection
                            title="Penanganan"
                            description="Di mana lead ini masuk ke papan, dan siapa yang memegangnya."
                        >
                            <Field
                                id="stage"
                                label={lead ? 'Tahap' : 'Tahap awal'}
                                hint={
                                    lead
                                        ? 'Mengubah tahap di sini mencatat perpindahan hari ini.'
                                        : creatingClient
                                          ? 'Kerja samanya sudah berjalan, jadi langsung Client aktif. Turunkan kalau ternyata masih proses.'
                                          : 'Biasanya Lead. Naikkan kalau sudah pernah dihubungi.'
                                }
                            >
                                <Select value={stage} onValueChange={setStage}>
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
                                        </span>{' '}
                                        · {pic || 'PIC'}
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
                                    <dd className="truncate font-bold">
                                        {resolvedService || '—'}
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
                        disabled={saving}
                    >
                        <Check strokeWidth={2.5} aria-hidden />
                        {saveLabel}
                    </Button>
                    <Button size="lg" variant="outline" asChild>
                        <Link href={back}>Batal</Link>
                    </Button>
                </div>
            </form>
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

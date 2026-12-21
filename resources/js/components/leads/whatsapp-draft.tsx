import { MessageCircle } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';

const templates = [
    {
        label: 'Kabar',
        body: 'Kami dari Kisantra ingin menindaklanjuti percakapan sebelumnya. Apakah ada yang bisa kami bantu?',
    },
    {
        label: 'Konsultasi',
        body: 'Kapan waktu yang nyaman untuk berdiskusi dengan tim Kisantra mengenai kebutuhan Anda?',
    },
    {
        label: 'Penawaran',
        body: 'Apakah penawaran dari Kisantra sudah sempat ditinjau? Kami siap menjelaskan jika ada pertanyaan.',
    },
    {
        label: 'Dokumen',
        body: 'Apakah ada kendala dalam menyiapkan dokumen yang kami minta? Tim Kisantra siap membantu.',
    },
];

export function whatsappUrl(phone: string) {
    const digits = phone.replace(/\D/g, '');
    const number =
        phone.trim().startsWith('+') || digits.startsWith('62')
            ? digits
            : '62' + digits.replace(/^0/, '');

    return 'https://wa.me/' + number;
}

export function WhatsAppDraft({
    phone,
    pic,
    company,
}: {
    phone: string;
    pic: string | null;
    company: string;
}) {
    const [open, setOpen] = useState(false);
    const [selected, setSelected] = useState(0);
    const greeting = pic ? 'Halo ' + pic + ', ' : 'Halo, ';
    const [message, setMessage] = useState(greeting + templates[0].body);

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <Button
                type="button"
                variant="outline"
                className="h-auto py-2.5 text-[0.8438rem] font-bold text-primary-deep"
                onClick={() => setOpen(true)}
            >
                Template WhatsApp
            </Button>
            <DialogContent className="bg-card">
                <DialogHeader className="pr-6">
                    <DialogTitle>Draf WhatsApp</DialogTitle>
                    <DialogDescription className="wrap-anywhere">
                        {company} · {phone}
                    </DialogDescription>
                </DialogHeader>
                <div className="flex flex-wrap gap-2">
                    {templates.map((item, index) => (
                        <button
                            key={item.label}
                            type="button"
                            aria-pressed={selected === index}
                            onClick={() => {
                                setMessage(greeting + item.body);
                                setSelected(index);
                            }}
                            className={cn(
                                'min-h-10 rounded-md border px-3 text-xs font-bold hover:border-primary',
                                selected === index &&
                                    'border-primary bg-primary-soft text-primary-deep',
                            )}
                        >
                            {item.label}
                        </button>
                    ))}
                </div>
                <Textarea
                    aria-label="Isi pesan"
                    className="min-h-28"
                    value={message}
                    onChange={(event) => setMessage(event.target.value)}
                    maxLength={1000}
                />
                <p className="text-xs leading-relaxed text-muted-foreground">
                    Periksa pesan dan nomor tujuan. Pesan baru terkirim setelah
                    kamu menekan Kirim di WhatsApp.
                </p>
                <DialogFooter>
                    <Button variant="outline" onClick={() => setOpen(false)}>
                        Tutup
                    </Button>
                    {message.trim() ? (
                        <Button asChild>
                            <a
                                href={
                                    whatsappUrl(phone) +
                                    '?text=' +
                                    encodeURIComponent(message.trim())
                                }
                                target="_blank"
                                rel="noopener noreferrer"
                            >
                                <MessageCircle aria-hidden />
                                Buka WhatsApp
                            </a>
                        </Button>
                    ) : (
                        <Button disabled>Buka WhatsApp</Button>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

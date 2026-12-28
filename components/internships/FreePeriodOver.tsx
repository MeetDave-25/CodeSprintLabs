'use client';

import React, { useEffect, useState } from 'react';
import { CheckCircle, Mail, MessageCircle, Send, X } from 'lucide-react';
import Button from '@/components/ui/Button';
import api from '@/lib/api';
import { CONTACT_EMAIL, WHATSAPP_NUMBER } from '@/lib/site-services';

/** Opens from the enroll button once the free internship period is over: contact the admin on the website or on WhatsApp. */
export default function FreePeriodOver({ internshipId, title, signedIn, phone: knownPhone, onClose }: {
    internshipId: string;
    title: string;
    signedIn: boolean;
    phone?: string;
    onClose: () => void;
}) {
    const [phone, setPhone] = useState('');
    const [message, setMessage] = useState('');
    const [sending, setSending] = useState(false);
    const [sent, setSent] = useState(false);
    const [error, setError] = useState('');

    // The saved number arrives after the page opens; never replace what the person typed.
    useEffect(() => { if (knownPhone) setPhone((p) => p || knownPhone); }, [knownPhone]);

    useEffect(() => {
        const prev = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
        window.addEventListener('keydown', onKey);
        return () => {
            document.body.style.overflow = prev;
            window.removeEventListener('keydown', onKey);
        };
    }, [onClose]);

    const whatsapp = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(`Hello, I want to join the "${title}" internship at CodeSprint Labs. Please share the details.`)}`;

    const send = async (e: React.FormEvent) => {
        e.preventDefault();
        setSending(true);
        setError('');
        try {
            await api.post(`/student/internship-interest/${internshipId}`, { phone, message });
            setSent(true);
        } catch (err: any) {
            setError(err?.response?.data?.message || 'Could not send your request. Please try again.');
        } finally {
            setSending(false);
        }
    };

    const inputCls = 'w-full rounded-lg border border-white/10 bg-white/5 px-4 py-3 text-base text-white placeholder-gray-500 focus:border-brand-500 focus:outline-none sm:text-sm';

    return (
        <div
            className="fixed inset-0 z-[110] flex items-end justify-center bg-black/80 backdrop-blur-sm sm:items-center sm:p-4"
            onClick={onClose}
            data-lenis-prevent
        >
        <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="free-over-title"
            onClick={(e) => e.stopPropagation()}
            className="relative max-h-[92dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-2xl border border-white/10 bg-[#111111] px-5 pb-6 pt-12 shadow-2xl sm:rounded-2xl sm:px-6"
        >
            <button onClick={onClose} className="absolute right-3 top-3 rounded-lg p-2 text-gray-400 hover:bg-white/10 hover:text-white" aria-label="Close">
                <X size={20} />
            </button>
            <h3 id="free-over-title" className="mb-2 text-center text-lg font-bold text-white">The free internship period is over</h3>
            <p className="mb-5 text-center text-sm text-gray-400">
                We got a huge response, thank you! If you still want to take this internship, please contact our admin.
            </p>
            {sent ? (
                <div role="status" className="rounded-xl bg-green-500/10 px-4 py-4 text-center ring-1 ring-green-500/30">
                    <CheckCircle size={26} className="mx-auto mb-2 text-green-400" />
                    <div className="font-semibold text-green-400">Request sent</div>
                    <p className="mt-1 text-sm text-gray-300">Our admin will contact you on {phone}.</p>
                </div>
            ) : signedIn ? (
                <form onSubmit={send} className="space-y-3">
                    <label className="block">
                        <span className="mb-1.5 block text-sm text-gray-300">Your phone number</span>
                        <input type="tel" autoComplete="tel" required maxLength={19} className={inputCls} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98765 43210" />
                    </label>
                    <label className="block">
                        <span className="mb-1.5 block text-sm text-gray-300">Message (optional)</span>
                        <textarea rows={2} maxLength={1000} className={inputCls} value={message} onChange={(e) => setMessage(e.target.value)} />
                    </label>
                    {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
                    <Button type="submit" className="w-full" isLoading={sending}>
                        <Send size={16} />
                        Send Request to Admin
                    </Button>
                </form>
            ) : (
                <Button className="w-full" href={`/auth/login?returnUrl=/internships/${internshipId}`}>Log in to send a request</Button>
            )}
            <div className="my-4 flex items-center gap-3 text-xs text-gray-500">
                <span className="h-px flex-1 bg-white/10" /> or <span className="h-px flex-1 bg-white/10" />
            </div>
            <a
                href={whatsapp}
                target="_blank"
                rel="noopener noreferrer"
                className="flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-green-500/40 bg-green-500/10 text-sm font-medium text-green-300 hover:bg-green-500/20"
            >
                <MessageCircle size={16} /> Chat on WhatsApp
            </a>
            <a
                href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(`Internship: ${title}`)}`}
                className="mt-4 flex items-center justify-center gap-2 text-sm text-gray-400 hover:text-white"
            >
                <Mail size={14} /> {CONTACT_EMAIL}
            </a>
        </div>
        </div>
    );
}

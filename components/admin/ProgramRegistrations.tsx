'use client';

import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Check, Copy, Link2, Mail, Phone, X } from 'lucide-react';
import Button from '@/components/ui/Button';
import api from '@/lib/api';

interface Registration {
    id: string; name: string; email: string; phone?: string; organisation?: string; message?: string;
    status?: string; lmsAddedAt?: string | null; created_at: string;
}
interface Invite { openUrl: string; setupUrl: string | null; published: boolean }

const STATUS: Record<string, { label: string; cls: string }> = {
    approved: { label: 'Approved', cls: 'bg-green-500/15 text-green-400' },
    rejected: { label: 'Rejected', cls: 'bg-red-500/15 text-red-400' },
    new: { label: 'New', cls: 'bg-blue-500/15 text-blue-400' },
};

const inviteText = (name: string, title: string, i: Invite) =>
    `Hi ${name},\n\nYour registration for "${title}" is approved, and you are added to it in the CodeSprint Labs learning portal (LMS).\n\n` +
    (i.setupUrl
        ? `Set your password and start here:\n${i.setupUrl}\n\nThis link is only for you. It works once and expires in 14 days.\n\nIf you have a codesprintlabs.com account with this email, you can also sign in with that password.`
        : `Sign in with your codesprintlabs.com email and password (or your LMS password) to start:\n${i.openUrl}`) +
    '\n\nCodeSprint Labs';

/** Who registered for a workshop / FDP. Approving adds them to the program in the LMS. */
export default function ProgramRegistrations({ program, onClose }: { program: { id: string; title: string; lmsUrl?: string }; onClose: () => void }) {
    const [regs, setRegs] = useState<Registration[] | null>(null);
    const [failed, setFailed] = useState(false);
    const [busy, setBusy] = useState('');
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [invites, setInvites] = useState<Record<string, Invite>>({});
    const [copied, setCopied] = useState('');

    useEffect(() => {
        api.get('/admin/program-registrations', { params: { programId: program.id } })
            .then((res) => setRegs(res.data?.data || []))
            .catch(() => setFailed(true));
    }, [program.id]);

    const act = async (r: Registration, action: 'approve' | 'reject') => {
        if (action === 'reject' && !confirm(`Reject ${r.name}'s registration?`)) return;
        setBusy(r.id);
        setErrors((e) => ({ ...e, [r.id]: '' }));
        try {
            const { lms, ...saved } = (await api.post(`/admin/program-registrations/${r.id}`, { action })).data.data;
            setRegs((list) => (list || []).map((x) => (x.id === r.id ? { ...x, ...saved } : x)));
            if (lms) setInvites((i) => ({ ...i, [r.id]: lms }));
        } catch (err: any) {
            setErrors((e) => ({ ...e, [r.id]: err.response?.data?.message || 'Something went wrong. Please try again.' }));
        } finally { setBusy(''); }
    };

    const copy = async (r: Registration) => {
        try {
            await navigator.clipboard.writeText(inviteText(r.name, program.title, invites[r.id]));
            setCopied(r.id);
            setTimeout(() => setCopied(''), 2000);
        } catch { setErrors((e) => ({ ...e, [r.id]: 'Could not copy. Use the Email button instead.' })); }
    };

    return (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
            <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }}
                className="bg-[#1a1a2e] border border-white/10 rounded-xl w-full max-w-2xl max-h-[85vh] overflow-y-auto">
                <div className="flex items-center justify-between gap-3 p-4 sm:p-6 border-b border-white/10">
                    <div className="min-w-0"><h2 className="text-lg font-bold">Registrations</h2><p className="text-sm text-gray-400">{program.title}</p></div>
                    <button onClick={onClose} aria-label="Close" className="text-gray-400 hover:text-white"><X size={24} /></button>
                </div>
                <div className="p-4 sm:p-6 space-y-3">
                    <p className="text-sm text-gray-400">
                        {program.lmsUrl
                            ? 'Approve someone to add them to this program in the LMS. Then send them their link.'
                            : 'This program has no LMS link yet, so approving will not add anyone to the LMS. Add the link under Edit first.'}
                    </p>
                    {failed ? <p className="text-center text-red-400 py-8">Could not load registrations. Close this and try again.</p>
                        : regs === null ? <p className="text-center text-gray-400 py-8">Loading…</p>
                            : regs.length === 0 ? <p className="text-center text-gray-400 py-8">No registrations yet.</p>
                                : regs.map((r) => {
                                    const st = STATUS[r.status || 'new'] || STATUS.new;
                                    const invite = invites[r.id];
                                    const approved = r.status === 'approved';
                                    return (
                                        <div key={r.id} className="rounded-lg border border-white/10 bg-white/[0.03] p-3">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <div className="font-medium break-words min-w-0">{r.name}</div>
                                                <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${st.cls}`}>{st.label}</span>
                                                {r.lmsAddedAt && <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-brand-400/15 text-brand-400">In LMS</span>}
                                                <div className="ml-auto text-xs text-gray-500">{new Date(r.created_at).toLocaleDateString('en-IN')}</div>
                                            </div>
                                            <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-gray-400">
                                                <a href={`mailto:${r.email}`} className="flex min-w-0 items-center gap-1 break-all hover:text-white"><Mail size={13} className="shrink-0" /> {r.email}</a>
                                                {r.phone && <a href={`tel:${r.phone}`} className="flex items-center gap-1 hover:text-white"><Phone size={13} /> {r.phone}</a>}
                                                {r.organisation && <span>{r.organisation}</span>}
                                            </div>
                                            {r.message && <p className="mt-2 text-sm text-gray-300 break-words">{r.message}</p>}
                                            {errors[r.id] && <p role="alert" className="mt-2 text-sm text-red-400">{errors[r.id]}</p>}

                                            {invite ? (
                                                <div className="mt-3 rounded-lg border border-brand-400/30 bg-brand-400/5 p-3">
                                                    <p className="text-sm text-gray-200">
                                                        {invite.setupUrl
                                                            ? 'Added to the LMS. Send this person their private link to set a password.'
                                                            : 'Added to the LMS. They already have an account, so they can just sign in.'}
                                                    </p>
                                                    {!invite.published && <p className="mt-1 text-sm text-yellow-400">This program is not published in the LMS yet.</p>}
                                                    <div className="mt-3 flex flex-wrap gap-2">
                                                        <Button size="sm" onClick={() => copy(r)}>{copied === r.id ? <><Check size={14} />Copied</> : <><Copy size={14} />Copy message</>}</Button>
                                                        <a href={`mailto:${r.email}?subject=${encodeURIComponent(`You're in: ${program.title}`)}&body=${encodeURIComponent(inviteText(r.name, program.title, invite))}`}
                                                            className="inline-flex h-8 items-center gap-2 rounded-lg border border-white/15 px-3 text-sm font-medium hover:bg-white/10"><Mail size={14} />Email it</a>
                                                    </div>
                                                </div>
                                            ) : (
                                                <div className="mt-3 flex flex-wrap gap-2">
                                                    {!approved && <Button size="sm" isLoading={busy === r.id} disabled={!!busy} onClick={() => act(r, 'approve')}><Check size={14} />Approve</Button>}
                                                    {approved && program.lmsUrl && (
                                                        <Button size="sm" variant="outline" isLoading={busy === r.id} disabled={!!busy} onClick={() => act(r, 'approve')}>
                                                            <Link2 size={14} />{r.lmsAddedAt ? 'Get their link' : 'Add to LMS'}
                                                        </Button>
                                                    )}
                                                    {!r.lmsAddedAt && r.status !== 'rejected' && (
                                                        <Button size="sm" variant="ghost" disabled={!!busy} onClick={() => act(r, 'reject')} className="text-red-400 hover:text-red-300">Reject</Button>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                </div>
            </motion.div>
        </div>
    );
}

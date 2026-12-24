'use client';

import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { X, Loader2, Github, Upload, AlertCircle, MessageSquare, CheckCircle } from 'lucide-react';
import Button from '@/components/ui/Button';
import api from '@/lib/api';

export interface SubmitDialogTask {
    id: string;
    title: string;
    description?: string;
    points?: number;
    sourceName?: string;
    status: string;
    feedback?: string;
}

interface Props {
    task: SubmitDialogTask;
    onClose: () => void;
    /** Called after the server accepted the submission. */
    onSubmitted: (taskId: string, message: string) => void;
    /** Server says it was already submitted/approved: lets the page fix its status. */
    onStatusKnown?: (taskId: string, status: 'pending' | 'approved') => void;
}

/** Normalises a pasted link: adds https:// when the scheme is missing. Returns null if invalid. */
export function normaliseLink(value: string): string | null {
    let link = value.trim();
    if (!link) return null;
    if (!/^[a-z][a-z0-9+.-]*:/i.test(link)) link = `https://${link}`;
    try {
        const u = new URL(link);
        if (!['http:', 'https:'].includes(u.protocol) || !u.hostname.includes('.')) return null;
        return u.href;
    } catch {
        return null;
    }
}

/** Solid, high-contrast dialog for submitting (or resubmitting) a task link. */
export default function TaskSubmitDialog({ task, onClose, onSubmitted, onStatusKnown }: Props) {
    const [link, setLink] = useState('');
    const [notes, setNotes] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');
    const isResubmit = task.status === 'rejected';

    useEffect(() => {
        const prev = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !submitting) onClose(); };
        window.addEventListener('keydown', onKey);
        return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey); };
    }, [onClose, submitting]);

    const close = () => { if (!submitting) onClose(); };

    const submit = async () => {
        if (submitting) return;
        setError('');
        if (!link.trim()) {
            setError('Please paste your GitHub repository link.');
            return;
        }
        const url = normaliseLink(link);
        if (!url) {
            setError('That does not look like a valid link. Example: https://github.com/your-name/your-repo');
            return;
        }
        setSubmitting(true);
        try {
            const res = await api.post(`/student/tasks/${task.id}/submit`, { githubLink: url, notes });
            onSubmitted(task.id, res.data?.message || (isResubmit ? 'Task resubmitted for review' : 'Task submitted successfully'));
        } catch (err: any) {
            const msg = err?.response?.data?.message || 'Could not submit the task. Please check your internet and try again.';
            setError(msg);
            if (err?.response?.status === 400 && /waiting for review|already approved/i.test(msg)) {
                onStatusKnown?.(task.id, /approved/i.test(msg) ? 'approved' : 'pending');
            }
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div
            className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/85 backdrop-blur-sm sm:p-4"
            onClick={close}
            role="dialog"
            aria-modal="true"
            aria-label={`Submit ${task.title}`}
        >
            <motion.div
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                onClick={(e) => e.stopPropagation()}
                data-lenis-prevent
                className="w-full max-w-xl max-h-[92dvh] overflow-y-auto overscroll-contain rounded-t-2xl sm:rounded-2xl border border-white/15 bg-[#121212] shadow-2xl"
            >
                <div className="flex items-start justify-between gap-3 border-b border-white/10 px-5 py-4 sm:px-6">
                    <div className="min-w-0">
                        <p className="text-xs font-semibold uppercase tracking-wider text-brand-400">
                            {isResubmit ? 'Resubmit task' : 'Submit task'}
                        </p>
                        <h3 className="mt-1 text-lg font-semibold text-white break-words">{task.title}</h3>
                        {(task.sourceName || task.points !== undefined) && (
                            <p className="mt-0.5 text-sm text-gray-300">
                                {[task.sourceName, task.points !== undefined ? `${task.points} points` : null].filter(Boolean).join(' · ')}
                            </p>
                        )}
                    </div>
                    <button onClick={close} className="shrink-0 rounded-lg p-2 text-gray-300 hover:bg-white/10 hover:text-white" aria-label="Close">
                        <X size={20} />
                    </button>
                </div>

                <div className="space-y-5 px-5 py-5 sm:px-6">
                    {task.description && (
                        <div className="rounded-xl border border-white/10 bg-white/[0.04] p-4">
                            <div className="mb-1 text-sm font-semibold text-white">What to do</div>
                            <p className="whitespace-pre-line text-sm leading-relaxed text-gray-300 [overflow-wrap:anywhere]">{task.description}</p>
                        </div>
                    )}

                    {isResubmit && task.feedback && (
                        <div className="rounded-xl border border-orange-400/40 bg-orange-500/15 p-4">
                            <div className="mb-1 flex items-center gap-2 text-sm font-semibold text-orange-200">
                                <MessageSquare size={16} /> What to fix
                            </div>
                            <p className="text-sm leading-relaxed text-orange-50">{task.feedback}</p>
                        </div>
                    )}

                    <div>
                        <label htmlFor="submission-link" className="mb-2 block text-sm font-medium text-white">
                            GitHub repository link <span className="text-red-400">*</span>
                        </label>
                        <div className="relative">
                            <Github size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                            <input
                                id="submission-link"
                                type="text"
                                inputMode="url"
                                autoComplete="url"
                                autoFocus
                                value={link}
                                onChange={(e) => { setLink(e.target.value); setError(''); }}
                                onKeyDown={(e) => { if (e.key === 'Enter') submit(); }}
                                placeholder="github.com/your-name/your-repo"
                                className="w-full rounded-lg border border-white/15 bg-black/40 py-3 pl-10 pr-4 text-white placeholder-gray-500 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-400/30"
                            />
                        </div>
                        <p className="mt-1.5 text-xs text-gray-400">Make sure the repository is public so the reviewer can open it.</p>
                    </div>

                    <div>
                        <label htmlFor="submission-notes" className="mb-2 block text-sm font-medium text-white">
                            Notes for the reviewer <span className="font-normal text-gray-400">(optional)</span>
                        </label>
                        <textarea
                            id="submission-notes"
                            rows={4}
                            maxLength={5000}
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            placeholder="What you built, live demo or screenshot link, anything the reviewer should know…"
                            className="w-full resize-none rounded-lg border border-white/15 bg-black/40 px-4 py-3 text-white placeholder-gray-500 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-400/30"
                        />
                    </div>

                    {error && (
                        <div role="alert" className="flex items-start gap-2 rounded-lg border border-red-400/40 bg-red-500/15 px-3 py-2.5 text-sm text-red-100">
                            <AlertCircle size={16} className="mt-0.5 shrink-0 text-red-300" />
                            <span>{error}</span>
                        </div>
                    )}

                    <div className="flex flex-col-reverse gap-3 sm:flex-row">
                        <Button variant="outline" className="flex-1" onClick={close} disabled={submitting}>Cancel</Button>
                        <Button variant="primary" className="flex-1" onClick={submit} disabled={submitting}>
                            {submitting
                                ? <><Loader2 size={16} className="mr-2 animate-spin" /> Submitting…</>
                                : <><Upload size={16} className="mr-2" /> {isResubmit ? 'Resubmit' : 'Submit'}</>}
                        </Button>
                    </div>
                </div>
            </motion.div>
        </div>
    );
}

/** Small success message at the bottom of the screen; hides itself after a few seconds. */
export function SubmitToast({ message, onDone }: { message: string; onDone: () => void }) {
    useEffect(() => {
        if (!message) return;
        const t = setTimeout(onDone, 3500);
        return () => clearTimeout(t);
    }, [message, onDone]);
    if (!message) return null;
    return (
        <div
            role="status"
            className="fixed bottom-[calc(var(--tabbar)+1rem)] left-1/2 w-max max-w-[calc(100vw-2rem)] z-[110] flex -translate-x-1/2 items-center gap-2 rounded-xl border border-green-400/40 bg-[#0f1f14] px-4 py-3 text-sm font-medium text-green-200 shadow-2xl"
        >
            <CheckCircle size={18} className="text-green-400" />
            {message}
        </div>
    );
}

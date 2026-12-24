'use client';

import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle, Loader2, Send } from 'lucide-react';
import Button from '@/components/ui/Button';
import api from '@/lib/api';

interface Props {
    task: { id: string; title: string };
    onDone: () => void;
}

/**
 * Asked right after a task is submitted: share it with the team in the Team Hub, or not?
 * Shows nothing (and finishes) when the hub isn't available for this student.
 */
export default function ShareUpdate({ task, onDone }: Props) {
    const [ready, setReady] = useState(false);
    const [note, setNote] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [shared, setShared] = useState<{ inReport: boolean } | null>(null);

    useEffect(() => {
        let active = true;
        api.get('/hub/update')
            .then((res) => { if (active) { if (res.data?.available) setReady(true); else onDone(); } })
            .catch(() => { if (active) onDone(); });
        return () => { active = false; };
    }, [onDone]);

    if (!ready) return null;

    const notNow = () => {
        // Remembered so the hub doesn't ask again; nothing to wait for.
        api.post('/hub/update', { taskId: task.id, share: false }).catch(() => {});
        onDone();
    };

    const share = async () => {
        setBusy(true);
        setError('');
        try {
            const res = await api.post('/hub/update', { taskId: task.id, share: true, note: note.trim() });
            setShared({ inReport: Boolean(res.data?.inReport) });
        } catch (err: any) {
            setError(err?.response?.data?.message || 'Could not share it. Please check your internet and try again.');
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[120] flex items-end justify-center bg-black/85 backdrop-blur-sm sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="Share in Team Hub">
            <div className="w-full max-w-md rounded-t-2xl border border-white/15 bg-[#121212] p-5 shadow-2xl sm:rounded-2xl sm:p-6">
                <div className="flex items-center gap-2 text-sm font-semibold text-green-300">
                    <CheckCircle size={18} /> {shared ? 'Shared with your team' : 'Task submitted'}
                </div>
                <h3 className="mt-2 text-lg font-semibold text-white [overflow-wrap:anywhere]">{task.title}</h3>
                {shared ? (
                    <>
                        <p className="mt-1 text-sm text-gray-300">
                            {shared.inReport
                                ? 'It is in the #daily-reports channel and in your report for today.'
                                : 'It is in the #daily-reports channel. You can also write your daily report in Team Hub.'}
                        </p>
                        <Button variant="primary" className="mt-5 w-full" onClick={onDone}>Done</Button>
                    </>
                ) : (
                    <>
                        <p className="mt-1 text-sm text-gray-300">Share this update with your team in Team Hub?</p>
                        <textarea
                            rows={2}
                            maxLength={500}
                            value={note}
                            onChange={(e) => setNote(e.target.value)}
                            aria-label="Add a note (optional)"
                            placeholder="Add a note (optional)"
                            className="mt-4 w-full resize-none rounded-lg border border-white/15 bg-black/40 px-4 py-3 text-white placeholder-gray-500 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-400/30"
                        />
                        {error && (
                            <div role="alert" className="mt-3 flex items-start gap-2 rounded-lg border border-red-400/40 bg-red-500/15 px-3 py-2.5 text-sm text-red-100">
                                <AlertCircle size={16} className="mt-0.5 shrink-0 text-red-300" /> <span>{error}</span>
                            </div>
                        )}
                        <div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row">
                            <Button variant="outline" className="flex-1" onClick={notNow} disabled={busy}>Not now</Button>
                            <Button variant="primary" className="flex-1" onClick={share} disabled={busy}>
                                {busy ? <><Loader2 size={16} className="mr-2 animate-spin" /> Sharing…</> : <><Send size={16} className="mr-2" /> Share update</>}
                            </Button>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
}

'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Download, Loader2, X } from 'lucide-react';
import Button from '@/components/ui/Button';
import { adminService } from '@/lib/services';

interface Place {
    internshipId: string;
    internship: string;
    collegeKey: string;
    college: string;
    completed: boolean;
}

const selectCls =
    'w-full rounded-lg border border-white/10 bg-white/5 px-4 py-3 text-base text-white sm:text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 [&>option]:bg-[#141414]';

/** Distinct choices with how many places each has, biggest first. */
function choices(places: Place[], id: 'internshipId' | 'collegeKey', label: 'internship' | 'college') {
    const map = new Map<string, { id: string; label: string; count: number }>();
    for (const p of places) {
        if (!p[id]) continue;
        const c = map.get(p[id]) || { id: p[id], label: p[label], count: 0 };
        c.count++;
        map.set(p[id], c);
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

/** Lets the admin pick who goes in the industry mapping Excel file, then downloads it. */
export default function IndustryMappingModal({ onClose }: { onClose: () => void }) {
    const [places, setPlaces] = useState<Place[] | null>(null);
    const [internshipId, setInternshipId] = useState('');
    const [college, setCollege] = useState('');
    const [status, setStatus] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        adminService.getIndustryMapping()
            .then((res) => setPlaces(res.data.data || []))
            .catch(() => { setPlaces([]); setError('Could not load the list. Close this and try again.'); });
    }, []);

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

    const internships = useMemo(() => choices(places || [], 'internshipId', 'internship'), [places]);
    const colleges = useMemo(() => choices(places || [], 'collegeKey', 'college'), [places]);
    const count = (places || []).filter((p) =>
        (!internshipId || p.internshipId === internshipId) &&
        (!college || p.collegeKey === college) &&
        (!status || p.completed === (status === 'completed'))
    ).length;

    const download = async () => {
        setBusy(true);
        setError('');
        try {
            const res = await adminService.downloadIndustryMapping({
                internshipId: internshipId || undefined, college: college || undefined, status: status || undefined,
            });
            const url = URL.createObjectURL(res.data as Blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = /filename="([^"]+)"/.exec(String(res.headers['content-disposition'] || ''))?.[1] || 'Industry_Mapping.xlsx';
            document.body.appendChild(link);
            link.click();
            link.remove();
            setTimeout(() => URL.revokeObjectURL(url), 10000);
            onClose();
        } catch {
            setError('The download failed. Please try again.');
            setBusy(false);
        }
    };

    return (
        <div
            className="fixed inset-0 z-[110] flex items-end justify-center bg-black/80 backdrop-blur-sm sm:items-center sm:p-4"
            onClick={onClose}
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="industry-mapping-title"
                onClick={(e) => e.stopPropagation()}
                className="max-h-[92dvh] w-full max-w-lg overflow-y-auto overscroll-contain rounded-t-2xl border border-white/10 bg-[#111111] shadow-2xl sm:rounded-2xl"
            >
                <div className="flex items-center justify-between border-b border-white/10 px-5 py-4 sm:px-6">
                    <h3 id="industry-mapping-title" className="text-lg font-semibold text-white">Industry mapping</h3>
                    <button onClick={onClose} className="rounded-lg p-2 text-gray-400 hover:bg-white/10 hover:text-white" aria-label="Close">
                        <X size={20} />
                    </button>
                </div>

                {!places ? (
                    <div className="flex justify-center py-16"><Loader2 className="h-8 w-8 animate-spin text-brand-500" /></div>
                ) : (
                    <div className="space-y-4 px-5 py-5 sm:px-6">
                        <p className="text-sm text-gray-400">An Excel file of each student with their college, company, internship and project.</p>
                        <label className="block space-y-1.5">
                            <span className="text-sm text-gray-300">College</span>
                            <select className={selectCls} value={college} onChange={(e) => setCollege(e.target.value)}>
                                <option value="">All colleges</option>
                                {colleges.map((c) => <option key={c.id} value={c.id}>{c.label} ({c.count})</option>)}
                            </select>
                        </label>
                        <label className="block space-y-1.5">
                            <span className="text-sm text-gray-300">Internship</span>
                            <select className={selectCls} value={internshipId} onChange={(e) => setInternshipId(e.target.value)}>
                                <option value="">All internships</option>
                                {internships.map((i) => <option key={i.id} value={i.id}>{i.label} ({i.count})</option>)}
                            </select>
                        </label>
                        <label className="block space-y-1.5">
                            <span className="text-sm text-gray-300">Status</span>
                            <select className={selectCls} value={status} onChange={(e) => setStatus(e.target.value)}>
                                <option value="">Ongoing and completed</option>
                                <option value="ongoing">Ongoing</option>
                                <option value="completed">Completed</option>
                            </select>
                        </label>
                        {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
                        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                            <span className="text-sm text-gray-400" aria-live="polite">
                                {count === 0 ? 'No students match' : `${count} ${count === 1 ? 'row' : 'rows'}`}
                            </span>
                            <Button onClick={download} isLoading={busy} disabled={count === 0} className="w-full sm:w-auto">
                                <Download size={18} />
                                Download Excel
                            </Button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}

'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Loader2, Plus, UserMinus, Briefcase } from 'lucide-react';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import { adminService } from '@/lib/services';

interface Enrollment {
    id: string | number;
    status: string;
    internshipTitle: string;
    marks?: number | null;
    createdAt?: string;
}

const STATUS_LABEL: Record<string, { label: string; variant: 'success' | 'warning' | 'danger' | 'info' | 'default' }> = {
    approved: { label: 'Enrolled', variant: 'success' },
    completion_requested: { label: 'Completion requested', variant: 'info' },
    completed: { label: 'Completed', variant: 'success' },
    pending: { label: 'Pending', variant: 'warning' },
    rejected: { label: 'Rejected', variant: 'danger' },
    withdrawn: { label: 'Withdrawn', variant: 'default' },
};

/** Lists a student's internships and lets the admin add or remove them. */
export default function StudentInternships({ studentId, studentName, onChanged }: {
    studentId: string;
    studentName: string;
    onChanged: () => void;
}) {
    const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
    const [internships, setInternships] = useState<{ id: string; title: string }[]>([]);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState<string | null>(null);
    const [pick, setPick] = useState('');
    const [error, setError] = useState('');

    const load = useCallback(async () => {
        try {
            const res = await adminService.getStudent(studentId);
            setEnrollments(res.data.enrollments || []);
        } catch {
            setError('Could not load internships.');
        } finally {
            setLoading(false);
        }
    }, [studentId]);

    useEffect(() => {
        load();
        adminService.getInternships()
            .then((res) => setInternships((res.data.data || []).map((i: any) => ({ id: String(i.id), title: i.title }))))
            .catch(() => {});
    }, [load]);

    const add = async () => {
        if (!pick) return;
        setBusy('add');
        setError('');
        try {
            await adminService.addStudentToInternship(studentId, pick);
            setPick('');
            await load();
            onChanged();
        } catch (err: any) {
            setError(err?.response?.data?.message || 'Could not add to the internship.');
        } finally {
            setBusy(null);
        }
    };

    const remove = async (e: Enrollment) => {
        if (!window.confirm(`Remove ${studentName} from ${e.internshipTitle}?\n\nTheir enrollment and team membership will be removed. They get a notification.`)) return;
        const deleteSubmissions = window.confirm(
            `Also delete ${studentName}'s task submissions for ${e.internshipTitle}?\n\nOK = delete them and take back the points they earned.\nCancel = keep submissions and points.\n\n(Team-task submissions and certificates are always kept.)`
        );
        setBusy(String(e.id));
        setError('');
        try {
            await adminService.removeStudentFromInternship(studentId, String(e.id), deleteSubmissions);
            await load();
            onChanged();
        } catch (err: any) {
            setError(err?.response?.data?.message || 'Could not remove from the internship.');
        } finally {
            setBusy(null);
        }
    };

    const activeIds = new Set(
        enrollments.filter((e) => ['approved', 'completion_requested', 'completed'].includes(e.status)).map((e) => e.internshipTitle)
    );
    const options = internships.filter((i) => !activeIds.has(i.title));

    return (
        <div className="pt-4 border-t border-white/10">
            <div className="flex items-center gap-2 text-sm text-gray-400 mb-3">
                <Briefcase size={16} className="text-brand-400" /> Internships
            </div>

            {loading ? (
                <Loader2 className="w-5 h-5 animate-spin text-brand-500" />
            ) : enrollments.length === 0 ? (
                <p className="text-sm text-gray-500 mb-3">Not in any internship yet.</p>
            ) : (
                <ul className="space-y-2 mb-3">
                    {enrollments.map((e) => {
                        const st = STATUS_LABEL[e.status] || { label: e.status, variant: 'default' as const };
                        return (
                            <li key={e.id} className="flex items-center gap-3 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2">
                                <div className="min-w-0 flex-1">
                                    <div className="truncate text-sm font-medium text-white">{e.internshipTitle}</div>
                                    {e.createdAt && (
                                        <div className="text-xs text-gray-500">
                                            Since {new Date(e.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                                        </div>
                                    )}
                                </div>
                                {e.marks !== null && e.marks !== undefined && (
                                    <span className="shrink-0 text-sm font-semibold text-brand-300">{e.marks}/50</span>
                                )}
                                <Badge variant={st.variant} className="shrink-0 text-xs">{st.label}</Badge>
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    className="shrink-0 text-red-400 hover:text-red-300 hover:bg-red-400/10"
                                    onClick={() => remove(e)}
                                    disabled={busy !== null}
                                    aria-label={`Remove from ${e.internshipTitle}`}
                                >
                                    {busy === String(e.id) ? <Loader2 size={14} className="animate-spin" /> : <><UserMinus size={14} className="mr-1" /> Remove</>}
                                </Button>
                            </li>
                        );
                    })}
                </ul>
            )}

            <div className="flex flex-wrap gap-2">
                <select
                    value={pick}
                    onChange={(e) => setPick(e.target.value)}
                    className="min-w-0 flex-1 px-3 py-2 bg-[#141414] border border-white/10 rounded-lg text-sm text-white focus:outline-none focus:border-brand-500 [&>option]:bg-[#141414]"
                >
                    <option value="">Add to internship…</option>
                    {options.map((i) => <option key={i.id} value={i.id}>{i.title}</option>)}
                </select>
                <Button variant="primary" size="sm" onClick={add} disabled={!pick || busy !== null}>
                    {busy === 'add' ? <Loader2 size={14} className="animate-spin" /> : <><Plus size={14} className="mr-1" /> Add</>}
                </Button>
            </div>
            {error && <p className="mt-2 text-sm text-red-400">{error}</p>}
        </div>
    );
}

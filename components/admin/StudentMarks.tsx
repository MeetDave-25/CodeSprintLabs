'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Award, Check, Loader2, Pencil, X } from 'lucide-react';
import Button from '@/components/ui/Button';
import api from '@/lib/api';

interface Row {
    id: string;
    taskTitle: string;
    internshipTitle: string | null;
    status: 'pending' | 'approved' | 'rejected';
    pointsAwarded: number;
    taskPoints: number;
    feedback: string | null;
}

/** A student's marks for every submitted task; the admin can give or change them here. */
export default function StudentMarks({ studentId, onChanged }: { studentId: string; onChanged: () => void }) {
    const [rows, setRows] = useState<Row[]>([]);
    const [loading, setLoading] = useState(true);
    const [editing, setEditing] = useState<string | null>(null);
    const [value, setValue] = useState('');
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    const load = useCallback(async () => {
        try {
            const res = await api.get('/admin/submissions', { params: { studentId } });
            setRows(res.data.submissions || []);
        } catch {
            setError('Could not load marks.');
        } finally {
            setLoading(false);
        }
    }, [studentId]);

    useEffect(() => { load(); }, [load]);

    const save = async (row: Row) => {
        const marks = Number(value);
        if (value.trim() === '' || !Number.isInteger(marks) || marks < 0 || marks > row.taskPoints) {
            setError(`Enter whole marks from 0 to ${row.taskPoints}.`);
            return;
        }
        setSaving(true);
        setError('');
        try {
            await api.put(`/admin/submissions/${row.id}/review`, { status: 'approved', points: marks, feedback: row.feedback });
            setEditing(null);
            await load();
            onChanged();
        } catch (err: any) {
            setError(err?.response?.data?.message || 'Could not save the marks.');
        } finally {
            setSaving(false);
        }
    };

    const approved = rows.filter((r) => r.status === 'approved');
    const total = approved.reduce((sum, r) => sum + r.pointsAwarded, 0);
    const outOf = approved.reduce((sum, r) => sum + r.taskPoints, 0);

    return (
        <div className="border-t border-white/10 pt-4">
            <div className="mb-3 flex items-center justify-between gap-2 text-sm text-gray-400">
                <span className="flex items-center gap-2"><Award size={16} className="text-brand-400" /> Task marks</span>
                {approved.length > 0 && <span className="font-semibold text-white">{total} / {outOf}</span>}
            </div>

            {loading ? (
                <Loader2 className="h-5 w-5 animate-spin text-brand-500" />
            ) : rows.length === 0 ? (
                !error && <p className="text-sm text-gray-500">No tasks submitted yet, so there is nothing to mark.</p>
            ) : (
                <ul className="space-y-2">
                    {rows.map((row) => (
                        <li key={row.id} className="flex flex-col gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2.5 sm:flex-row sm:items-center">
                            <div className="min-w-0 flex-1">
                                <div className="text-sm font-medium text-white [overflow-wrap:anywhere]">{row.taskTitle}</div>
                                <div className="text-xs text-gray-500">
                                    {row.status === 'approved' ? 'Approved' : row.status === 'rejected' ? 'Sent back for changes' : 'Waiting for review'}
                                    {row.internshipTitle ? ` · ${row.internshipTitle}` : ''}
                                </div>
                            </div>
                            {editing === row.id ? (
                                <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); save(row); }}>
                                    <input
                                        type="number" min={0} max={row.taskPoints} step={1} autoFocus
                                        aria-label={`Marks for ${row.taskTitle}`}
                                        value={value}
                                        onChange={(e) => { setValue(e.target.value); setError(''); }}
                                        className="w-20 rounded-lg border border-white/20 bg-black/40 px-2 py-1.5 text-white focus:border-brand-400 focus:outline-none"
                                    />
                                    <span className="text-sm text-gray-400">/ {row.taskPoints}</span>
                                    <Button type="submit" variant="primary" size="sm" disabled={saving} aria-label="Save marks">
                                        {saving ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                                    </Button>
                                    <Button type="button" variant="ghost" size="sm" disabled={saving} onClick={() => { setEditing(null); setError(''); }} aria-label="Cancel">
                                        <X size={14} />
                                    </Button>
                                </form>
                            ) : (
                                <div className="flex shrink-0 items-center gap-3">
                                    {row.status === 'approved' && (
                                        <span className="font-semibold text-brand-300">{row.pointsAwarded} / {row.taskPoints}</span>
                                    )}
                                    {row.status !== 'rejected' && (
                                        <Button
                                            variant="outline" size="sm" disabled={saving}
                                            onClick={() => { setEditing(row.id); setValue(row.status === 'approved' ? String(row.pointsAwarded) : ''); setError(''); }}
                                        >
                                            <Pencil size={14} className="mr-1" />
                                            {row.status === 'approved' ? 'Edit marks' : 'Approve & give marks'}
                                        </Button>
                                    )}
                                </div>
                            )}
                        </li>
                    ))}
                </ul>
            )}
            {error && <p role="alert" className="mt-2 text-sm text-red-300">{error}</p>}
        </div>
    );
}

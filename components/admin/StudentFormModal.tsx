'use client';

import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { X, Loader2, Copy, Check, KeyRound } from 'lucide-react';
import Button from '@/components/ui/Button';
import { adminService } from '@/lib/services';

type Status = 'active' | 'inactive' | 'blocked';

interface FormState {
    name: string;
    email: string;
    phone: string;
    city: string;
    collegeName: string;
    course: string;
    enrollmentNumber: string;
    rollNumber: string;
    bio: string;
    status: Status;
    totalPoints: string;
    password: string;
}

const EMPTY: FormState = {
    name: '', email: '', phone: '', city: '', collegeName: '', course: '',
    enrollmentNumber: '', rollNumber: '', bio: '', status: 'active', totalPoints: '0', password: '',
};

interface Props {
    /** Student id to edit; omit to create a new student. */
    studentId?: string;
    onClose: () => void;
    /** Called after a successful save. */
    onSaved: () => void;
}

const inputCls =
    'w-full px-3 py-2.5 bg-white/5 border border-white/10 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-brand-500';

export default function StudentFormModal({ studentId, onClose, onSaved }: Props) {
    const isEdit = !!studentId;
    const [form, setForm] = useState<FormState>(EMPTY);
    const [loading, setLoading] = useState(isEdit);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [generatedPassword, setGeneratedPassword] = useState<string | null>(null);
    const [copied, setCopied] = useState(false);

    useEffect(() => {
        const prev = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
        window.addEventListener('keydown', onKey);
        return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey); };
    }, [onClose]);

    useEffect(() => {
        if (!studentId) return;
        adminService.getStudent(studentId)
            .then((res) => {
                const s = res.data.student || {};
                setForm({
                    name: s.name || '', email: s.email || '', phone: s.phone || '', city: s.city || '',
                    collegeName: s.collegeName || '', course: s.course || '',
                    enrollmentNumber: s.enrollmentNumber || '', rollNumber: s.rollNumber || '',
                    bio: s.bio || '', status: (s.status as Status) || 'active',
                    totalPoints: String(s.totalPoints ?? 0), password: '',
                });
            })
            .catch(() => setError('Could not load this student.'))
            .finally(() => setLoading(false));
    }, [studentId]);

    const set = (patch: Partial<FormState>) => setForm((f) => ({ ...f, ...patch }));

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        if (form.password && form.password.length < 8) {
            setError('Password must be at least 8 characters.');
            return;
        }
        setSaving(true);
        try {
            const payload: any = {
                name: form.name, email: form.email, phone: form.phone, city: form.city,
                collegeName: form.collegeName, course: form.course,
                enrollmentNumber: form.enrollmentNumber, rollNumber: form.rollNumber,
                bio: form.bio, status: form.status, totalPoints: form.totalPoints,
            };
            if (form.password) payload.password = form.password;

            if (isEdit) {
                await adminService.updateStudent(studentId!, payload);
                onSaved();
                onClose();
            } else {
                const res = await adminService.createStudent(payload);
                onSaved();
                if (res.data.generatedPassword) {
                    setGeneratedPassword(res.data.generatedPassword);
                } else {
                    onClose();
                }
            }
        } catch (err: any) {
            setError(err?.response?.data?.message || 'Could not save the student. Please try again.');
        } finally {
            setSaving(false);
        }
    };

    const copyPassword = async () => {
        if (!generatedPassword) return;
        try {
            await navigator.clipboard.writeText(generatedPassword);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
        } catch { /* clipboard blocked: the password is still visible */ }
    };

    return (
        <div
            className="fixed inset-0 z-[110] flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm sm:p-4"
            onClick={onClose}
            role="dialog"
            aria-modal="true"
            aria-label={isEdit ? 'Edit student' : 'Add student'}
        >
            <motion.div
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                onClick={(e) => e.stopPropagation()}
                data-lenis-prevent
                className="w-full max-w-2xl max-h-[92dvh] overflow-y-auto overscroll-contain rounded-t-2xl sm:rounded-2xl border border-white/10 bg-[#111111] shadow-2xl"
            >
                <div className="sticky top-0 z-10 flex items-center justify-between border-b border-white/10 bg-[#111111] px-5 py-4 sm:px-6">
                    <h3 className="text-lg font-semibold text-white">{isEdit ? 'Edit Student' : 'Add Student'}</h3>
                    <button onClick={onClose} className="rounded-lg p-2 text-gray-400 hover:bg-white/10 hover:text-white" aria-label="Close">
                        <X size={20} />
                    </button>
                </div>

                {generatedPassword ? (
                    <div className="space-y-4 px-5 py-6 sm:px-6">
                        <p className="text-green-400 font-medium">Student account created.</p>
                        <p className="text-sm text-gray-300">
                            Share this password with <span className="font-semibold">{form.email}</span>. It is shown only now;
                            they can change it later from their profile.
                        </p>
                        <div className="flex items-center gap-2">
                            <code className="flex-1 rounded-lg bg-white/5 border border-white/10 px-4 py-3 font-mono text-lg tracking-wider text-white select-all">
                                {generatedPassword}
                            </code>
                            <Button type="button" variant="outline" onClick={copyPassword}>
                                {copied ? <Check size={16} /> : <Copy size={16} />}
                            </Button>
                        </div>
                        <div className="flex justify-end">
                            <Button variant="primary" onClick={onClose}>Done</Button>
                        </div>
                    </div>
                ) : loading ? (
                    <div className="flex justify-center py-16"><Loader2 className="w-8 h-8 animate-spin text-brand-500" /></div>
                ) : (
                    <form onSubmit={submit} className="space-y-5 px-5 py-5 sm:px-6">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <Field label="Full name *">
                                <input className={inputCls} value={form.name} onChange={(e) => set({ name: e.target.value })} required minLength={2} maxLength={100} />
                            </Field>
                            <Field label="Email *">
                                <input type="email" className={inputCls} value={form.email} onChange={(e) => set({ email: e.target.value })} required maxLength={254} />
                            </Field>
                            <Field label="Phone">
                                <input className={inputCls} value={form.phone} onChange={(e) => set({ phone: e.target.value })} maxLength={20} placeholder="+91 98765 43210" />
                            </Field>
                            <Field label="City">
                                <input className={inputCls} value={form.city} onChange={(e) => set({ city: e.target.value })} maxLength={100} />
                            </Field>
                            <Field label="College">
                                <input className={inputCls} value={form.collegeName} onChange={(e) => set({ collegeName: e.target.value })} maxLength={200} />
                            </Field>
                            <Field label="Course / Degree">
                                <input className={inputCls} value={form.course} onChange={(e) => set({ course: e.target.value })} maxLength={150} placeholder="B.Tech CSE" />
                            </Field>
                            <Field label="Enrollment number">
                                <input className={inputCls} value={form.enrollmentNumber} onChange={(e) => set({ enrollmentNumber: e.target.value })} maxLength={60} />
                            </Field>
                            <Field label="Roll number">
                                <input className={inputCls} value={form.rollNumber} onChange={(e) => set({ rollNumber: e.target.value })} maxLength={60} />
                            </Field>
                            <Field label="Status">
                                <select
                                    className={`${inputCls} [&>option]:bg-[#141414]`}
                                    value={form.status}
                                    onChange={(e) => set({ status: e.target.value as Status })}
                                >
                                    <option value="active">Active</option>
                                    <option value="inactive">Inactive</option>
                                    <option value="blocked">Blocked (cannot log in)</option>
                                </select>
                            </Field>
                            <Field label="Points">
                                <input type="number" min={0} max={1000000} step={1} className={inputCls} value={form.totalPoints} onChange={(e) => set({ totalPoints: e.target.value })} />
                            </Field>
                        </div>

                        <Field label="Bio">
                            <textarea className={inputCls} rows={3} value={form.bio} onChange={(e) => set({ bio: e.target.value })} maxLength={2000} />
                        </Field>

                        <div className="rounded-lg border border-white/10 p-4">
                            <div className="flex items-center gap-2 mb-2 text-sm font-medium text-white">
                                <KeyRound size={16} className="text-brand-400" />
                                {isEdit ? 'Reset password' : 'Password'}
                            </div>
                            <input
                                type="text"
                                autoComplete="new-password"
                                className={inputCls}
                                value={form.password}
                                onChange={(e) => set({ password: e.target.value })}
                                minLength={8}
                                maxLength={72}
                                placeholder={isEdit ? 'Leave empty to keep the current password' : 'Leave empty to generate one'}
                            />
                            {isEdit && (
                                <p className="mt-2 text-xs text-gray-500">Setting a new password signs the student out of all devices.</p>
                            )}
                        </div>

                        {error && <p className="text-sm text-red-400">{error}</p>}

                        <div className="flex justify-end gap-2 pt-2">
                            <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
                            <Button type="submit" variant="primary" disabled={saving}>
                                {saving && <Loader2 size={16} className="mr-2 animate-spin" />}
                                {isEdit ? 'Save changes' : 'Create student'}
                            </Button>
                        </div>
                    </form>
                )}
            </motion.div>
        </div>
    );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <label className="block">
            <span className="block text-sm text-gray-400 mb-1.5">{label}</span>
            {children}
        </label>
    );
}

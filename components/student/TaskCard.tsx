'use client';

import React, { useState } from 'react';
import { ChevronDown, CheckCircle, Clock, AlertCircle, Upload, Calendar, Briefcase, BookOpen, Award, MessageSquare, Users } from 'lucide-react';
import Button from '@/components/ui/Button';

export type TaskStatus = 'pending' | 'completed' | 'overdue' | 'in_progress' | 'approved' | 'rejected' | 'not_started';

export interface TaskCardTask {
    id: string;
    title: string;
    description?: string;
    dueDate?: string;
    status: TaskStatus | string;
    difficulty?: string;
    points: number;
    source?: 'internship' | 'course' | string;
    sourceName?: string;
    feedback?: string;
    /** Marks the reviewer gave (out of `points`); null until approved. */
    marks?: number | null;
    projectTitle?: string | null;
}

/** Maps a submission status from the API to the card status. */
export function statusFromSubmission(submissionStatus?: string | null): TaskStatus {
    if (submissionStatus === 'approved') return 'approved';
    if (submissionStatus === 'rejected') return 'rejected';
    if (submissionStatus) return 'pending';
    return 'not_started';
}

/** Marks given for a task row from the API, or null while it is not approved. */
export function marksFromSubmission(t: { submissionStatus?: string | null; pointsAwarded?: number | string | null }): number | null {
    return t.submissionStatus === 'approved' ? Number(t.pointsAwarded) || 0 : null;
}

export function canSubmitTask(status: string) {
    return status === 'not_started' || status === 'in_progress' || status === 'rejected' || status === 'overdue';
}

const STATUS_STYLE: Record<string, { label: string; accent: string; pill: string; Icon: React.ElementType }> = {
    approved: { label: 'Approved', accent: 'border-t-green-400', pill: 'bg-green-500/20 text-green-200 ring-green-400/50', Icon: CheckCircle },
    completed: { label: 'Completed', accent: 'border-t-green-400', pill: 'bg-green-500/20 text-green-200 ring-green-400/50', Icon: CheckCircle },
    pending: { label: 'Under review', accent: 'border-t-sky-400', pill: 'bg-sky-500/20 text-sky-200 ring-sky-400/50', Icon: Clock },
    rejected: { label: 'Needs changes', accent: 'border-t-orange-400', pill: 'bg-orange-500/20 text-orange-200 ring-orange-400/50', Icon: AlertCircle },
    overdue: { label: 'Overdue', accent: 'border-t-red-400', pill: 'bg-red-500/20 text-red-200 ring-red-400/50', Icon: AlertCircle },
    not_started: { label: 'Not started', accent: 'border-t-white/25', pill: 'bg-white/10 text-gray-100 ring-white/25', Icon: Clock },
    in_progress: { label: 'In progress', accent: 'border-t-yellow-400', pill: 'bg-yellow-500/20 text-yellow-100 ring-yellow-400/50', Icon: Clock },
};

const DIFFICULTY_STYLE: Record<string, string> = {
    Easy: 'text-green-300 ring-green-400/40',
    Medium: 'text-yellow-200 ring-yellow-400/40',
    Hard: 'text-red-300 ring-red-400/40',
};

/** One task: high-contrast card with a coloured top edge that shows the status at a glance. */
export default function TaskCard({ task, onSubmit }: { task: TaskCardTask; onSubmit: () => void }) {
    const st = STATUS_STYLE[task.status] || STATUS_STYLE.not_started;
    const canSubmit = canSubmitTask(task.status);
    const [open, setOpen] = useState(false);
    // Roughly what fits in three lines; longer text gets a "Read full task" toggle.
    const isLong = (task.description || '').length > 110 || (task.description || '').includes('\n');

    return (
        <div className={`flex h-full flex-col rounded-xl border border-white/[0.12] border-t-4 ${st.accent} bg-[#141414] p-5 shadow-lg transition-colors hover:border-white/20`}>
            <div className="mb-3 flex flex-wrap items-center gap-2">
                <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${st.pill}`}>
                    <st.Icon size={13} /> {st.label}
                </span>
                {task.difficulty && <span className={`rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${DIFFICULTY_STYLE[task.difficulty || ''] || 'text-gray-200 ring-white/25'}`}>
                    {task.difficulty}
                </span>}
                {task.projectTitle && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/15 px-2.5 py-1 text-xs font-medium text-sky-200 ring-1 ring-sky-400/40">
                        <Users size={12} /> Team · {task.projectTitle}
                    </span>
                )}
                <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-brand-400/15 px-2.5 py-1 text-xs font-bold text-brand-300 ring-1 ring-brand-400/40">
                    <Award size={13} /> {task.points} pts
                </span>
            </div>

            <h3 className="text-lg font-semibold leading-snug text-white">{task.title}</h3>
            {task.description && (isLong ? (
                <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="mt-1.5 block w-full text-left">
                    <span className={`text-sm leading-relaxed text-gray-300 [overflow-wrap:anywhere] ${open ? 'block whitespace-pre-line' : 'line-clamp-3'}`}>
                        {task.description}
                    </span>
                    <span className="mt-1.5 inline-flex items-center gap-1 text-sm font-medium text-brand-300">
                        {open ? 'Show less' : 'Read full task'}
                        <ChevronDown size={15} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
                    </span>
                </button>
            ) : (
                <p className="mt-1.5 text-sm leading-relaxed text-gray-300 [overflow-wrap:anywhere]">{task.description}</p>
            ))}

            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-gray-300">
                {task.sourceName && <span className="inline-flex min-w-0 items-center gap-1.5">
                    {task.source !== 'course'
                        ? <Briefcase size={15} className="shrink-0 text-brand-400" />
                        : <BookOpen size={15} className="shrink-0 text-cyan-400" />}
                    <span className="truncate">{task.sourceName}</span>
                </span>}
                {task.dueDate && <span className="inline-flex items-center gap-1.5">
                    <Calendar size={15} className="text-gray-400" />
                    Due {new Date(task.dueDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                </span>}
            </div>

            {(task.status === 'rejected' || task.status === 'approved') && task.feedback && (
                <div className={`mt-4 rounded-lg border p-3 ${task.status === 'approved' ? 'border-green-400/40 bg-green-500/10' : 'border-orange-400/40 bg-orange-500/15'}`}>
                    <div className={`mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide ${task.status === 'approved' ? 'text-green-200' : 'text-orange-200'}`}>
                        <MessageSquare size={13} /> Reviewer feedback
                    </div>
                    <p className={`whitespace-pre-line text-sm leading-relaxed [overflow-wrap:anywhere] ${task.status === 'approved' ? 'text-green-50' : 'text-orange-50'}`}>{task.feedback}</p>
                </div>
            )}

            <div className="mt-auto pt-5">
                {task.status === 'pending' && (
                    <div className="flex items-center gap-3 rounded-lg border border-sky-400/40 bg-sky-500/15 px-4 py-3">
                        <Clock size={20} className="shrink-0 text-sky-300" />
                        <div>
                            <div className="text-sm font-semibold text-sky-100">Submitted · waiting for review</div>
                            <div className="text-xs text-sky-200/80">You will get a notification when it is reviewed.</div>
                        </div>
                    </div>
                )}
                {(task.status === 'approved' || task.status === 'completed') && (
                    <div className="flex items-center gap-3 rounded-lg border border-green-400/40 bg-green-500/15 px-4 py-3">
                        <CheckCircle size={20} className="shrink-0 text-green-300" />
                        <div className="text-sm font-semibold text-green-100">
                            {task.status === 'approved' ? 'Approved' : 'Completed'}
                        </div>
                        {typeof task.marks === 'number' && (
                            <div className="ml-auto text-right">
                                <div className="text-xs text-green-200/80">Your marks</div>
                                <div className="text-lg font-bold leading-tight text-white">{task.marks} / {task.points}</div>
                            </div>
                        )}
                    </div>
                )}
                {canSubmit && (
                    <Button variant="primary" className="w-full" onClick={onSubmit}>
                        <Upload size={16} className="mr-2" />
                        {task.status === 'rejected' ? 'Fix & resubmit' : 'Submit task'}
                    </Button>
                )}
            </div>
        </div>
    );
}

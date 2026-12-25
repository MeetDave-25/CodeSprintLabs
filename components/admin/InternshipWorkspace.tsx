'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
    CalendarClock,
    Check,
    CheckCircle2,
    Circle,
    Clock,
    ExternalLink,
    FolderKanban,
    GitBranch,
    Github,
    Globe,
    Minus,
    Pencil,
    Plus,
    RefreshCw,
    Search,
    Trash2,
    Users,
    X,
    XCircle,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import { useRouter } from 'next/navigation';
import api from '@/lib/api';
import type { Timeline } from '@/lib/internship-timeline';
import { safeUrl } from '@/lib/safe-url';

type ProjectStatus = 'planning' | 'active' | 'review' | 'completed';

interface Member { userId: string; role: string | null; name: string; email: string | null }
interface Project {
    id: number;
    title: string;
    description: string | null;
    status: ProjectStatus;
    techStack: string | null;
    repoUrl: string | null;
    dueDate: string | null;
    members: Member[];
}
interface WTask { id: string; title: string; dayNumber: number | null; points: number | null; difficulty: string | null; projectId: number | null; projectTitle: string | null }
interface Cell {
    taskId: string;
    status: string;
    submittedAt: string | null;
    pointsAwarded: number | null;
    githubLink: string | null;
    fileUrl: string | null;
    feedback: string | null;
}
interface Student {
    userId: string;
    enrollmentId?: string | number;
    enrollmentStatus: string;
    name: string;
    email: string | null;
    college: string | null;
    done: number;
    /** Tasks this student must do: whole-internship tasks + their project's tasks. */
    assigned: number;
    submitted: number;
    points: number;
    timeline: Timeline | null;
    progress: Cell[];
}

const STATUS_META: Record<ProjectStatus, { label: string; cls: string; dot: string }> = {
    planning: { label: 'Planning', cls: 'bg-white/[0.06] text-gray-300 ring-white/10', dot: 'bg-gray-400' },
    active: { label: 'In progress', cls: 'bg-sky-500/10 text-sky-300 ring-sky-500/25', dot: 'bg-sky-400' },
    review: { label: 'In review', cls: 'bg-amber-500/10 text-amber-300 ring-amber-500/25', dot: 'bg-amber-400' },
    completed: { label: 'Completed', cls: 'bg-emerald-500/10 text-emerald-300 ring-emerald-500/25', dot: 'bg-emerald-400' },
};

function cellMeta(status: string) {
    switch (status) {
        case 'approved':
            return { label: 'Completed', cls: 'bg-emerald-500/20 text-emerald-300 ring-emerald-500/40', Icon: CheckCircle2 };
        case 'rejected':
            return { label: 'Rejected', cls: 'bg-red-500/15 text-red-300 ring-red-500/30', Icon: XCircle };
        case 'not_started':
            return { label: 'Not submitted', cls: 'bg-white/[0.03] text-gray-600 ring-white/5', Icon: Circle };
        case 'not_assigned':
            return { label: 'Not for this student (another team\'s task)', cls: 'bg-transparent text-gray-700 ring-transparent', Icon: Minus };
        default:
            return { label: 'Submitted · awaiting review', cls: 'bg-amber-500/15 text-amber-300 ring-amber-500/30', Icon: Clock };
    }
}

const initials = (name: string) =>
    name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || 'S';

const fmtDate = (d: string | null) =>
    d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '';

function TimelineCell({ t }: { t: Timeline | null }) {
    if (!t) return <span className="text-xs text-gray-500">No dates</span>;
    const label =
        t.phase === 'completed' ? 'Completed'
            : t.phase === 'upcoming' ? 'Starts soon'
                : t.phase === 'ended' ? 'Period over'
                    : `Day ${t.dayNumber}/${t.totalDays}`;
    const tone =
        t.phase === 'completed' ? 'text-emerald-300'
            : t.phase === 'ended' ? 'text-amber-300' : 'text-gray-200';
    return (
        <div className="min-w-[132px]">
            <div className={`font-mono text-xs ${tone}`}>{label}</div>
            <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-white/10">
                <div className="h-full rounded-full bg-sky-400" style={{ width: `${t.phase === 'completed' ? 100 : t.percentElapsed}%` }} />
            </div>
            <div className="mt-1 text-[10px] text-gray-500">
                {fmtDate(t.startDate)} → {fmtDate(t.endDate)}
            </div>
        </div>
    );
}

const toDayInput = (d: string | null | undefined) => {
    if (!d) return '';
    const x = new Date(d);
    if (Number.isNaN(x.getTime())) return '';
    return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
};

/** Lets the admin move one student's start / end date (extend or shorten their internship). */
function StudentDatesEditor({ student, onSaved }: { student: Student; onSaved: () => void | Promise<void> }) {
    const t = student.timeline;
    const [open, setOpen] = useState(false);
    const [start, setStart] = useState(toDayInput(t?.startDate));
    const [end, setEnd] = useState(toDayInput(t?.endDate));
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    if (!student.enrollmentId) return null;

    const save = async () => {
        setError('');
        if (!end) { setError('Choose an end date.'); return; }
        if (start && end <= start) { setError('End date must be after the start date.'); return; }
        setSaving(true);
        try {
            await api.patch(`/admin/enrollment-requests/${student.enrollmentId}/dates`, {
                startDate: start || undefined,
                endDate: end,
            });
            setOpen(false);
            await onSaved();
        } catch (err: any) {
            setError(err?.response?.data?.message || 'Could not update the dates.');
        } finally {
            setSaving(false);
        }
    };

    if (!open) {
        return (
            <button
                type="button"
                onClick={() => { setStart(toDayInput(t?.startDate)); setEnd(toDayInput(t?.endDate)); setOpen(true); }}
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-white/5 px-3 py-1.5 text-xs font-medium text-gray-200 ring-1 ring-white/10 hover:bg-white/10"
            >
                <CalendarClock size={14} /> Change dates
            </button>
        );
    }

    return (
        <div className="mt-3 space-y-3 rounded-lg bg-black/30 p-3 ring-1 ring-white/10">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <label className="text-xs text-gray-400">
                    Start date
                    <input type="date" value={start} onChange={(e) => setStart(e.target.value)} className={`${inputCls} mt-1 [color-scheme:dark]`} />
                </label>
                <label className="text-xs text-gray-400">
                    End date
                    <input type="date" value={end} min={start || undefined} onChange={(e) => setEnd(e.target.value)} className={`${inputCls} mt-1 [color-scheme:dark]`} />
                </label>
            </div>
            <p className="text-[11px] text-gray-500">
                {student.enrollmentStatus === 'completed'
                    ? 'Already completed: this corrects the period shown on their certificate.'
                    : 'Updates their timeline, the 50% minimum period and their documents.'}
            </p>
            {error && <p className="text-xs text-red-400">{error}</p>}
            <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="primary" onClick={save} disabled={saving}>
                    {saving ? 'Saving…' : 'Save dates'}
                </Button>
                <Button size="sm" variant="outline" onClick={() => setOpen(false)} disabled={saving}>
                    Cancel
                </Button>
            </div>
        </div>
    );
}

const inputCls =
    'w-full px-3.5 py-2.5 bg-white/5 border border-white/10 rounded-lg text-white text-sm placeholder-gray-500 focus:outline-none focus:border-brand-500';

interface Draft {
    id?: number;
    title: string;
    description: string;
    status: ProjectStatus;
    techStack: string;
    repoUrl: string;
    dueDate: string;
    members: Record<string, string>; // userId -> role
}

const emptyDraft = (): Draft => ({
    title: '', description: '', status: 'planning', techStack: '', repoUrl: '', dueDate: '', members: {},
});

export default function InternshipWorkspace({ internshipId }: { internshipId: string }) {
    const router = useRouter();
    const [tab, setTab] = useState<'projects' | 'progress'>('projects');
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [projects, setProjects] = useState<Project[]>([]);
    const [tasks, setTasks] = useState<WTask[]>([]);
    const [students, setStudents] = useState<Student[]>([]);
    const [draft, setDraft] = useState<Draft | null>(null);
    const [saving, setSaving] = useState(false);
    const [formError, setFormError] = useState('');
    const [memberQuery, setMemberQuery] = useState('');
    const [focusStudent, setFocusStudent] = useState<string | null>(null);
    const [projectFilter, setProjectFilter] = useState<number | 'all'>('all');

    const load = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const res = await api.get(`/admin/internships/${internshipId}/workspace`);
            const d = res.data?.data || {};
            setProjects(d.projects || []);
            setTasks(d.tasks || []);
            setStudents(d.students || []);
        } catch (e: any) {
            setError(e?.response?.data?.message || 'Could not load projects and student progress.');
        } finally {
            setLoading(false);
        }
    }, [internshipId]);

    useEffect(() => { load(); }, [load]);

    const studentById = useMemo(() => new Map(students.map((s) => [s.userId, s])), [students]);
    const projectsOf = useMemo(() => {
        const m = new Map<string, Project[]>();
        for (const p of projects) for (const mem of p.members) {
            m.set(mem.userId, [...(m.get(mem.userId) || []), p]);
        }
        return m;
    }, [projects]);
    const unassigned = students.filter((s) => !projectsOf.has(s.userId));

    const openCreate = () => { setDraft(emptyDraft()); setFormError(''); setMemberQuery(''); };
    const openEdit = (p: Project) => {
        setDraft({
            id: p.id,
            title: p.title,
            description: p.description || '',
            status: p.status,
            techStack: p.techStack || '',
            repoUrl: p.repoUrl || '',
            dueDate: p.dueDate ? new Date(p.dueDate).toISOString().slice(0, 10) : '',
            members: Object.fromEntries(p.members.map((m) => [m.userId, m.role || ''])),
        });
        setFormError('');
        setMemberQuery('');
    };

    const saveDraft = async () => {
        if (!draft) return;
        if (!draft.title.trim()) { setFormError('Give the project a title.'); return; }
        setSaving(true);
        setFormError('');
        const payload = {
            title: draft.title,
            description: draft.description,
            status: draft.status,
            techStack: draft.techStack,
            repoUrl: draft.repoUrl,
            dueDate: draft.dueDate || null,
            members: Object.entries(draft.members).map(([userId, role]) => ({ userId, role })),
        };
        try {
            if (draft.id) await api.patch(`/admin/internships/${internshipId}/projects/${draft.id}`, payload);
            else await api.post(`/admin/internships/${internshipId}/projects`, payload);
            setDraft(null);
            await load();
        } catch (e: any) {
            setFormError(e?.response?.data?.message || 'Could not save the project.');
        } finally {
            setSaving(false);
        }
    };

    const deleteProject = async (p: Project) => {
        if (!confirm(`Delete project "${p.title}"? Its team assignments will be removed too.`)) return;
        try {
            await api.delete(`/admin/internships/${internshipId}/projects/${p.id}`);
            await load();
        } catch (e: any) {
            alert(e?.response?.data?.message || 'Could not delete the project.');
        }
    };

    const publishToWebsite = async (p: Project) => {
        try {
            const res = await api.post('/admin/portfolio', { fromInternshipProject: p.id });
            router.push(`/admin/portfolio?edit=${res.data.data.id}`);
        } catch (e: any) {
            alert(e?.response?.data?.message || 'Could not create the portfolio entry.');
        }
    };

    const toggleMember = (userId: string) => {
        if (!draft) return;
        const next = { ...draft.members };
        if (userId in next) delete next[userId];
        else next[userId] = '';
        setDraft({ ...draft, members: next });
    };

    const visibleStudents = useMemo(() => {
        if (projectFilter === 'all') return students;
        const p = projects.find((x) => x.id === projectFilter);
        const ids = new Set(p?.members.map((m) => m.userId) || []);
        return students.filter((s) => ids.has(s.userId));
    }, [students, projects, projectFilter]);

    const focused = focusStudent ? studentById.get(focusStudent) : null;

    return (
        <Card>
            <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <CardTitle className="flex items-center gap-2">
                            <FolderKanban size={20} className="text-brand-400" />
                            Projects &amp; student work
                        </CardTitle>
                        <p className="mt-1 text-sm text-gray-400">
                            Create projects for this internship, put enrolled students on them, and see who did which task.
                        </p>
                    </div>
                    <div className="flex items-center gap-2">
                        <Button variant="ghost" size="sm" onClick={load} aria-label="Refresh">
                            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
                        </Button>
                        <Button variant="primary" size="sm" onClick={openCreate}>
                            <Plus size={16} className="mr-1" /> New project
                        </Button>
                    </div>
                </div>

                <div className="mt-4 inline-flex rounded-lg bg-white/5 p-1 ring-1 ring-white/10">
                    {([
                        ['projects', `Projects (${projects.length})`],
                        ['progress', `Student progress (${students.length})`],
                    ] as const).map(([key, label]) => (
                        <button
                            key={key}
                            onClick={() => setTab(key)}
                            className={`rounded-md px-3.5 py-1.5 text-sm font-medium transition ${
                                tab === key ? 'bg-brand-400 text-ink-950' : 'text-gray-400 hover:text-white'
                            }`}
                        >
                            {label}
                        </button>
                    ))}
                </div>
            </CardHeader>

            <CardContent>
                {error && (
                    <div className="mb-4 flex items-center justify-between rounded-lg bg-red-500/10 px-4 py-3 text-sm text-red-300 ring-1 ring-red-500/25">
                        {error}
                        <button onClick={load} className="underline">Retry</button>
                    </div>
                )}

                {loading && projects.length === 0 && students.length === 0 ? (
                    <div className="py-10 text-center text-sm text-gray-400">Loading workspace…</div>
                ) : tab === 'projects' ? (
                    <div className="space-y-5">
                        {projects.length === 0 ? (
                            <div className="rounded-xl border border-dashed border-white/15 px-6 py-10 text-center">
                                <FolderKanban size={28} className="mx-auto text-gray-500" />
                                <p className="mt-3 font-medium">No projects yet</p>
                                <p className="mt-1 text-sm text-gray-400">
                                    Create a project and assign enrolled students to it as a team.
                                </p>
                                <Button variant="primary" size="sm" className="mt-4" onClick={openCreate}>
                                    <Plus size={16} className="mr-1" /> Create first project
                                </Button>
                            </div>
                        ) : (
                            <div className="grid gap-4 md:grid-cols-2">
                                {projects.map((p) => {
                                    const meta = STATUS_META[p.status] || STATUS_META.planning;
                                    const team = p.members.map((m) => studentById.get(m.userId)).filter(Boolean) as Student[];
                                    const doneSum = team.reduce((s, t) => s + t.done, 0);
                                    const assignedSum = team.reduce((s, t) => s + t.assigned, 0);
                                    const pct = assignedSum ? Math.round((doneSum / assignedSum) * 100) : 0;
                                    const projectTaskCount = tasks.filter((t) => t.projectId === p.id).length;
                                    const overdue = p.dueDate && p.status !== 'completed' && new Date(p.dueDate) < new Date();
                                    return (
                                        <div key={p.id} className="group flex flex-col rounded-xl bg-white/[0.04] p-5 ring-1 ring-white/10 transition hover:ring-white/20">
                                            <div className="flex items-start justify-between gap-3">
                                                <div className="min-w-0">
                                                    <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${meta.cls}`}>
                                                        <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} />
                                                        {meta.label}
                                                    </span>
                                                    <h3 className="mt-2 truncate text-lg font-semibold">{p.title}</h3>
                                                </div>
                                                <div className="flex shrink-0 gap-1">
                                                    <button onClick={() => publishToWebsite(p)} className="rounded-md p-1.5 text-gray-400 hover:bg-white/10 hover:text-brand-300" aria-label="Publish to website" title="Show on the public Our Work page">
                                                        <Globe size={15} />
                                                    </button>
                                                    <button onClick={() => openEdit(p)} className="rounded-md p-1.5 text-gray-400 hover:bg-white/10 hover:text-white" aria-label="Edit project">
                                                        <Pencil size={15} />
                                                    </button>
                                                    <button onClick={() => deleteProject(p)} className="rounded-md p-1.5 text-gray-400 hover:bg-red-500/10 hover:text-red-300" aria-label="Delete project">
                                                        <Trash2 size={15} />
                                                    </button>
                                                </div>
                                            </div>

                                            {p.description && (
                                                <p className="mt-2 line-clamp-3 text-sm text-gray-400">{p.description}</p>
                                            )}

                                            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-gray-400">
                                                {p.techStack && (
                                                    <span className="inline-flex items-center gap-1"><GitBranch size={13} />{p.techStack}</span>
                                                )}
                                                {p.dueDate && (
                                                    <span className={`inline-flex items-center gap-1 ${overdue ? 'text-red-300' : ''}`}>
                                                        <CalendarClock size={13} />
                                                        Due {fmtDate(p.dueDate)}{overdue ? ' · overdue' : ''}
                                                    </span>
                                                )}
                                                {p.repoUrl && (
                                                    <a href={safeUrl(p.repoUrl)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-brand-300 hover:underline">
                                                        <Github size={13} /> Repository <ExternalLink size={11} />
                                                    </a>
                                                )}
                                            </div>

                                            <div className="mt-4 border-t border-white/10 pt-4">
                                                <div className="flex items-center justify-between text-xs">
                                                    <span className="inline-flex items-center gap-1.5 text-gray-400">
                                                        <Users size={13} /> Team · {p.members.length}
                                                        <span className="text-gray-600">·</span>
                                                        {projectTaskCount} team task{projectTaskCount === 1 ? '' : 's'}
                                                    </span>
                                                    {tasks.length > 0 && team.length > 0 && (
                                                        <span className="text-gray-400">Team task completion <b className="text-white">{pct}%</b></span>
                                                    )}
                                                </div>
                                                {tasks.length > 0 && team.length > 0 && (
                                                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                                                        <div className="h-full rounded-full bg-brand-400 transition-all" style={{ width: `${pct}%` }} />
                                                    </div>
                                                )}
                                                {p.members.length === 0 ? (
                                                    <p className="mt-3 text-sm text-gray-500">
                                                        No students yet. <button onClick={() => openEdit(p)} className="py-2.5 text-brand-300 hover:underline">Assign students</button>
                                                    </p>
                                                ) : (
                                                    <ul className="mt-3 space-y-2">
                                                        {p.members.map((m) => {
                                                            const st = studentById.get(m.userId);
                                                            return (
                                                                <li key={m.userId}>
                                                                    <button
                                                                        onClick={() => { setFocusStudent(m.userId); setTab('progress'); }}
                                                                        className="flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left hover:bg-white/5"
                                                                        title="See this student's tasks"
                                                                    >
                                                                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-400/15 text-xs font-bold text-brand-300">
                                                                            {initials(m.name)}
                                                                        </span>
                                                                        <span className="min-w-0 flex-1">
                                                                            <span className="block truncate text-sm font-medium">{m.name}</span>
                                                                            <span className="block truncate text-xs text-gray-500">
                                                                                {m.role || 'Member'}{st ? '' : ' · no longer enrolled'}
                                                                            </span>
                                                                        </span>
                                                                        {st && st.assigned > 0 && (
                                                                            <span className="shrink-0 font-mono text-xs text-gray-400">
                                                                                {st.done}/{st.assigned}
                                                                            </span>
                                                                        )}
                                                                    </button>
                                                                </li>
                                                            );
                                                        })}
                                                    </ul>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}

                        {students.length > 0 && unassigned.length > 0 && projects.length > 0 && (
                            <div className="rounded-xl bg-amber-500/5 px-4 py-3 text-sm ring-1 ring-amber-500/20">
                                <span className="font-medium text-amber-200">Not on any project ({unassigned.length}):</span>{' '}
                                <span className="text-gray-300">{unassigned.map((s) => s.name).join(', ')}</span>
                            </div>
                        )}
                    </div>
                ) : (
                    <ProgressView
                        tasks={tasks}
                        students={visibleStudents}
                        allCount={students.length}
                        projects={projects}
                        projectsOf={projectsOf}
                        projectFilter={projectFilter}
                        setProjectFilter={setProjectFilter}
                        onFocus={setFocusStudent}
                    />
                )}
            </CardContent>

            {/* Create / edit project */}
            <AnimatePresence>
                {draft && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 z-50 flex justify-center overflow-y-auto bg-black/60 p-4"
                        data-lenis-prevent
                        onClick={() => !saving && setDraft(null)}
                    >
                        <motion.div
                            initial={{ opacity: 0, y: 16, scale: 0.98 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: 16, scale: 0.98 }}
                            className="my-auto w-full max-w-2xl rounded-2xl bg-[#111] p-6 ring-1 ring-white/10"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <div className="flex items-center justify-between gap-3">
                                <h3 className="text-xl font-semibold">{draft.id ? 'Edit project' : 'New project'}</h3>
                                <button onClick={() => setDraft(null)} className="text-gray-400 hover:text-white" aria-label="Close">
                                    <X size={20} />
                                </button>
                            </div>

                            <div className="mt-5 space-y-4">
                                <div>
                                    <label className="mb-1.5 block text-sm font-medium">Project title *</label>
                                    <input className={inputCls} value={draft.title} maxLength={160}
                                        onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                                        placeholder="e.g. AI attendance system for colleges" />
                                </div>
                                <div>
                                    <label className="mb-1.5 block text-sm font-medium">Description</label>
                                    <textarea className={inputCls} rows={3} value={draft.description}
                                        onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                                        placeholder="What will the team build? Scope, deliverables, milestones…" />
                                </div>
                                <div className="grid gap-4 sm:grid-cols-3">
                                    <div>
                                        <label className="mb-1.5 block text-sm font-medium">Status</label>
                                        <select className={`${inputCls} bg-[#141414] [&>option]:bg-[#141414]`} value={draft.status}
                                            onChange={(e) => setDraft({ ...draft, status: e.target.value as ProjectStatus })}>
                                            {(Object.keys(STATUS_META) as ProjectStatus[]).map((s) => (
                                                <option key={s} value={s}>{STATUS_META[s].label}</option>
                                            ))}
                                        </select>
                                    </div>
                                    <div>
                                        <label className="mb-1.5 block text-sm font-medium">Due date</label>
                                        <input type="date" className={`${inputCls} [color-scheme:dark]`} value={draft.dueDate}
                                            onChange={(e) => setDraft({ ...draft, dueDate: e.target.value })} />
                                    </div>
                                    <div>
                                        <label className="mb-1.5 block text-sm font-medium">Tech stack</label>
                                        <input className={inputCls} value={draft.techStack} maxLength={300}
                                            onChange={(e) => setDraft({ ...draft, techStack: e.target.value })}
                                            placeholder="Next.js, Python…" />
                                    </div>
                                </div>
                                <div>
                                    <label className="mb-1.5 block text-sm font-medium">Repository link</label>
                                    <input className={inputCls} value={draft.repoUrl} maxLength={500}
                                        onChange={(e) => setDraft({ ...draft, repoUrl: e.target.value })}
                                        placeholder="https://github.com/…" />
                                </div>

                                <div>
                                    <div className="mb-2 flex items-center justify-between">
                                        <label className="text-sm font-medium">
                                            Team: enrolled students ({Object.keys(draft.members).length} selected)
                                        </label>
                                        {students.length > 6 && (
                                            <div className="relative">
                                                <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-500" />
                                                <input value={memberQuery} onChange={(e) => setMemberQuery(e.target.value)}
                                                    placeholder="Search"
                                                    className="w-40 rounded-md border border-white/10 bg-white/5 py-1 pl-7 pr-2 text-xs text-white focus:outline-none focus:border-brand-500" />
                                            </div>
                                        )}
                                    </div>
                                    {students.length === 0 ? (
                                        <p className="rounded-lg bg-white/5 px-4 py-3 text-sm text-gray-400">
                                            No students are enrolled in this internship yet. You can create the project now and add the team later.
                                        </p>
                                    ) : (
                                        <ul className="max-h-64 space-y-1.5 overflow-y-auto pr-1">
                                            {students
                                                .filter((s) => {
                                                    const q = memberQuery.trim().toLowerCase();
                                                    return !q || s.name.toLowerCase().includes(q) || (s.email || '').toLowerCase().includes(q);
                                                })
                                                .map((s) => {
                                                    const on = s.userId in draft.members;
                                                    const others = (projectsOf.get(s.userId) || []).filter((p) => p.id !== draft.id);
                                                    return (
                                                        <li key={s.userId}
                                                            className={`flex items-center gap-3 rounded-lg px-3 py-2 ring-1 transition ${
                                                                on ? 'bg-brand-400/10 ring-brand-400/40' : 'bg-white/[0.03] ring-white/10 hover:ring-white/20'
                                                            }`}>
                                                            <button type="button" onClick={() => toggleMember(s.userId)}
                                                                className="flex min-w-0 flex-1 items-center gap-3 text-left">
                                                                <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
                                                                    on ? 'border-brand-400 bg-brand-400 text-ink-950' : 'border-white/25'
                                                                }`}>
                                                                    {on && <Check size={13} strokeWidth={3} />}
                                                                </span>
                                                                <span className="min-w-0">
                                                                    <span className="block truncate text-sm font-medium">{s.name}</span>
                                                                    <span className="block truncate text-xs text-gray-500">
                                                                        {s.email}{others.length ? ` · also on ${others.map((p) => p.title).join(', ')}` : ''}
                                                                    </span>
                                                                </span>
                                                            </button>
                                                            {on && (
                                                                <input
                                                                    value={draft.members[s.userId]}
                                                                    onChange={(e) => setDraft({ ...draft, members: { ...draft.members, [s.userId]: e.target.value } })}
                                                                    placeholder="Role (e.g. Team lead)"
                                                                    maxLength={60}
                                                                    className="w-40 shrink-0 rounded-md border border-white/10 bg-black/30 px-2 py-1 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-brand-500"
                                                                />
                                                            )}
                                                        </li>
                                                    );
                                                })}
                                        </ul>
                                    )}
                                </div>

                                {formError && <p className="text-sm text-red-300">{formError}</p>}

                                <div className="flex flex-wrap gap-3 pt-2">
                                    <Button variant="primary" className="flex-1" onClick={saveDraft} disabled={saving}>
                                        {saving ? 'Saving…' : draft.id ? 'Save project' : 'Create project'}
                                    </Button>
                                    <Button variant="outline" onClick={() => setDraft(null)} disabled={saving}>Cancel</Button>
                                </div>
                            </div>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* One student's task-by-task detail */}
            <AnimatePresence>
                {focused && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 z-50 flex justify-end bg-black/60"
                        onClick={() => setFocusStudent(null)}
                    >
                        <motion.aside
                            initial={{ y: 20, opacity: 0 }}
                            animate={{ y: 0, opacity: 1 }}
                            exit={{ y: 20, opacity: 0 }}
                            transition={{ type: 'spring', damping: 28, stiffness: 260 }}
                            className="h-full w-full max-w-md overflow-y-auto bg-[#111] p-6 ring-1 ring-white/10"
                            data-lenis-prevent
                            onClick={(e) => e.stopPropagation()}
                        >
                            <div className="flex items-start justify-between gap-3">
                                <div className="flex items-center gap-3">
                                    <span className="flex h-11 w-11 items-center justify-center rounded-full bg-brand-400 text-sm font-bold text-ink-950">
                                        {initials(focused.name)}
                                    </span>
                                    <div>
                                        <div className="font-semibold">{focused.name}</div>
                                        <div className="text-xs text-gray-400">{focused.email}</div>
                                        {focused.college && <div className="text-xs text-gray-500">{focused.college}</div>}
                                    </div>
                                </div>
                                <button onClick={() => setFocusStudent(null)} className="text-gray-400 hover:text-white" aria-label="Close">
                                    <X size={20} />
                                </button>
                            </div>

                            <div className="mt-5 grid grid-cols-3 gap-2 text-center">
                                {[
                                    ['Completed', `${focused.done}/${focused.assigned}`],
                                    ['Submitted', String(focused.submitted)],
                                    ['Points', String(focused.points)],
                                ].map(([k, v]) => (
                                    <div key={k} className="rounded-lg bg-white/5 py-3">
                                        <div className="font-mono text-lg font-semibold">{v}</div>
                                        <div className="text-[11px] uppercase tracking-wide text-gray-500">{k}</div>
                                    </div>
                                ))}
                            </div>

                            {focused.timeline && (
                                <div className="mt-5 rounded-lg bg-white/[0.04] p-4 ring-1 ring-white/10">
                                    <div className="text-xs uppercase tracking-wide text-gray-500">Their internship period</div>
                                    <div className="mt-2"><TimelineCell t={focused.timeline} /></div>
                                    {focused.timeline.phase !== 'completed' && (
                                        <p className="mt-2 text-xs text-gray-400">
                                            {focused.timeline.minPeriodMet
                                                ? 'Can request completion once every task is approved.'
                                                : `Can request completion from ${fmtDate(focused.timeline.earliestCompletionDate)} (if all tasks are done).`}
                                            {' '}You can complete them yourself at any time.
                                        </p>
                                    )}
                                    <StudentDatesEditor key={focused.userId} student={focused} onSaved={load} />
                                </div>
                            )}

                            {(projectsOf.get(focused.userId) || []).length > 0 && (
                                <div className="mt-5">
                                    <div className="text-xs uppercase tracking-wide text-gray-500">Projects</div>
                                    <div className="mt-2 flex flex-wrap gap-2">
                                        {(projectsOf.get(focused.userId) || []).map((p) => {
                                            const role = p.members.find((m) => m.userId === focused.userId)?.role;
                                            return (
                                                <span key={p.id} className="rounded-full bg-brand-400/10 px-3 py-1 text-xs text-brand-200 ring-1 ring-brand-400/30">
                                                    {p.title}{role ? ` · ${role}` : ''}
                                                </span>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}

                            <div className="mt-6 text-xs uppercase tracking-wide text-gray-500">Tasks</div>
                            {tasks.length === 0 ? (
                                <p className="mt-2 text-sm text-gray-400">This internship has no tasks yet.</p>
                            ) : (
                                <ol className="mt-2 space-y-2">
                                    {tasks.map((t, i) => {
                                        const c = focused.progress.find((p) => p.taskId === t.id);
                                        if (c?.status === 'not_assigned') return null;
                                        const m = cellMeta(c?.status || 'not_started');
                                        return (
                                            <li key={t.id} className="rounded-lg bg-white/[0.04] p-3 ring-1 ring-white/10">
                                                <div className="flex items-start gap-3">
                                                    <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md ring-1 ${m.cls}`}>
                                                        <m.Icon size={14} />
                                                    </span>
                                                    <div className="min-w-0 flex-1">
                                                        <div className="text-sm font-medium">
                                                            <span className="mr-1 font-mono text-gray-500">{String(i + 1).padStart(2, '0')}</span>
                                                            {t.title}
                                                            {t.projectTitle && (
                                                                <span className="ml-2 rounded bg-sky-500/10 px-1.5 py-0.5 text-[10px] font-medium text-sky-300 ring-1 ring-sky-500/25">{t.projectTitle}</span>
                                                            )}
                                                        </div>
                                                        <div className="mt-0.5 text-xs text-gray-400">
                                                            {m.label}
                                                            {c?.submittedAt ? ` · ${fmtDate(c.submittedAt)}` : ''}
                                                            {c?.pointsAwarded ? ` · ${c.pointsAwarded} pts` : ''}
                                                        </div>
                                                        {(c?.githubLink || c?.fileUrl) && (
                                                            <div className="mt-1.5 flex flex-wrap gap-3 text-xs">
                                                                {c.githubLink && (
                                                                    <a href={safeUrl(c.githubLink)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-brand-300 hover:underline">
                                                                        <Github size={12} /> Code
                                                                    </a>
                                                                )}
                                                                {c.fileUrl && (
                                                                    <a href={safeUrl(c.fileUrl)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-brand-300 hover:underline">
                                                                        <ExternalLink size={12} /> File
                                                                    </a>
                                                                )}
                                                            </div>
                                                        )}
                                                        {c?.feedback && <p className="mt-1.5 text-xs italic text-gray-500">&ldquo;{c.feedback}&rdquo;</p>}
                                                    </div>
                                                </div>
                                            </li>
                                        );
                                    })}
                                </ol>
                            )}
                        </motion.aside>
                    </motion.div>
                )}
            </AnimatePresence>
        </Card>
    );
}

function ProgressView({
    tasks, students, allCount, projects, projectsOf, projectFilter, setProjectFilter, onFocus,
}: {
    tasks: WTask[];
    students: Student[];
    allCount: number;
    projects: Project[];
    projectsOf: Map<string, Project[]>;
    projectFilter: number | 'all';
    setProjectFilter: (v: number | 'all') => void;
    onFocus: (id: string) => void;
}) {
    if (allCount === 0) {
        return <div className="py-10 text-center text-sm text-gray-400">No students are enrolled in this internship yet.</div>;
    }

    return (
        <div>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                {projects.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                        <FilterChip on={projectFilter === 'all'} onClick={() => setProjectFilter('all')}>All students</FilterChip>
                        {projects.map((p) => (
                            <FilterChip key={p.id} on={projectFilter === p.id} onClick={() => setProjectFilter(p.id)}>
                                {p.title}
                            </FilterChip>
                        ))}
                    </div>
                ) : <span />}
                <div className="flex flex-wrap gap-3 text-[11px] text-gray-400">
                    {(['approved', 'pending', 'rejected', 'not_started'] as const).map((s) => {
                        const m = cellMeta(s);
                        return (
                            <span key={s} className="inline-flex items-center gap-1.5">
                                <span className={`flex h-4 w-4 items-center justify-center rounded ring-1 ${m.cls}`}><m.Icon size={10} /></span>
                                {m.label}
                            </span>
                        );
                    })}
                </div>
            </div>

            {tasks.length === 0 ? (
                <p className="rounded-lg bg-white/5 px-4 py-3 text-sm text-gray-400">
                    This internship has no tasks yet, so there&apos;s no task progress to show. Add tasks above.
                </p>
            ) : students.length === 0 ? (
                <p className="py-6 text-center text-sm text-gray-400">No students on this project yet.</p>
            ) : (
                <div className="overflow-x-auto rounded-xl md:ring-1 md:ring-white/10">
                    <table className="table-cards matrix-cards w-full border-collapse text-sm">
                        <thead>
                            <tr className="bg-white/[0.03] text-left text-xs text-gray-400">
                                <th className="sticky left-0 z-10 min-w-[220px] bg-[#151515] px-4 py-3 font-medium">Student</th>
                                <th className="px-3 py-3 font-medium">Own timeline</th>
                                <th className="px-3 py-3 font-medium">Done</th>
                                {tasks.map((t, i) => (
                                    <th key={t.id} className={`px-1.5 py-3 text-center font-mono font-medium ${t.projectId ? 'text-sky-300' : ''}`} title={t.projectTitle ? `${t.title} — ${t.projectTitle} team only` : t.title}>
                                        T{String(i + 1).padStart(2, '0')}{t.projectId ? '*' : ''}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {students.map((s) => {
                                const pct = s.assigned ? Math.round((s.done / s.assigned) * 100) : 0;
                                const ps = projectsOf.get(s.userId) || [];
                                return (
                                    <tr key={s.userId} className="border-t border-white/5 hover:bg-white/[0.03]">
                                        <td className="sticky left-0 z-10 bg-[#111] px-4 py-2.5">
                                            <button onClick={() => onFocus(s.userId)} className="flex items-center gap-3 text-left">
                                                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-400/15 text-xs font-bold text-brand-300">
                                                    {initials(s.name)}
                                                </span>
                                                <span className="min-w-0">
                                                    <span className="block truncate font-medium hover:text-brand-300">{s.name}</span>
                                                    <span className="block truncate text-xs text-gray-500">
                                                        {ps.length ? ps.map((p) => p.title).join(', ') : 'No project'}
                                                    </span>
                                                </span>
                                            </button>
                                        </td>
                                        <td data-label="Timeline" className="px-3 py-2.5"><TimelineCell t={s.timeline} /></td>
                                        <td data-label="Done" className="px-3 py-2.5">
                                            <div className="flex items-center gap-2">
                                                <div className="h-1.5 w-14 overflow-hidden rounded-full bg-white/10">
                                                    <div className="h-full rounded-full bg-brand-400" style={{ width: `${pct}%` }} />
                                                </div>
                                                <span className="font-mono text-xs text-gray-300">{s.done}/{s.assigned}</span>
                                            </div>
                                        </td>
                                        {s.progress.map((c, i) => {
                                            const m = cellMeta(c.status);
                                            return (
                                                <td key={c.taskId} data-label={`T${String(i + 1).padStart(2, '0')}`} className="matrix-task px-1.5 py-2.5 text-center">
                                                    <button
                                                        onClick={() => onFocus(s.userId)}
                                                        title={`${tasks[i]?.title} — ${m.label}${c.submittedAt ? ` (${fmtDate(c.submittedAt)})` : ''}`}
                                                        className={`mx-auto flex h-7 w-7 items-center justify-center rounded-md ring-1 transition hover:scale-110 ${m.cls}`}
                                                    >
                                                        <m.Icon size={14} />
                                                    </button>
                                                </td>
                                            );
                                        })}
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}

function FilterChip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
    return (
        <button
            onClick={onClick}
            className={`max-w-[200px] truncate rounded-full px-3 py-1 text-xs font-medium ring-1 transition ${
                on ? 'bg-brand-400 text-ink-950 ring-brand-400' : 'bg-white/5 text-gray-300 ring-white/10 hover:ring-white/25'
            }`}
        >
            {children}
        </button>
    );
}

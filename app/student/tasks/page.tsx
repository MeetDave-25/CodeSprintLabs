'use client';

import React, { useState } from 'react';
import { motion } from 'framer-motion';
import Link from 'next/link';
import { CheckCircle, Clock, AlertCircle, Upload, Calendar, Filter, Briefcase, BookOpen, ArrowRight, X, Loader2, Github, Award, MessageSquare, Users } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import Button from '@/components/ui/Button';

import api from '@/lib/api';

interface Task {
    id: string;
    title: string;
    description: string;
    dueDate: string;
    status: 'pending' | 'completed' | 'overdue' | 'in_progress' | 'approved' | 'rejected' | 'not_started';
    difficulty: 'Easy' | 'Medium' | 'Hard';
    points: number;
    source: 'internship' | 'course';
    sourceName: string;
    activityId?: string;
    feedback?: string;
    projectTitle?: string | null;
}

interface Internship {
    id: string;
    title: string;
    progress: number;
    tasksCompleted: number;
    totalTasks: number;
    deadline: string;
}

export default function TasksPage() {
    const [selectedStatus, setSelectedStatus] = useState<'all' | 'pending' | 'completed' | 'overdue'>('all');
    const [selectedSource, setSelectedSource] = useState<'all' | 'internship' | 'course'>('all');
    const [selectedTask, setSelectedTask] = useState<Task | null>(null);
    const [tasks, setTasks] = useState<Task[]>([]);
    const [internships, setInternships] = useState<Internship[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [submissionFile, setSubmissionFile] = useState('');
    const [submissionLink, setSubmissionLink] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [submitError, setSubmitError] = useState('');
    const [toast, setToast] = useState('');

    const openSubmit = (task: Task) => {
        setSelectedTask(task);
        setSubmissionLink('');
        setSubmissionFile('');
        setSubmitError('');
    };
    const closeSubmit = () => {
        if (submitting) return;
        setSelectedTask(null);
        setSubmitError('');
    };

    // Close the dialog with Escape and stop the page behind it from scrolling.
    React.useEffect(() => {
        if (!selectedTask) return;
        const prev = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !submitting) setSelectedTask(null); };
        window.addEventListener('keydown', onKey);
        return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey); };
    }, [selectedTask, submitting]);

    React.useEffect(() => {
        if (!toast) return;
        const t = setTimeout(() => setToast(''), 3500);
        return () => clearTimeout(t);
    }, [toast]);

    React.useEffect(() => {
        const fetchData = async () => {
            try {
                // Fetch tasks
                const tasksRes = await api.get('/student/tasks');
                console.log('Tasks API Response:', tasksRes.data);
                // API returns { tasks: [...] } format
                const tasksData = tasksRes.data.tasks || [];
                console.log('Tasks data parsed:', tasksData.length, 'tasks');
                setTasks(tasksData.map((t: any) => ({
                    id: t.id || t._id,
                    title: t.title,
                    description: t.description || '',
                    dueDate: t.dueDate || new Date().toISOString(),
                    status: t.submissionStatus || t.status || 'not_started',
                    difficulty: t.difficulty || 'Medium',
                    points: t.points || 0,
                    source: t.source || 'internship',
                    sourceName: t.sourceName || t.internshipTitle || t.courseTitle || 'Unknown',
                    activityId: t.activityId,
                    internshipId: t.internshipId,
                    dayNumber: t.dayNumber,
                    feedback: t.feedback || '',
                    projectTitle: t.projectTitle || null,
                })));

                // Fetch my internships
                const internshipsRes = await api.get('/student/my-internships');
                console.log('Internships API Response:', internshipsRes.data);
                if (internshipsRes.data.status === 'success') {
                    const internshipsData = internshipsRes.data.data || [];
                    setInternships(internshipsData.map((i: any) => ({
                        id: i.id || i._id || i.internshipId,
                        title: i.title || i.internshipTitle || 'Untitled',
                        progress: i.progress || 0,
                        tasksCompleted: i.tasksCompleted || 0,
                        totalTasks: i.totalTasks || 0,
                        deadline: i.deadline || i.endDate || new Date().toISOString()
                    })));
                }
            } catch (err) {
                console.error('Error fetching data:', err);
            } finally {
                setIsLoading(false);
            }
        };
        fetchData();
    }, []);

    const handleSubmit = async () => {
        if (!selectedTask || submitting) return;
        setSubmitError('');

        // Accept "github.com/user/repo" too: add https:// when it is missing.
        let link = submissionLink.trim();
        if (!link) {
            setSubmitError('Please paste your GitHub repository link.');
            return;
        }
        if (!/^[a-z][a-z0-9+.-]*:/i.test(link)) link = `https://${link}`;
        try {
            const u = new URL(link);
            if (!['http:', 'https:'].includes(u.protocol) || !u.hostname.includes('.')) throw new Error('bad');
        } catch {
            setSubmitError('That does not look like a valid link. Example: https://github.com/your-name/your-repo');
            return;
        }

        setSubmitting(true);
        try {
            const res = await api.post(`/student/tasks/${selectedTask.id}/submit`, {
                githubLink: link,
                notes: submissionFile,
            });
            const wasResubmit = selectedTask.status === 'rejected';
            setTasks((prev) => prev.map((t) => (t.id === selectedTask.id ? { ...t, status: 'pending', feedback: '' } : t)));
            setSelectedTask(null);
            setSubmissionLink('');
            setSubmissionFile('');
            setToast(res.data?.message || (wasResubmit ? 'Task resubmitted for review' : 'Task submitted successfully'));
        } catch (error: any) {
            const msg = error.response?.data?.message || 'Could not submit the task. Please check your internet and try again.';
            setSubmitError(msg);
            // The server says it is already submitted: show it as under review instead of an error loop.
            if (error.response?.status === 400 && /waiting for review|already approved/i.test(msg)) {
                setTasks((prev) => prev.map((t) => (t.id === selectedTask.id
                    ? { ...t, status: /approved/i.test(msg) ? 'approved' : 'pending' }
                    : t)));
            }
        } finally {
            setSubmitting(false);
        }
    };

    const filteredTasks = tasks.filter(task => {
        // Map not_started to pending for filtering purposes
        const taskStatus = task.status === 'not_started' ? 'pending' : task.status;
        const matchesStatus = selectedStatus === 'all' || taskStatus === selectedStatus;
        const matchesSource = selectedSource === 'all' || task.source === selectedSource;
        return matchesStatus && matchesSource;
    });

    const stats = {
        total: tasks.length,
        pending: tasks.filter(t => t.status === 'pending' || t.status === 'not_started').length,
        completed: tasks.filter(t => t.status === 'completed' || t.status === 'approved').length,
        overdue: tasks.filter(t => t.status === 'overdue').length,
        rejected: tasks.filter(t => t.status === 'rejected').length,
        totalPoints: tasks.filter(t => t.status === 'completed' || t.status === 'approved').reduce((sum, t) => sum + t.points, 0),
    };

    return (
        <div className="p-6 space-y-6">
            {/* Header */}
            <div>
                <h1 className="text-4xl font-bold mb-2">Daily Tasks</h1>
                <p className="text-gray-400">Complete tasks from your enrolled internships and courses</p>
            </div>

            {/* Stats Cards */}
            <div className="grid grid-cols-2 md:grid-cols-6 gap-4">
                <Card className="bg-[#141414]/90 backdrop-blur-md">
                    <CardContent className="p-4">
                        <div className="text-2xl font-bold gradient-text">{stats.total}</div>
                        <div className="text-sm text-gray-400">Total Tasks</div>
                    </CardContent>
                </Card>
                <Card className="bg-[#141414]/90 backdrop-blur-md">
                    <CardContent className="p-4">
                        <div className="text-2xl font-bold text-yellow-400">{stats.pending}</div>
                        <div className="text-sm text-gray-400">Not Started</div>
                    </CardContent>
                </Card>
                <Card className="bg-[#141414]/90 backdrop-blur-md">
                    <CardContent className="p-4">
                        <div className="text-2xl font-bold text-blue-400">{tasks.filter(t => t.status === 'pending').length}</div>
                        <div className="text-sm text-gray-400">Under Review</div>
                    </CardContent>
                </Card>
                <Card className="bg-[#141414]/90 backdrop-blur-md">
                    <CardContent className="p-4">
                        <div className="text-2xl font-bold text-green-400">{stats.completed}</div>
                        <div className="text-sm text-gray-400">Approved</div>
                    </CardContent>
                </Card>
                <Card className="bg-[#141414]/90 backdrop-blur-md">
                    <CardContent className="p-4">
                        <div className="text-2xl font-bold text-red-400">{stats.rejected}</div>
                        <div className="text-sm text-gray-400">Needs Revision</div>
                    </CardContent>
                </Card>
                <Card className="bg-[#141414]/90 backdrop-blur-md">
                    <CardContent className="p-4">
                        <div className="text-2xl font-bold gradient-text">{stats.totalPoints}</div>
                        <div className="text-sm text-gray-400">Points Earned</div>
                    </CardContent>
                </Card>
            </div>

            {/* My Internships Section */}
            <div className="space-y-4">
                <div className="flex items-center justify-between">
                    <h2 className="text-2xl font-bold">My Internships</h2>
                    <Link href="/internships">
                        <Button variant="outline">
                            <Briefcase size={16} className="mr-2" />
                            Browse More Internships
                        </Button>
                    </Link>
                </div>

                <div className="grid md:grid-cols-2 gap-4">
                    {internships.map((internship) => (
                        <Link key={internship.id} href={`/student/my-internships/${internship.id}`}>
                            <Card hover3d glow className="cursor-pointer">
                                <CardHeader>
                                    <div className="flex items-center gap-2 mb-2">
                                        <Briefcase size={20} className="text-brand-400" />
                                        <CardTitle className="text-lg">{internship.title}</CardTitle>
                                    </div>
                                    <div className="space-y-2">
                                        <div className="flex items-center justify-between text-sm">
                                            <span className="text-gray-400">Progress</span>
                                            <span className="font-semibold">{internship.progress}%</span>
                                        </div>
                                        <div className="w-full h-2 bg-white/10 rounded-full overflow-hidden">
                                            <div
                                                className="h-full bg-brand-400 on-neon hover:bg-brand-300"
                                                style={{ width: `${internship.progress}%` }}
                                            />
                                        </div>
                                        <div className="flex items-center justify-between text-sm text-gray-400">
                                            <span>{internship.tasksCompleted} / {internship.totalTasks} tasks completed</span>
                                            <span>Due: {new Date(internship.deadline).toLocaleDateString()}</span>
                                        </div>
                                    </div>
                                </CardHeader>
                            </Card>
                        </Link>
                    ))}
                    {internships.length === 0 && !isLoading && (
                        <div className="col-span-2 text-center py-8 text-gray-400">
                            No internships enrolled yet. <Link href="/internships" className="text-brand-400 hover:underline">Browse internships</Link>
                        </div>
                    )}
                </div>
            </div>

            {/* Filters */}
            <div className="space-y-3">
                <div className="flex items-center gap-2">
                    <Filter size={18} className="text-gray-400" />
                    <span className="text-sm text-gray-400">Filter by Status:</span>
                    <div className="flex gap-2">
                        {(['all', 'pending', 'completed', 'overdue'] as const).map((status) => (
                            <button
                                key={status}
                                onClick={() => setSelectedStatus(status)}
                                className={`px-4 py-2 rounded-lg capitalize transition-all ${selectedStatus === status
                                    ? 'bg-brand-400 on-neon hover:bg-brand-300 text-white'
                                    : 'bg-white/5 text-gray-400 hover:bg-white/10'
                                    }`}
                            >
                                {status}
                            </button>
                        ))}
                    </div>
                </div>

                <div className="flex items-center gap-2">
                    <Filter size={18} className="text-gray-400" />
                    <span className="text-sm text-gray-400">Filter by Source:</span>
                    <div className="flex gap-2">
                        {(['all', 'internship', 'course'] as const).map((source) => (
                            <button
                                key={source}
                                onClick={() => setSelectedSource(source)}
                                className={`px-4 py-2 rounded-lg capitalize transition-all ${selectedSource === source
                                    ? 'bg-brand-400 on-neon hover:bg-brand-300 text-white'
                                    : 'bg-white/5 text-gray-400 hover:bg-white/10'
                                    }`}
                            >
                                {source === 'internship' ? (
                                    <><Briefcase size={14} className="inline mr-1" /> Internship</>
                                ) : source === 'course' ? (
                                    <><BookOpen size={14} className="inline mr-1" /> Course</>
                                ) : (
                                    'All'
                                )}
                            </button>
                        ))}
                    </div>
                </div>
            </div>

            {/* Tasks Grid */}
            <div>
                <h2 className="text-2xl font-bold mb-4">All Tasks ({filteredTasks.length} of {tasks.length})</h2>
                <div className="grid md:grid-cols-2 gap-6">
                    {filteredTasks.map((task, index) => (
                        <motion.div
                            key={task.id}
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: index * 0.1 }}
                        >
                            <TaskCard task={task} onSubmit={() => openSubmit(task)} />
                        </motion.div>
                    ))}
                </div>
            </div>

            {filteredTasks.length === 0 && (
                <div className="text-center py-20">
                    <p className="text-xl text-gray-400">No tasks found</p>
                </div>
            )}

            {/* Submission dialog */}
            {selectedTask && (
                <div
                    className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/85 backdrop-blur-sm sm:p-4"
                    onClick={closeSubmit}
                    role="dialog"
                    aria-modal="true"
                    aria-label={`Submit ${selectedTask.title}`}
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
                                    {selectedTask.status === 'rejected' ? 'Resubmit task' : 'Submit task'}
                                </p>
                                <h3 className="mt-1 text-lg font-semibold text-white break-words">{selectedTask.title}</h3>
                                <p className="mt-0.5 text-sm text-gray-300">{selectedTask.sourceName} · {selectedTask.points} points</p>
                            </div>
                            <button
                                onClick={closeSubmit}
                                className="shrink-0 rounded-lg p-2 text-gray-300 hover:bg-white/10 hover:text-white"
                                aria-label="Close"
                            >
                                <X size={20} />
                            </button>
                        </div>

                        <div className="space-y-5 px-5 py-5 sm:px-6">
                            {selectedTask.status === 'rejected' && selectedTask.feedback && (
                                <div className="rounded-xl border border-orange-400/40 bg-orange-500/15 p-4">
                                    <div className="mb-1 flex items-center gap-2 text-sm font-semibold text-orange-200">
                                        <MessageSquare size={16} /> What to fix
                                    </div>
                                    <p className="text-sm leading-relaxed text-orange-50">{selectedTask.feedback}</p>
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
                                        value={submissionLink}
                                        onChange={(e) => { setSubmissionLink(e.target.value); setSubmitError(''); }}
                                        onKeyDown={(e) => { if (e.key === 'Enter') handleSubmit(); }}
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
                                    value={submissionFile}
                                    onChange={(e) => setSubmissionFile(e.target.value)}
                                    placeholder="What you built, live demo link, anything the reviewer should know…"
                                    className="w-full resize-none rounded-lg border border-white/15 bg-black/40 px-4 py-3 text-white placeholder-gray-500 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-400/30"
                                />
                            </div>

                            {submitError && (
                                <div role="alert" className="flex items-start gap-2 rounded-lg border border-red-400/40 bg-red-500/15 px-3 py-2.5 text-sm text-red-100">
                                    <AlertCircle size={16} className="mt-0.5 shrink-0 text-red-300" />
                                    <span>{submitError}</span>
                                </div>
                            )}

                            <div className="flex flex-col-reverse gap-3 sm:flex-row">
                                <Button variant="outline" className="flex-1" onClick={closeSubmit} disabled={submitting}>
                                    Cancel
                                </Button>
                                <Button variant="primary" className="flex-1" onClick={handleSubmit} disabled={submitting}>
                                    {submitting ? (
                                        <><Loader2 size={16} className="mr-2 animate-spin" /> Submitting…</>
                                    ) : (
                                        <><Upload size={16} className="mr-2" /> {selectedTask.status === 'rejected' ? 'Resubmit' : 'Submit'}</>
                                    )}
                                </Button>
                            </div>
                        </div>
                    </motion.div>
                </div>
            )}

            {/* Success message */}
            {toast && (
                <div
                    role="status"
                    className="fixed bottom-6 left-1/2 z-[110] flex -translate-x-1/2 items-center gap-2 rounded-xl border border-green-400/40 bg-[#0f1f14] px-4 py-3 text-sm font-medium text-green-200 shadow-2xl"
                >
                    <CheckCircle size={18} className="text-green-400" />
                    {toast}
                </div>
            )}
        </div>
    );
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
function TaskCard({ task, onSubmit }: { task: Task; onSubmit: () => void }) {
    const st = STATUS_STYLE[task.status] || STATUS_STYLE.not_started;
    const canSubmit = task.status === 'not_started' || task.status === 'in_progress' || task.status === 'rejected' || task.status === 'overdue';

    return (
        <div className={`flex h-full flex-col rounded-xl border border-white/[0.12] border-t-4 ${st.accent} bg-[#141414] p-5 shadow-lg transition-colors hover:border-white/20`}>
            <div className="mb-3 flex flex-wrap items-center gap-2">
                <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${st.pill}`}>
                    <st.Icon size={13} /> {st.label}
                </span>
                <span className={`rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${DIFFICULTY_STYLE[task.difficulty] || 'text-gray-200 ring-white/25'}`}>
                    {task.difficulty}
                </span>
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
            {task.description && (
                <p className="mt-1.5 line-clamp-3 text-sm leading-relaxed text-gray-300">{task.description}</p>
            )}

            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-gray-300">
                <span className="inline-flex min-w-0 items-center gap-1.5">
                    {task.source === 'internship'
                        ? <Briefcase size={15} className="shrink-0 text-brand-400" />
                        : <BookOpen size={15} className="shrink-0 text-cyan-400" />}
                    <span className="truncate">{task.sourceName}</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                    <Calendar size={15} className="text-gray-400" />
                    Due {new Date(task.dueDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                </span>
            </div>

            {task.status === 'rejected' && task.feedback && (
                <div className="mt-4 rounded-lg border border-orange-400/40 bg-orange-500/15 p-3">
                    <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-orange-200">
                        <MessageSquare size={13} /> Reviewer feedback
                    </div>
                    <p className="text-sm leading-relaxed text-orange-50">{task.feedback}</p>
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
                            {task.status === 'approved' ? 'Approved, great work!' : 'Completed'}
                        </div>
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

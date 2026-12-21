'use client';

import React, { useEffect, useState } from 'react';
import { CalendarClock, ExternalLink, FolderKanban, GitBranch, Github, Users } from 'lucide-react';
import api from '@/lib/api';
import { safeUrl } from '@/lib/safe-url';

interface Project {
    id: number;
    title: string;
    description: string | null;
    status: 'planning' | 'active' | 'review' | 'completed';
    techStack: string | null;
    repoUrl: string | null;
    dueDate: string | null;
    myRole: string | null;
    team: { name: string; role: string | null; isMe: boolean }[];
}

const STATUS: Record<string, { label: string; cls: string; dot: string }> = {
    planning: { label: 'Planning', cls: 'bg-white/[0.06] text-gray-300 ring-white/10', dot: 'bg-gray-400' },
    active: { label: 'In progress', cls: 'bg-sky-500/10 text-sky-300 ring-sky-500/25', dot: 'bg-sky-400' },
    review: { label: 'In review', cls: 'bg-amber-500/10 text-amber-300 ring-amber-500/25', dot: 'bg-amber-400' },
    completed: { label: 'Completed', cls: 'bg-emerald-500/10 text-emerald-300 ring-emerald-500/25', dot: 'bg-emerald-400' },
};

const initials = (name: string) =>
    name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || '?';

/** The projects an admin has put this student on, inside one internship. Renders nothing if there are none. */
export default function MyProjects({ internshipId }: { internshipId: string }) {
    const [projects, setProjects] = useState<Project[]>([]);

    useEffect(() => {
        let alive = true;
        api.get(`/student/my-internships/${internshipId}/projects`)
            .then((res) => { if (alive) setProjects(res.data?.data || []); })
            .catch(() => {});
        return () => { alive = false; };
    }, [internshipId]);

    if (projects.length === 0) return null;

    return (
        <section>
            <h2 className="mb-4 flex items-center gap-2 text-2xl font-bold">
                <FolderKanban size={22} className="text-brand-400" />
                Your project{projects.length > 1 ? 's' : ''}
            </h2>
            <div className="space-y-4">
                {projects.map((p) => {
                    const st = STATUS[p.status] || STATUS.planning;
                    const overdue = p.dueDate && p.status !== 'completed' && new Date(p.dueDate) < new Date();
                    return (
                        <div key={p.id} className="relative overflow-hidden rounded-2xl bg-white/[0.04] p-6 ring-1 ring-white/10">
                            <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-brand-400/10 blur-3xl" />
                            <div className="relative">
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${st.cls}`}>
                                        <span className={`h-1.5 w-1.5 rounded-full ${st.dot}`} />
                                        {st.label}
                                    </span>
                                    {p.myRole && (
                                        <span className="rounded-full bg-brand-400/15 px-2.5 py-0.5 text-xs font-semibold text-brand-300 ring-1 ring-brand-400/30">
                                            Your role: {p.myRole}
                                        </span>
                                    )}
                                </div>
                                <h3 className="mt-3 text-xl font-semibold">{p.title}</h3>
                                {p.description && (
                                    <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-gray-400">{p.description}</p>
                                )}

                                <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm text-gray-400">
                                    {p.techStack && (
                                        <span className="inline-flex items-center gap-1.5"><GitBranch size={14} />{p.techStack}</span>
                                    )}
                                    {p.dueDate && (
                                        <span className={`inline-flex items-center gap-1.5 ${overdue ? 'text-red-300' : ''}`}>
                                            <CalendarClock size={14} />
                                            Due {new Date(p.dueDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                                        </span>
                                    )}
                                    {p.repoUrl && (
                                        <a href={safeUrl(p.repoUrl)} target="_blank" rel="noopener noreferrer"
                                            className="inline-flex items-center gap-1.5 text-brand-300 hover:underline">
                                            <Github size={14} /> Repository <ExternalLink size={12} />
                                        </a>
                                    )}
                                </div>

                                {p.team.length > 0 && (
                                    <div className="mt-5 border-t border-white/10 pt-4">
                                        <div className="mb-3 flex items-center gap-1.5 text-xs uppercase tracking-wide text-gray-500">
                                            <Users size={13} /> Team · {p.team.length}
                                        </div>
                                        <div className="flex flex-wrap gap-2">
                                            {p.team.map((m, i) => (
                                                <span key={i}
                                                    className={`inline-flex items-center gap-2 rounded-full py-1 pl-1 pr-3 text-sm ring-1 ${
                                                        m.isMe ? 'bg-brand-400/10 ring-brand-400/40' : 'bg-white/5 ring-white/10'
                                                    }`}>
                                                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-400/20 text-[10px] font-bold text-brand-300">
                                                        {initials(m.name)}
                                                    </span>
                                                    {m.isMe ? 'You' : m.name}
                                                    {m.role && <span className="text-xs text-gray-500">· {m.role}</span>}
                                                </span>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>
        </section>
    );
}

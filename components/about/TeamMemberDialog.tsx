'use client';

import React, { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { X, User, Linkedin, Github, Twitter } from 'lucide-react';
import { safeUrl } from '@/lib/safe-url';

export interface TeamMember {
    _id: string;
    name: string;
    role: string;
    bio?: string;
    image?: string;
    linkedin?: string;
    github?: string;
    twitter?: string;
    gradient: string;
}

/** Full profile of one team member: photo, role, the whole bio and links. */
export default function TeamMemberDialog({ member, onClose }: { member: TeamMember; onClose: () => void }) {
    const closeRef = useRef<HTMLButtonElement>(null);
    const panelRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const opener = document.activeElement as HTMLElement | null;
        const prev = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        closeRef.current?.focus({ preventScroll: true });
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
            if (e.key !== 'Tab' || !panelRef.current) return;
            // Keep Tab inside the dialog.
            const items = panelRef.current.querySelectorAll<HTMLElement>('button, a[href]');
            const first = items[0];
            const last = items[items.length - 1];
            if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
            else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        };
        window.addEventListener('keydown', onKey);
        return () => {
            document.body.style.overflow = prev;
            window.removeEventListener('keydown', onKey);
            opener?.focus({ preventScroll: true });
        };
    }, [onClose]);

    const links = [
        { label: 'LinkedIn', url: safeUrl(member.linkedin), Icon: Linkedin },
        { label: 'GitHub', url: safeUrl(member.github), Icon: Github },
        { label: 'Twitter', url: safeUrl(member.twitter), Icon: Twitter },
    ].filter((l) => l.url);

    return (
        <div
            className="fixed inset-0 z-[100] flex items-end justify-center bg-black/85 backdrop-blur-sm sm:items-center sm:p-4"
            onClick={onClose}
            role="dialog"
            aria-modal="true"
            aria-labelledby="team-member-name"
        >
            <motion.div
                ref={panelRef}
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2 }}
                onClick={(e) => e.stopPropagation()}
                data-lenis-prevent
                className="relative max-h-[90dvh] w-full max-w-lg overflow-y-auto overscroll-contain rounded-t-2xl border border-white/15 bg-[#121212] shadow-2xl sm:rounded-2xl"
            >
                <div className="sticky top-0 z-10 h-0">
                    <button
                        ref={closeRef}
                        type="button"
                        onClick={onClose}
                        aria-label="Close"
                        className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full bg-black/60 text-white transition-colors hover:bg-black/80"
                    >
                        <X size={20} />
                    </button>
                </div>
                <div className={`flex h-44 items-center justify-center bg-gradient-to-br ${member.gradient}`}>
                    {member.image ? (
                        <img src={member.image} alt={member.name} className="h-32 w-32 rounded-full border-4 border-white/20 object-cover" />
                    ) : (
                        <div className="flex h-32 w-32 items-center justify-center rounded-full bg-white/20">
                            <User size={56} className="text-white" />
                        </div>
                    )}
                </div>
                <div className="p-5 pb-8 sm:p-6">
                    <h3 id="team-member-name" className="break-words text-2xl font-semibold tracking-tight text-white">{member.name}</h3>
                    <p className="mt-1 font-semibold text-brand-400">{member.role}</p>
                    <p className="mt-4 whitespace-pre-line break-words text-[15px] leading-relaxed text-gray-300">
                        {member.bio || 'Bio coming soon.'}
                    </p>
                    {links.length > 0 && (
                        <div className="mt-6 flex flex-wrap gap-2 border-t border-white/10 pt-5">
                            {links.map(({ label, url, Icon }) => (
                                <a
                                    key={label}
                                    href={url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/15 px-4 text-sm font-medium text-white transition-colors hover:border-brand-400 hover:text-brand-300"
                                >
                                    <Icon size={16} /> {label}
                                </a>
                            ))}
                        </div>
                    )}
                </div>
            </motion.div>
        </div>
    );
}

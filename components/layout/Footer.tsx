'use client';

import React from 'react';
import Link from 'next/link';
import { FACILITY } from '@/components/home/facility';
import { Brand } from '@/components/layout/Header';
import ThisYear from '@/components/ui/ThisYear';
import { cn } from '@/lib/utils';
import { InstallAppLink } from '@/components/pwa/InstallPrompt';

// Only routes that exist in the app — no dead links.
const columns = [
    {
        title: 'Services',
        links: [
            { label: 'IT Services', href: '/services' },
            { label: 'Our work', href: '/projects' },
            { label: 'Start a project', href: '/services#enquiry' },
            { label: 'Workshops & FDP', href: '/programs' },
        ],
    },
    {
        title: 'Programs',
        links: [
            { label: 'Internships', href: '/internships' },
            { label: 'Courses', href: '/courses' },
            { label: 'Verify a certificate', href: '/verify-certificate' },
        ],
    },
    {
        title: 'Company',
        links: [
            { label: 'About', href: '/about' },
            { label: 'Contact', href: '/contact' },
            { label: 'FAQ', href: '/faq' },
        ],
    },
    {
        title: 'Account',
        links: [
            { label: 'Sign in', href: '/auth/login' },
            { label: 'Create account', href: '/auth/register' },
            { label: 'Student dashboard', href: '/student/dashboard' },
        ],
    },
    {
        title: 'Legal',
        links: [
            { label: 'Privacy Policy', href: '/privacy' },
            { label: 'Cookie Policy', href: '/cookies' },
        ],
    },
];

/**
 * Black footer. `variant="light"` is used on the cream marketing pages and
 * adds a cream gutter plus the oversized wordmark.
 */
const Footer: React.FC<{ variant?: 'light' | 'dark' }> = ({ variant = 'dark' }) => {
    const light = variant === 'light';

    return (
        <footer className={cn(light && 'bg-cream px-3 pb-3 md:px-4 md:pb-4')}>
            <div className={cn('overflow-hidden bg-ink-950 text-white', light ? 'rounded-[36px]' : 'border-t border-white/[0.08]')}>
                <div className="mx-auto max-w-[1200px] px-5 pt-14 md:px-8">
                    <div className="grid gap-10 md:grid-cols-12">
                        <div className="md:col-span-4">
                            <Brand tone="dark" />
                            <p className="mt-4 max-w-xs text-sm leading-relaxed text-white/55">
                                An IT company building websites, SaaS, custom AI and apps — and training developers through internships, courses, workshops and FDP.
                            </p>
                        </div>
                        {columns.map((col) => (
                            <div key={col.title} className="md:col-span-2">
                                <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-400">{col.title}</h3>
                                <ul className="mt-4 space-y-3">
                                    {col.links.map((l) => (
                                        <li key={l.label}>
                                            <Link href={l.href} className="text-sm text-white/70 transition-colors hover:text-white">{l.label}</Link>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        ))}
                    </div>
                </div>

                {light && (
                    <div className="select-none overflow-hidden px-2 pb-6 pt-10" aria-hidden>
                        <div className="whitespace-nowrap text-center text-[12vw] font-bold leading-[1] tracking-[-0.05em] text-white">
                            CodeSprint<span className="text-brand-400">Labs</span>
                        </div>
                    </div>
                )}

                <div className="mx-auto flex max-w-[1200px] flex-col gap-3 border-t border-white/10 px-5 py-6 text-xs text-white/45 md:flex-row md:items-center md:justify-between md:px-8">
                    <span>Copyright © <ThisYear /> CodeSprint Labs. All rights reserved.</span>
                    <span>
                        Made with <span role="img" aria-label="love">❤️</span> by{' '}
                        <a href="https://www.meetdave.tech" target="_blank" rel="noopener" className="inline-block py-1 font-semibold text-brand-300 hover:text-brand-200 hover:underline">
                            Meet G. Dave
                        </a>
                    </span>
                    <span className="flex flex-wrap gap-x-5 gap-y-1">
                        <a href={`mailto:${FACILITY.email}`} className="hover:text-white">{FACILITY.email}</a>
                        <a href={FACILITY.phoneHref} className="hover:text-white">{FACILITY.phone}</a>
                        <span>{FACILITY.city}</span>
                        <InstallAppLink className="text-brand-300 hover:text-brand-200" />
                    </span>
                </div>
            </div>
        </footer>
    );
};

export default Footer;

'use client';

import React from 'react';
import Link from 'next/link';
import { ExternalLink, MonitorPlay } from 'lucide-react';
import Button from '@/components/ui/Button';
import { useAuth } from '@/contexts/AuthContext';
import { LMS_URL } from '@/lib/lms-url';

export default function LmsPage() {
    const { user } = useAuth();
    return (
        <div className="flex min-h-[60vh] items-center justify-center p-6">
            <div className="w-full max-w-sm text-center">
                <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-400/15 ring-1 ring-brand-400/40">
                    <MonitorPlay size={30} className="text-brand-300" />
                </div>
                <h1 className="text-2xl font-bold text-white">CodeSprint Labs LMS</h1>
                <p className="mt-2 text-gray-300">
                    For students and faculty approved for a workshop or FDP. Not registered yet?{' '}
                    <Link href="/programs" className="text-brand-300 underline">See the programs</Link>
                </p>
                <p className="mt-4 rounded-xl bg-white/5 px-4 py-3 text-sm text-gray-300 ring-1 ring-white/10">
                    Once approved, sign in there with the same email and password you use here
                    {user?.email && <>: <span className="break-all font-semibold text-white">{user.email}</span></>}
                </p>
                <Button href={`${LMS_URL}/login`} {...{ target: '_blank', rel: 'noopener noreferrer' }} variant="primary" className="mt-5 w-full">
                    Open LMS
                    <ExternalLink size={16} />
                </Button>
            </div>
        </div>
    );
}

'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, MessagesSquare } from 'lucide-react';
import Button from '@/components/ui/Button';
import api from '@/lib/api';

/** Gets a one-time login link and opens the Team Hub, already signed in. */
export default function OpenHub() {
    const [error, setError] = useState('');
    const started = useRef(false);

    const open = useCallback(async () => {
        setError('');
        try {
            const res = await api.post('/hub/ticket');
            // replace: the Back button then returns to the page before this one.
            window.location.replace(res.data.url);
        } catch (err: any) {
            setError(err?.response?.data?.message || 'Could not open Team Hub. Please check your internet and try again.');
        }
    }, []);

    useEffect(() => {
        if (started.current) return;
        started.current = true;
        open();
    }, [open]);

    return (
        <div className="flex min-h-[60vh] items-center justify-center p-6">
            <div className="w-full max-w-sm text-center">
                <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-400/15 ring-1 ring-brand-400/40">
                    <MessagesSquare size={30} className="text-brand-300" />
                </div>
                <h1 className="text-2xl font-bold text-white">Team Hub</h1>
                {error ? (
                    <>
                        <p role="alert" className="mt-2 text-gray-300">{error}</p>
                        <Button variant="primary" className="mt-5 w-full" onClick={open}>Try again</Button>
                    </>
                ) : (
                    <p role="status" className="mt-2 flex items-center justify-center gap-2 text-gray-300">
                        <Loader2 size={16} className="animate-spin" /> Opening team chat and daily reports...
                    </p>
                )}
            </div>
        </div>
    );
}

'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { BellRing, BellOff, Loader2, Share, Smartphone, X } from 'lucide-react';
import api from '@/lib/api';
import { cn } from '@/lib/utils';
import { registerServiceWorker } from '@/lib/sw-client';

const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || '';
const DISMISS_KEY = 'push-banner-dismissed';

type State = 'loading' | 'unsupported' | 'ios-install' | 'denied' | 'off' | 'on' | 'no-server';

function urlBase64ToUint8Array(base64: string) {
    const padding = '='.repeat((4 - (base64.length % 4)) % 4);
    const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
    const out = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
}

function isIos() {
    if (typeof navigator === 'undefined') return false;
    return /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

function isStandalone() {
    if (typeof window === 'undefined') return false;
    return window.matchMedia?.('(display-mode: standalone)').matches || (navigator as any).standalone === true;
}

async function getRegistration() {
    const existing = await navigator.serviceWorker.getRegistration('/');
    if (existing) return existing;
    const reg = await registerServiceWorker();
    if (!reg) throw new Error('Service worker unavailable');
    return reg;
}

/** Shared logic for turning phone notifications on/off on this device. */
export function usePushNotifications() {
    const [state, setState] = useState<State>('loading');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    const refresh = useCallback(async () => {
        if (typeof window === 'undefined') return;
        const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
        if (!supported) {
            // iPhone Safari only exposes push to sites added to the Home Screen.
            setState(isIos() && !isStandalone() ? 'ios-install' : 'unsupported');
            return;
        }
        if (!VAPID_PUBLIC_KEY) { setState('no-server'); return; }
        if (Notification.permission === 'denied') { setState('denied'); return; }
        try {
            const reg = await getRegistration();
            const sub = await reg.pushManager.getSubscription();
            if (sub && Notification.permission === 'granted') {
                // Re-link to whoever is logged in now (idempotent).
                api.post('/push/subscribe', { subscription: sub.toJSON() }).catch(() => {});
                setState('on');
            } else {
                setState('off');
            }
        } catch {
            setState('off');
        }
    }, []);

    useEffect(() => { refresh(); }, [refresh]);

    const enable = useCallback(async () => {
        setError('');
        setBusy(true);
        try {
            const permission = await Notification.requestPermission();
            if (permission !== 'granted') {
                setState(permission === 'denied' ? 'denied' : 'off');
                return;
            }
            const reg = await getRegistration();
            await navigator.serviceWorker.ready;
            let sub = await reg.pushManager.getSubscription();
            if (!sub) {
                // Some browsers never answer if their push service is unreachable: don't spin forever.
                sub = await Promise.race([
                    reg.pushManager.subscribe({
                        userVisibleOnly: true,
                        applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
                    }),
                    new Promise<never>((_, reject) =>
                        setTimeout(() => reject({ response: { data: { message: 'This browser could not reach its notification service. Try Chrome, or check your connection.' } } }), 20000)
                    ),
                ]);
            }
            await api.post('/push/subscribe', { subscription: sub.toJSON() });
            setState('on');
            api.post('/push/test').catch(() => {});
        } catch (e: any) {
            setError(e?.response?.data?.message || 'Could not turn on notifications on this device.');
        } finally {
            setBusy(false);
        }
    }, []);

    const disable = useCallback(async () => {
        setError('');
        setBusy(true);
        try {
            const reg = await navigator.serviceWorker.getRegistration('/');
            const sub = await reg?.pushManager.getSubscription();
            if (sub) {
                await api.delete('/push/subscribe', { data: { endpoint: sub.endpoint } }).catch(() => {});
                await sub.unsubscribe();
            }
            setState('off');
        } catch {
            setError('Could not turn off notifications.');
        } finally {
            setBusy(false);
        }
    }, []);

    return { state, busy, error, enable, disable };
}

/** Compact row for the bell menu. */
export function PushToggleRow() {
    const { state, busy, error, enable, disable } = usePushNotifications();
    if (state === 'loading' || state === 'unsupported' || state === 'no-server') return null;

    return (
        <div className="border-b border-white/5 px-4 py-3">
            <div className="flex items-center gap-3">
                <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-full', state === 'on' ? 'bg-brand-400/15 text-brand-300' : 'bg-white/5 text-gray-400')}>
                    {state === 'on' ? <BellRing size={16} /> : <Smartphone size={16} />}
                </span>
                <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-white">Phone notifications</div>
                    <div className="text-[11px] text-gray-400">
                        {state === 'on' && 'On for this device'}
                        {state === 'off' && 'Get alerts on your lock screen'}
                        {state === 'denied' && 'Blocked in browser settings'}
                        {state === 'ios-install' && 'Add this site to your Home Screen first'}
                    </div>
                </div>
                {(state === 'off' || state === 'on') && (
                    <button
                        type="button"
                        onClick={state === 'on' ? disable : enable}
                        disabled={busy}
                        className={cn(
                            'shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-60',
                            state === 'on' ? 'bg-white/5 text-gray-300 ring-1 ring-white/10 hover:bg-white/10' : 'bg-brand-400 text-ink-950 hover:bg-brand-300'
                        )}
                    >
                        {busy ? <Loader2 size={14} className="animate-spin" /> : state === 'on' ? 'Turn off' : 'Turn on'}
                    </button>
                )}
            </div>
            {state === 'ios-install' && <IosSteps className="mt-2" />}
            {state === 'denied' && (
                <p className="mt-2 text-[11px] text-gray-500">Allow notifications for this site in your browser or phone settings, then reload.</p>
            )}
            {error && <p className="mt-2 text-[11px] text-red-400">{error}</p>}
        </div>
    );
}

function IosSteps({ className }: { className?: string }) {
    return (
        <ol className={cn('space-y-1 text-[11px] text-gray-400', className)}>
            <li className="flex items-center gap-1.5">1. Tap <Share size={12} className="inline text-gray-300" /> <span className="text-gray-300">Share</span> in Safari</li>
            <li>2. Choose <span className="text-gray-300">Add to Home Screen</span></li>
            <li>3. Open CodeSprint from your Home Screen and turn notifications on</li>
        </ol>
    );
}

/** Dismissible card for dashboards: invites the user to turn on phone notifications. */
export function PushPromptCard({ className }: { className?: string }) {
    const { state, busy, error, enable } = usePushNotifications();
    const [dismissed, setDismissed] = useState(true);

    useEffect(() => {
        setDismissed(localStorage.getItem(DISMISS_KEY) === '1');
    }, []);

    if (dismissed || !['off', 'ios-install', 'denied'].includes(state)) return null;

    const close = () => {
        localStorage.setItem(DISMISS_KEY, '1');
        setDismissed(true);
    };

    return (
        <div className={cn('relative flex flex-col gap-3 rounded-xl bg-brand-400/[0.06] p-4 ring-1 ring-brand-400/25 sm:flex-row sm:items-center', className)}>
            <button onClick={close} className="absolute right-2 top-2 rounded p-1 text-gray-500 hover:text-white" aria-label="Dismiss">
                <X size={16} />
            </button>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-400/15 text-brand-300">
                {state === 'denied' ? <BellOff size={18} /> : <BellRing size={18} />}
            </span>
            <div className="flex-1 pr-6">
                <div className="font-semibold text-white">Get updates on your phone</div>
                <p className="mt-0.5 text-sm text-gray-400">
                    {state === 'denied'
                        ? 'Notifications are blocked for this site. Allow them in your browser or phone settings to get alerts.'
                        : 'Application received, approved, documents ready, task reviewed: see it on your lock screen the moment it happens.'}
                </p>
                {state === 'ios-install' && <IosSteps className="mt-2" />}
                {error && <p className="mt-1 text-xs text-red-400">{error}</p>}
            </div>
            {state === 'off' && (
                <button
                    type="button"
                    onClick={enable}
                    disabled={busy}
                    className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-brand-400 px-4 py-2 text-sm font-semibold text-ink-950 hover:bg-brand-300 disabled:opacity-60"
                >
                    {busy ? <Loader2 size={16} className="animate-spin" /> : <BellRing size={16} />}
                    Turn on notifications
                </button>
            )}
        </div>
    );
}

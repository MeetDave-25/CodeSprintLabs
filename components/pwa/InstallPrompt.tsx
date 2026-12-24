'use client';

import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { usePathname } from 'next/navigation';
import { Download, Plus, Share, X } from 'lucide-react';
import { LogoMark } from '@/components/ui/Logo';
import { registerServiceWorker } from '@/lib/sw-client';
import { cn } from '@/lib/utils';

/* ---------------- shared install state ---------------- */

interface BeforeInstallPromptEvent extends Event {
    prompt: () => Promise<void>;
    userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

type InstallState = { canPrompt: boolean; installed: boolean; ios: boolean };

let deferred: BeforeInstallPromptEvent | null = null;
let snapshot: InstallState = { canPrompt: false, installed: false, ios: false };
const listeners = new Set<() => void>();
const SERVER_SNAPSHOT: InstallState = { canPrompt: false, installed: false, ios: false };

function emit(next: Partial<InstallState>) {
    snapshot = { ...snapshot, ...next };
    listeners.forEach((l) => l());
}

function isStandalone() {
    return window.matchMedia?.('(display-mode: standalone)').matches || (navigator as any).standalone === true;
}

function isIos() {
    return /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

let initialised = false;
function init() {
    if (initialised || typeof window === 'undefined') return;
    initialised = true;
    // The event may have fired before React loaded; an inline script in <head> keeps it.
    const early = (window as any).__cslInstallEvent as BeforeInstallPromptEvent | undefined;
    if (early) deferred = early;
    emit({ installed: isStandalone(), ios: isIos() && !isStandalone(), canPrompt: Boolean(early) });
    window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault(); // show our own button instead of the mini-infobar
        deferred = e as BeforeInstallPromptEvent;
        emit({ canPrompt: true });
    });
    window.addEventListener('appinstalled', () => {
        deferred = null;
        emit({ canPrompt: false, installed: true });
    });
}

/** Opens the browser's install dialog. Returns true if the user installed. */
export async function promptInstall(): Promise<boolean> {
    if (!deferred) return false;
    const ev = deferred;
    deferred = null;
    emit({ canPrompt: false });
    await ev.prompt();
    const { outcome } = await ev.userChoice;
    return outcome === 'accepted';
}

export function useInstallState(): InstallState {
    return useSyncExternalStore(
        (cb) => {
            init();
            listeners.add(cb);
            return () => listeners.delete(cb);
        },
        () => snapshot,
        () => SERVER_SNAPSHOT
    );
}

/* ---------------- banner ---------------- */

const DISMISS_KEY = 'pwa-install-dismissed-at';
const DISMISS_DAYS = 14;

/**
 * Registers the service worker on every page and offers "Install app":
 * Chrome/Edge/Android get a one-tap install button, iPhone gets the
 * Share > Add to Home Screen steps. Dismissal is remembered for 14 days.
 */
export default function InstallPrompt() {
    const { canPrompt, installed, ios } = useInstallState();
    const pathname = usePathname();
    const [ready, setReady] = useState(false);
    const [dismissed, setDismissed] = useState(true);
    const [showIosSteps, setShowIosSteps] = useState(false);

    useEffect(() => {
        registerServiceWorker();
        const at = Number(localStorage.getItem(DISMISS_KEY) || 0);
        setDismissed(Date.now() - at < DISMISS_DAYS * 24 * 60 * 60 * 1000);
        // Don't greet people with a banner the moment the page opens.
        const t = setTimeout(() => setReady(true), 4000);
        return () => clearTimeout(t);
    }, []);

    // Not on login, and not in the admin panel, where it covered the content on phones.
    const hiddenHere = pathname?.startsWith('/auth') || pathname?.startsWith('/admin');
    if (!ready || dismissed || installed || hiddenHere || (!canPrompt && !ios)) return null;

    const close = () => {
        localStorage.setItem(DISMISS_KEY, String(Date.now()));
        setDismissed(true);
    };

    return (
        <div
            role="dialog"
            aria-label="Install the CodeSprint Labs app"
            className="fixed inset-x-3 bottom-[calc(var(--tabbar)+0.75rem)] z-[90] mx-auto max-w-md rounded-2xl border border-white/10 bg-[#121412] p-4 shadow-2xl lg:bottom-5 sm:right-5 sm:left-auto sm:mx-0"
            style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
        >
            <button onClick={close} className="absolute right-2 top-2 rounded p-1.5 text-gray-500 hover:text-white" aria-label="Not now">
                <X size={16} />
            </button>
            <div className="flex items-center gap-3 pr-6">
                <LogoMark size={44} />
                <div className="min-w-0">
                    <div className="font-semibold text-white">Install CodeSprint Labs</div>
                    <p className="text-xs text-gray-400">
                        Open it from your home screen like an app, get notifications, and use it even with a weak connection.
                    </p>
                </div>
            </div>

            {canPrompt ? (
                <div className="mt-3 flex gap-2">
                    <button
                        type="button"
                        onClick={async () => { if (!(await promptInstall())) close(); }}
                        className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-brand-400 px-4 py-2 text-sm font-semibold text-ink-950 hover:bg-brand-300"
                    >
                        <Download size={16} /> Install app
                    </button>
                    <button type="button" onClick={close} className="rounded-lg px-4 py-2 text-sm text-gray-300 ring-1 ring-white/10 hover:bg-white/5">
                        Not now
                    </button>
                </div>
            ) : (
                <>
                    {showIosSteps ? <IosInstallSteps className="mt-3" /> : (
                        <button
                            type="button"
                            onClick={() => setShowIosSteps(true)}
                            className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-brand-400 px-4 py-2 text-sm font-semibold text-ink-950 hover:bg-brand-300"
                        >
                            <Plus size={16} /> Add to Home Screen
                        </button>
                    )}
                </>
            )}
        </div>
    );
}

export function IosInstallSteps({ className }: { className?: string }) {
    return (
        <ol className={cn('space-y-2 rounded-xl bg-white/[0.04] p-3 text-sm text-gray-300 ring-1 ring-white/10', className)}>
            <li className="flex items-center gap-2">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white/10 text-[11px]">1</span>
                Tap <Share size={15} className="text-sky-400" /> <b className="font-semibold text-white">Share</b> in the browser bar
            </li>
            <li className="flex items-center gap-2">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white/10 text-[11px]">2</span>
                Choose <b className="font-semibold text-white">Add to Home Screen</b>
            </li>
            <li className="flex items-center gap-2">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white/10 text-[11px]">3</span>
                Tap <b className="font-semibold text-white">Add</b>, then open CodeSprint from your Home Screen
            </li>
        </ol>
    );
}

/** Small "Install app" link for footers/menus; only visible when installing is possible. */
export function InstallAppLink({ className }: { className?: string }) {
    const { canPrompt, installed } = useInstallState();
    if (!canPrompt || installed) return null;
    return (
        <button type="button" onClick={() => promptInstall()} className={cn('inline-flex items-center gap-1.5', className)}>
            <Download size={14} /> Install app
        </button>
    );
}

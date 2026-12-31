'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';

const KEY = 'csl.newyear';
const EVENT = 'csl:newyear';
const Context = createContext(false);

/** True while the New Year look is on. */
export const useNewYear = () => useContext(Context);

/** Shows a change made in admin settings straight away in this browser. */
export function announceNewYear(on: boolean) {
    window.dispatchEvent(new CustomEvent(EVENT, { detail: on }));
}

export function NewYearProvider({ children }: { children: React.ReactNode }) {
    const [on, setOn] = useState(false);

    useEffect(() => {
        const apply = (value: boolean) => {
            setOn(value);
            try { localStorage.setItem(KEY, value ? '1' : '0'); } catch { /* storage unavailable */ }
        };
        // What it was last time, so it doesn't pop in late; then the real answer.
        try { setOn(localStorage.getItem(KEY) === '1'); } catch { /* storage unavailable */ }
        let active = true;
        fetch('/api/public/theme')
            .then((r) => (r.ok ? r.json() : null))
            .then((d) => { if (active && typeof d?.newYear === 'boolean') apply(d.newYear); })
            .catch(() => {});
        const onChange = (e: Event) => { active = false; apply(Boolean((e as CustomEvent).detail)); };
        window.addEventListener(EVENT, onChange);
        return () => { active = false; window.removeEventListener(EVENT, onChange); };
    }, []);

    return <Context.Provider value={on}>{children}</Context.Provider>;
}

/** "2027". The last digit rolls over from 6 once, when it appears. */
export function Year({ className }: { className?: string }) {
    return (
        <span className={cn('inline-flex leading-[1.6]', className)}>
            <span className="sr-only">2027</span>
            <span aria-hidden>202</span>
            {/* Tall rows and a little side room, so no digit is cut off. */}
            <span aria-hidden className="-mx-[0.15em] block h-[1.6em] overflow-hidden px-[0.15em]">
                <span className="year-roll flex flex-col"><span>6</span><span>7</span></span>
            </span>
        </span>
    );
}

/** Small year next to the name in the header and footer. */
export function BrandYear({ tone, inHeader }: { tone: 'light' | 'dark'; inHeader?: boolean }) {
    const home = usePathname() === '/';
    // The home page already says it right below the header.
    if (!useNewYear() || (home && inHeader)) return null;
    return (
        <Year
            className={cn(
                'border-l pl-2.5 font-mono text-[12px]',
                // In the header only where there is room: not beside the full menu, not on tiny phones.
                tone === 'light' ? 'border-black/20 text-cream-muted' : 'border-white/20 text-gray-400',
                inHeader && 'max-[359px]:hidden lg:hidden'
            )}
        />
    );
}

/** Seconds left until 2027 on the visitor's own clock, 0 once it is here. */
function useSecondsLeft(on: boolean) {
    const [left, setLeft] = useState<number | null>(null);
    useEffect(() => {
        if (!on) return;
        const midnight = new Date(2027, 0, 1).getTime();
        let timer: ReturnType<typeof setTimeout>;
        const tick = () => {
            const ms = Math.max(0, midnight - Date.now());
            setLeft(Math.ceil(ms / 1000));
            // Wake up just as the next second starts; stop at midnight.
            if (ms > 0) timer = setTimeout(tick, (ms % 1000) + 5);
        };
        tick();
        return () => clearTimeout(timer);
    }, [on]);
    return left;
}

/** Large 2027 beside the mascot. It fills with colour through 31 December and is full at midnight. */
export function NewYearBackdrop() {
    const on = useNewYear();
    const left = useSecondsLeft(on);
    if (!on || left === null) return null;
    const filled = Math.round(Math.max(0, 1 - left / 86400) * 1000) / 10;
    return (
        <div aria-hidden className="new-year-line pointer-events-none absolute inset-0 select-none">
            <span className="new-year-numerals font-serif italic" style={{ '--filled': `${filled}%` } as React.CSSProperties}>2027</span>
        </div>
    );
}

/** One line above the home page headline: a countdown, then the greeting from midnight. */
export function NewYearLine() {
    const on = useNewYear();
    const left = useSecondsLeft(on);
    if (!on || left === null) return null;
    // Out of the flow, so nothing moves when it appears.
    const line = 'new-year-line absolute bottom-full left-0 mb-4 flex h-6 items-center gap-3 whitespace-nowrap text-[15px] text-ink-950';
    if (left > 0) {
        const parts: [number, string][] = [[Math.floor(left / 3600), 'h'], [Math.floor(left / 60) % 60, 'm'], [left % 60, 's']];
        return (
            <p key="countdown" role="timer" className={line}>
                <span className="font-serif text-[24px] italic">2027</span> in
                <span className="h-px w-6 bg-ink-950/30" aria-hidden />
                <span className="flex gap-2.5 font-mono text-[17px] tabular-nums">
                    {parts.map(([n, unit]) => (
                        <span key={unit}>{String(n).padStart(2, '0')}<span className="ml-0.5 text-[12px] text-cream-muted">{unit}</span></span>
                    ))}
                </span>
            </p>
        );
    }
    return (
        <p key="greeting" className={line}>
            Happy New Year
            <span className="h-px w-10 bg-ink-950/30" aria-hidden />
            <Year className="font-serif text-[24px] italic" />
        </p>
    );
}

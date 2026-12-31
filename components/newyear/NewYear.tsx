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

/** One line above the home page headline. */
export function NewYearLine() {
    if (!useNewYear()) return null;
    return (
        // Out of the flow, so nothing moves when it appears.
        <p className="new-year-line absolute bottom-full left-0 mb-4 flex h-6 items-center gap-3 whitespace-nowrap text-[15px] text-ink-950">
            Happy New Year
            <span className="h-px w-10 bg-ink-950/30" aria-hidden />
            <Year className="font-serif text-[24px] italic" />
        </p>
    );
}

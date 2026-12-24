'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';

const KEY = 'csl.christmas';
const EVENT = 'csl:christmas';
const Context = createContext(false);

/** True while the Christmas look is on. */
export const useChristmas = () => useContext(Context);

/** Shows a change made in admin settings straight away in this browser. */
export function announceChristmas(on: boolean) {
    window.dispatchEvent(new CustomEvent(EVENT, { detail: on }));
}

export function ChristmasProvider({ children }: { children: React.ReactNode }) {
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
            .then((d) => { if (active && typeof d?.christmas === 'boolean') apply(d.christmas); })
            .catch(() => {});
        const onChange = (e: Event) => { active = false; apply(Boolean((e as CustomEvent).detail)); };
        window.addEventListener(EVENT, onChange);
        return () => { active = false; window.removeEventListener(EVENT, onChange); };
    }, []);

    return (
        <Context.Provider value={on}>
            {children}
            {on && <Snow />}
        </Context.Provider>
    );
}

// [left %, size px, seconds to fall, delay, opacity]. Fixed values: nothing to compute while it runs.
const FLAKES = [
    [3, 6, 13, -2, 0.8], [10, 9, 17, -9, 0.7], [17, 5, 12, -6, 0.9], [24, 7, 15, -12, 0.7], [31, 10, 19, -4, 0.6], [38, 5, 11, -8, 0.9],
    [45, 8, 16, -14, 0.7], [52, 6, 13, -1, 0.8], [59, 9, 18, -11, 0.6], [66, 5, 12, -5, 0.9], [73, 7, 15, -10, 0.7], [80, 10, 20, -16, 0.6],
    [87, 6, 13, -7, 0.8], [94, 8, 17, -3, 0.7],
];

/** Light snowfall on the public pages. The student and admin work areas stay calm. */
function Snow() {
    const pathname = usePathname();
    if (pathname.startsWith('/admin') || pathname.startsWith('/student')) return null;
    return (
        <div className="pointer-events-none fixed inset-0 z-[45] overflow-hidden motion-reduce:hidden" aria-hidden>
            {FLAKES.map(([left, size, fall, delay, opacity], i) => (
                <span
                    key={i}
                    className="snowflake"
                    style={{ left: `${left}%`, width: size, height: size, opacity, animationDuration: `${fall}s`, animationDelay: `${delay}s` }}
                />
            ))}
        </div>
    );
}

/** Santa cap. Position it with className/style; it fills its box (6:5). */
export function SantaCap({ className, style }: { className?: string; style?: React.CSSProperties }) {
    return (
        <svg viewBox="0 0 120 100" className={cn('pointer-events-none', className)} style={style} aria-hidden>
            <path d="M12 76C12 38 36 6 70 6c28 0 44 20 43 48-6-12-13-17-20-15 6 11 9 24 9 37Z" fill="#d6202f" />
            <path d="M70 6c28 0 44 20 43 48-6-12-13-17-20-15C88 26 80 14 70 6Z" fill="#a91422" />
            <path d="M22 66C25 40 40 20 60 14" fill="none" stroke="#f0525f" strokeWidth="4" strokeLinecap="round" opacity=".7" />
            <circle cx="111" cy="60" r="9" fill="#fff" />
            <circle cx="113" cy="62" r="6" fill="#e9edf2" />
            <rect x="4" y="67" width="104" height="20" rx="10" fill="#fff" />
            <path d="M12 82c26 5 66 5 88 0" fill="none" stroke="#dfe5ec" strokeWidth="4" strokeLinecap="round" />
        </svg>
    );
}

/** Small cap for the corner of a square logo. Shows only while the theme is on. */
export function LogoCap() {
    return useChristmas() ? <SantaCap className="absolute -left-[20%] -top-[32%] h-[62%] w-[74%] -rotate-[18deg]" /> : null;
}

const BULBS = ['#ff4d4d', '#ffd23f', '#3ddc84', '#4da3ff'];

/** Fairy lights hanging from the bottom edge of a header (the header must be positioned). */
export function FairyLights() {
    if (!useChristmas()) return null;
    return (
        <div className="pointer-events-none absolute inset-x-0 top-full h-5 overflow-hidden" aria-hidden>
            <svg width="100%" height="20">
                <defs>
                    <pattern id="fairy-lights" width="128" height="20" patternUnits="userSpaceOnUse">
                        {BULBS.map((color, i) => (
                            <g key={color} transform={`translate(${i * 32} 0)`}>
                                <path d="M0 0Q16 11 32 0" fill="none" stroke="#1f5f3a" strokeWidth="1.5" />
                                <g className="fairy-bulb" style={{ animationDelay: `${i * 0.45}s` }}>
                                    <circle cx="16" cy="11" r="6.5" fill={color} opacity=".25" />
                                    <ellipse cx="16" cy="11" rx="3" ry="4" fill={color} />
                                </g>
                            </g>
                        ))}
                    </pattern>
                </defs>
                <rect width="100%" height="20" fill="url(#fairy-lights)" />
            </svg>
        </div>
    );
}

'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import Lenis from 'lenis';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import 'lenis/dist/lenis.css';

// Dashboards have their own scroll panes; keep native scrolling there.
const NATIVE_PREFIXES = ['/admin', '/student'];

export default function SmoothScroll() {
    const pathname = usePathname();

    useEffect(() => {
        if (NATIVE_PREFIXES.some((p) => pathname.startsWith(p))) return;
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

        gsap.registerPlugin(ScrollTrigger);
        const lenis = new Lenis({ lerp: 0.1, anchors: { offset: -64 }, allowNestedScroll: true });

        // Drive Lenis from GSAP's ticker so pinned ScrollTrigger scenes stay in sync.
        lenis.on('scroll', ScrollTrigger.update);
        const tick = (time: number) => lenis.raf(time * 1000);
        gsap.ticker.add(tick);
        gsap.ticker.lagSmoothing(0);

        return () => {
            gsap.ticker.remove(tick);
            gsap.ticker.lagSmoothing(500, 33);
            lenis.destroy();
        };
    }, [pathname]);

    return null;
}

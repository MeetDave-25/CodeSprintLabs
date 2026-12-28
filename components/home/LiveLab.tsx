'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowUpRight, Move3d } from 'lucide-react';
import type { LiveData, LiveEvent, LiveInternship } from '@/app/api/public/live-activity/route';
import { cn } from '@/lib/utils';

/*
 * "The lab, live": real enrollments and task completions rendered as an
 * orbital system. Internships are planets (size = enrollments, moons =
 * students), approved tasks fly as comets into the core. Only real events
 * are shown; on load the most recent ones are replayed so the scene is alive.
 */

const POLL_MS = 60_000;
const REPLAY_COUNT = 6;
const REPLAY_GAP_MS = 1400;
const NEON = '#c6ff2e';
const PLANET_COLORS = ['#c6ff2e', '#5eead4', '#a78bfa', '#fb923c', '#7dd3fc', '#f472b6', '#facc15', '#86efac'];

/* ------------------------------------------------------------------ */
/* Canvas engine                                                       */
/* ------------------------------------------------------------------ */

interface Moon { phase: number; speed: number; dist: number; born: number }
interface Planet {
    id: string;
    title: string;
    enrolled: number;
    color: string;
    ring: number;
    slot: number;
    r: number;
    targetR: number;
    moons: Moon[];
    pulse: number;
    // projected each frame
    x: number; y: number; depth: number; scale: number;
}
interface Comet {
    kind: LiveEvent['kind'];
    from: () => [number, number];
    to: () => [number, number];
    t: number;
    dur: number;
    color: string;
    trail: [number, number][];
    curve: number;
    onArrive?: () => void;
}
interface Wave { r: number; life: number; color: string; x: number; y: number }
interface Star { x: number; y: number; z: number; tw: number }

type HoverCb = (id: string | null) => void;

class OrbitEngine {
    private ctx: CanvasRenderingContext2D;
    private w = 0; private h = 0; private dpr = 1;
    private planets = new Map<string, Planet>();
    private order: string[] = [];
    private comets: Comet[] = [];
    private waves: Wave[] = [];
    private stars: Star[] = [];
    private mouse = { x: 0, y: 0, inside: false };
    private tilt = 0.4; private targetTilt = 0.4; private baseTilt = 0.4;
    private spin = 0; private spinVel = 0;
    private drag: { x: number; moved: number; last: number } | null = null;
    private raf = 0; private last = 0; private time = 0;
    private running = false;
    private corePulse = 0;
    private monoFont = 'ui-monospace, monospace';
    private sansFont = 'system-ui, sans-serif';
    hovered: string | null = null;
    selected: string | null = null;
    coreLabel = '0';

    constructor(
        private canvas: HTMLCanvasElement,
        private tooltip: HTMLElement | null,
        private onHover: HoverCb,
        private onSelect: HoverCb,
        private reduced: boolean,
    ) {
        this.ctx = canvas.getContext('2d')!;
        // Canvas fonts can't use CSS variables; resolve next/font's generated family names.
        const css = getComputedStyle(document.documentElement);
        const mono = css.getPropertyValue('--font-mono').trim();
        const sans = css.getPropertyValue('--font-inter').trim();
        if (mono) this.monoFont = `${mono}, ${this.monoFont}`;
        if (sans) this.sansFont = `${sans}, ${this.sansFont}`;
        for (let i = 0; i < 140; i++) this.stars.push({ x: Math.random(), y: Math.random(), z: Math.random(), tw: Math.random() * Math.PI * 2 });
        this.resize();
        canvas.addEventListener('pointermove', this.onMove);
        canvas.addEventListener('pointerleave', this.onLeave);
        canvas.addEventListener('pointerdown', this.onDown);
        window.addEventListener('pointerup', this.onUp);
    }

    destroy() {
        this.stop();
        this.canvas.removeEventListener('pointermove', this.onMove);
        this.canvas.removeEventListener('pointerleave', this.onLeave);
        this.canvas.removeEventListener('pointerdown', this.onDown);
        window.removeEventListener('pointerup', this.onUp);
    }

    resize() {
        const rect = this.canvas.getBoundingClientRect();
        this.dpr = Math.min(window.devicePixelRatio || 1, 2);
        this.w = rect.width; this.h = rect.height;
        this.canvas.width = Math.round(this.w * this.dpr);
        this.canvas.height = Math.round(this.h * this.dpr);
        // Narrow screens: tip the system towards the viewer to use the vertical space.
        this.baseTilt = this.w < 640 ? 0.62 : 0.4;
        if (!this.mouse.inside) this.targetTilt = this.baseTilt;
        if (!this.running) this.frame(performance.now());
    }

    start() {
        if (this.running) return;
        this.running = true;
        this.last = performance.now();
        const loop = (now: number) => {
            if (!this.running) return;
            this.frame(now);
            this.raf = requestAnimationFrame(loop);
        };
        this.raf = requestAnimationFrame(loop);
    }

    stop() {
        this.running = false;
        cancelAnimationFrame(this.raf);
    }

    setInternships(list: LiveInternship[]) {
        const ids = list.map((i) => i.id);
        for (const id of [...this.planets.keys()]) if (!ids.includes(id)) this.planets.delete(id);
        const perRing = [Math.min(3, Math.ceil(list.length / 2)), 0];
        perRing[1] = list.length - perRing[0];
        list.forEach((it, i) => {
            const ring = i < perRing[0] ? 0 : 1;
            const slot = ring === 0 ? i : i - perRing[0];
            const targetR = 9 + Math.min(16, Math.sqrt(it.enrolled) * 4.2);
            const existing = this.planets.get(it.id);
            const moonTarget = Math.min(it.enrolled, 28);
            if (existing) {
                Object.assign(existing, { title: it.title, enrolled: it.enrolled, ring, slot, targetR });
                while (existing.moons.length < moonTarget) existing.moons.push(this.newMoon(existing.targetR, -10));
                existing.moons.length = Math.min(existing.moons.length, moonTarget);
            } else {
                const p: Planet = {
                    id: it.id, title: it.title, enrolled: it.enrolled, color: PLANET_COLORS[i % PLANET_COLORS.length],
                    ring, slot, r: 0, targetR, moons: [], pulse: 0, x: 0, y: 0, depth: 0, scale: 1,
                };
                for (let m = 0; m < moonTarget; m++) p.moons.push(this.newMoon(targetR, -10));
                this.planets.set(it.id, p);
            }
        });
        this.order = ids;
        if (!this.running) this.frame(performance.now());
    }

    private newMoon(planetR: number, born: number): Moon {
        return { phase: Math.random() * Math.PI * 2, speed: 0.6 + Math.random() * 0.9, dist: planetR + 7 + Math.random() * 12, born };
    }

    /** Animate one real event. */
    fire(ev: LiveEvent) {
        const p = ev.internshipId ? this.planets.get(ev.internshipId) : undefined;
        const core = (): [number, number] => this.corePos();
        const planetPos = (): [number, number] => (p ? [p.x, p.y] : core());
        if (ev.kind === 'join') {
            const a = Math.random() * Math.PI * 2;
            const far = Math.max(this.w, this.h);
            const start: [number, number] = [this.w / 2 + Math.cos(a) * far, this.h / 2 + Math.sin(a) * far * 0.6];
            this.comets.push({
                kind: 'join', from: () => start, to: planetPos, t: 0, dur: 1.6, color: '#ffffff', trail: [], curve: 0.25,
                onArrive: () => {
                    if (p) {
                        // The poll already counted this student; pop their moon instead of adding a duplicate.
                        const cap = Math.min(p.enrolled, 28);
                        if (p.moons.length < cap) p.moons.push(this.newMoon(p.targetR, this.time));
                        else if (p.moons.length) p.moons[p.moons.length - 1].born = this.time;
                        p.pulse = 1;
                    }
                    const [x, y] = planetPos();
                    this.waves.push({ r: 4, life: 1, color: p?.color ?? NEON, x, y });
                },
            });
        } else if (ev.kind === 'ship' || ev.kind === 'submit') {
            const ship = ev.kind === 'ship';
            if (p) p.pulse = 0.6;
            this.comets.push({
                kind: ev.kind, from: planetPos, to: core, t: 0, dur: ship ? 1.3 : 1.6,
                color: ship ? (p?.color ?? NEON) : 'rgba(255,255,255,0.85)', trail: [], curve: ship ? 0.35 : -0.3,
                onArrive: () => {
                    this.corePulse = ship ? 1 : 0.45;
                    const [x, y] = core();
                    this.waves.push({ r: 30, life: 1, color: ship ? NEON : '#ffffff', x, y });
                    if (ship) this.waves.push({ r: 30, life: 1.4, color: p?.color ?? NEON, x, y });
                },
            });
        } else if (ev.kind === 'certified') {
            this.comets.push({
                kind: 'certified', from: core, to: planetPos, t: 0, dur: 1.5, color: '#facc15', trail: [], curve: 0.4,
                onArrive: () => {
                    const [x, y] = planetPos();
                    for (let i = 0; i < 3; i++) this.waves.push({ r: 6 + i * 6, life: 1 + i * 0.25, color: '#facc15', x, y });
                    if (p) p.pulse = 1;
                },
            });
        }
        if (!this.running) this.frame(performance.now());
    }

    /* ----- input ----- */
    private local(e: PointerEvent) {
        const rect = this.canvas.getBoundingClientRect();
        return [e.clientX - rect.left, e.clientY - rect.top] as const;
    }
    private onMove = (e: PointerEvent) => {
        const [x, y] = this.local(e);
        this.mouse = { x, y, inside: true };
        this.targetTilt = this.baseTilt - 0.12 + (y / Math.max(1, this.h)) * 0.28;
        if (this.drag) {
            const dx = x - this.drag.x;
            this.drag.moved += Math.abs(dx);
            this.spinVel = dx * 0.006;
            this.spin += dx * 0.006;
            this.drag.x = x;
        }
        const hit = this.hit(x, y);
        if (hit !== this.hovered) { this.hovered = hit; this.onHover(hit); }
        this.canvas.style.cursor = this.drag && this.drag.moved > 4 ? 'grabbing' : hit ? 'pointer' : 'grab';
    };
    private onLeave = () => {
        this.mouse.inside = false;
        this.targetTilt = this.baseTilt;
        if (this.hovered) { this.hovered = null; this.onHover(null); }
    };
    private onDown = (e: PointerEvent) => {
        const [x] = this.local(e);
        this.drag = { x, moved: 0, last: performance.now() };
    };
    private onUp = (e: PointerEvent) => {
        if (!this.drag) return;
        const wasClick = this.drag.moved < 5;
        this.drag = null;
        if (!wasClick || e.target !== this.canvas) return;
        const [x, y] = this.local(e);
        const hit = this.hit(x, y);
        const [cx, cy] = this.corePos();
        if (!hit && Math.hypot(x - cx, y - cy) < 46) { this.corePulse = 1; this.waves.push({ r: 30, life: 1.2, color: NEON, x: cx, y: cy }); return; }
        this.selected = hit && hit !== this.selected ? hit : null;
        this.onSelect(this.selected);
    };
    private hit(x: number, y: number): string | null {
        let best: string | null = null; let bestD = Infinity;
        for (const p of this.planets.values()) {
            const d = Math.hypot(x - p.x, y - p.y);
            if (d < p.r * p.scale + 14 && d < bestD) { best = p.id; bestD = d; }
        }
        return best;
    }

    /* ----- geometry ----- */
    private corePos(): [number, number] {
        const px = this.mouse.inside ? (this.mouse.x - this.w / 2) * 0.015 : 0;
        const py = this.mouse.inside ? (this.mouse.y - this.h / 2) * 0.015 : 0;
        return [this.w / 2 + px, this.h / 2 + py];
    }
    private ringRadius(ring: number) {
        const margin = this.w < 640 ? 36 : 60;
        const maxR = Math.min(this.w / 2 - margin, (this.h / 2 - 50) / Math.max(this.tilt, 0.3));
        return Math.max(80, maxR) * (ring === 0 ? 0.6 : 1);
    }

    /* ----- frame ----- */
    private frame(now: number) {
        const dt = Math.min(0.05, (now - this.last) / 1000 || 0);
        this.last = now;
        this.time += this.reduced ? 0 : dt;
        const { ctx, w, h } = this;
        ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);

        this.tilt += (this.targetTilt - this.tilt) * Math.min(1, dt * 4);
        if (!this.drag) { this.spin += this.spinVel; this.spinVel *= 0.94; }
        const [cx, cy] = this.corePos();

        // stars with parallax
        for (const s of this.stars) {
            const px = this.mouse.inside ? (this.mouse.x - w / 2) * s.z * 0.03 : 0;
            const py = this.mouse.inside ? (this.mouse.y - h / 2) * s.z * 0.03 : 0;
            const a = 0.15 + 0.35 * s.z * (0.6 + 0.4 * Math.sin(this.time * 1.5 + s.tw));
            ctx.fillStyle = `rgba(255,255,255,${a})`;
            ctx.fillRect(s.x * w - px, s.y * h - py, s.z > 0.8 ? 1.6 : 1, s.z > 0.8 ? 1.6 : 1);
        }

        // perspective floor grid
        ctx.save();
        ctx.strokeStyle = 'rgba(198,255,46,0.06)';
        ctx.lineWidth = 1;
        for (let i = 1; i <= 7; i++) {
            const r = (i / 7) * Math.max(w, h) * 0.75;
            ctx.beginPath();
            ctx.ellipse(cx, cy + 6, r, r * this.tilt, 0, 0, Math.PI * 2);
            ctx.stroke();
        }
        for (let i = 0; i < 16; i++) {
            const a = (i / 16) * Math.PI * 2 + this.spin * 0.2;
            const R = Math.max(w, h) * 0.75;
            ctx.beginPath();
            ctx.moveTo(cx, cy + 6);
            ctx.lineTo(cx + Math.cos(a) * R, cy + 6 + Math.sin(a) * R * this.tilt);
            ctx.stroke();
        }
        ctx.restore();

        // orbit rings
        for (let ring = 0; ring < 2; ring++) {
            const R = this.ringRadius(ring);
            ctx.beginPath();
            ctx.ellipse(cx, cy, R, R * this.tilt, 0, 0, Math.PI * 2);
            ctx.strokeStyle = 'rgba(255,255,255,0.12)';
            ctx.setLineDash(ring === 0 ? [] : [3, 6]);
            ctx.stroke();
            ctx.setLineDash([]);
        }

        // project planets
        const counts = [0, 0];
        for (const p of this.planets.values()) counts[p.ring]++;
        const speeds = [0.07, -0.045];
        for (const p of this.planets.values()) {
            const n = Math.max(1, counts[p.ring]);
            const a = (p.slot / n) * Math.PI * 2 + this.time * speeds[p.ring] + this.spin * (p.ring === 0 ? 1 : 0.7) + p.ring * (Math.PI / Math.max(1, counts[1]));
            const R = this.ringRadius(p.ring);
            p.depth = Math.sin(a);
            p.scale = 0.72 + 0.28 * (p.depth + 1) / 2 + (p.id === this.hovered || p.id === this.selected ? 0.15 : 0);
            p.x = cx + Math.cos(a) * R;
            p.y = cy + Math.sin(a) * R * this.tilt;
            p.r += (p.targetR - p.r) * Math.min(1, dt * 3 + (this.reduced ? 1 : 0));
            p.pulse = Math.max(0, p.pulse - dt * 1.2);
        }

        const sorted = [...this.planets.values()].sort((a, b) => a.depth - b.depth);
        for (const p of sorted) if (p.depth < 0) this.drawPlanet(p);
        this.drawCore(cx, cy, dt);
        for (const p of sorted) if (p.depth >= 0) this.drawPlanet(p);

        this.drawComets(dt);
        this.drawWaves(dt);
        this.placeTooltip();
    }

    private drawPlanet(p: Planet) {
        const { ctx } = this;
        const s = p.scale;
        const r = Math.max(2, p.r * s);
        const active = p.id === this.hovered || p.id === this.selected;
        const dim = this.selected && !active ? 0.35 : 1;
        ctx.save();
        ctx.globalAlpha = (0.55 + 0.45 * (p.depth + 1) / 2) * dim;

        // glow
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * (3 + p.pulse * 2));
        g.addColorStop(0, hexA(p.color, 0.35 + p.pulse * 0.3));
        g.addColorStop(1, hexA(p.color, 0));
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(p.x, p.y, r * (3 + p.pulse * 2), 0, Math.PI * 2); ctx.fill();

        // moons (students)
        for (const m of p.moons) {
            const age = this.time - m.born;
            const grow = m.born < 0 ? 1 : Math.min(1, age * 1.5);
            const a = m.phase + this.time * m.speed;
            const mx = p.x + Math.cos(a) * m.dist * s;
            const my = p.y + Math.sin(a) * m.dist * s * 0.55;
            ctx.fillStyle = Math.sin(a) > 0 ? '#ffffff' : 'rgba(255,255,255,0.45)';
            ctx.beginPath(); ctx.arc(mx, my, 1.7 * s * grow + (m.born >= 0 && age < 1 ? (1 - age) * 3 : 0), 0, Math.PI * 2); ctx.fill();
        }

        // body
        const body = ctx.createRadialGradient(p.x - r * 0.35, p.y - r * 0.35, r * 0.1, p.x, p.y, r);
        body.addColorStop(0, '#ffffff');
        body.addColorStop(0.25, p.color);
        body.addColorStop(1, hexA(p.color, 0.55));
        ctx.fillStyle = body;
        ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();

        if (active) {
            ctx.strokeStyle = p.color;
            ctx.lineWidth = 1.5;
            ctx.setLineDash([4, 4]);
            ctx.lineDashOffset = -this.time * 20;
            ctx.beginPath(); ctx.arc(p.x, p.y, r + 9, 0, Math.PI * 2); ctx.stroke();
            ctx.setLineDash([]);
        }

        // label
        ctx.font = `600 ${Math.round(11 * Math.max(0.9, s))}px ${this.monoFont}`;
        ctx.textAlign = 'center';
        ctx.fillStyle = active ? '#ffffff' : 'rgba(255,255,255,0.7)';
        ctx.fillText(truncate(p.title, 22), p.x, p.y + r + 20);
        ctx.fillStyle = hexA(p.color, 0.9);
        ctx.fillText(`${p.enrolled} enrolled`, p.x, p.y + r + 34);
        ctx.restore();
    }

    private drawCore(cx: number, cy: number, dt: number) {
        const { ctx } = this;
        this.corePulse = Math.max(0, this.corePulse - dt * 0.9);
        const pr = 34 + this.corePulse * 10;
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, pr * 3.2);
        g.addColorStop(0, hexA(NEON, 0.55 + this.corePulse * 0.3));
        g.addColorStop(0.4, hexA(NEON, 0.12));
        g.addColorStop(1, hexA(NEON, 0));
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(cx, cy, pr * 3.2, 0, Math.PI * 2); ctx.fill();

        // rotating rings
        for (let i = 0; i < 3; i++) {
            ctx.save();
            ctx.translate(cx, cy);
            ctx.rotate(this.time * (0.4 + i * 0.25) * (i % 2 ? -1 : 1) + i);
            ctx.strokeStyle = hexA(NEON, 0.5 - i * 0.12);
            ctx.lineWidth = 1.5;
            ctx.setLineDash([10 + i * 6, 8 + i * 4]);
            ctx.beginPath(); ctx.arc(0, 0, pr + 8 + i * 9, 0, Math.PI * 2); ctx.stroke();
            ctx.restore();
        }

        ctx.fillStyle = '#0a0a0a';
        ctx.beginPath(); ctx.arc(cx, cy, pr, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = NEON; ctx.lineWidth = 2;
        ctx.stroke();

        ctx.textAlign = 'center';
        ctx.fillStyle = NEON;
        ctx.font = `700 ${this.coreLabel.length > 4 ? 15 : 19}px ${this.sansFont}`;
        ctx.fillText(this.coreLabel, cx, cy + 3);
        ctx.font = `600 8px ${this.monoFont}`;
        ctx.fillStyle = 'rgba(255,255,255,0.6)';
        ctx.fillText('SHIPPED', cx, cy + 15);
    }

    private drawComets(dt: number) {
        const { ctx } = this;
        this.comets = this.comets.filter((c) => {
            c.t += dt / c.dur;
            const k = easeInOut(Math.min(1, c.t));
            const [x0, y0] = c.from();
            const [x1, y1] = c.to();
            const mx = (x0 + x1) / 2 - (y1 - y0) * c.curve;
            const my = (y0 + y1) / 2 + (x1 - x0) * c.curve;
            const x = (1 - k) * (1 - k) * x0 + 2 * (1 - k) * k * mx + k * k * x1;
            const y = (1 - k) * (1 - k) * y0 + 2 * (1 - k) * k * my + k * k * y1;
            c.trail.push([x, y]);
            if (c.trail.length > 26) c.trail.shift();
            for (let i = 1; i < c.trail.length; i++) {
                const a = i / c.trail.length;
                ctx.strokeStyle = c.color.startsWith('#') ? hexA(c.color, a * 0.9) : `rgba(255,255,255,${a * 0.8})`;
                ctx.lineWidth = a * 3.2;
                ctx.lineCap = 'round';
                ctx.beginPath();
                ctx.moveTo(c.trail[i - 1][0], c.trail[i - 1][1]);
                ctx.lineTo(c.trail[i][0], c.trail[i][1]);
                ctx.stroke();
            }
            ctx.fillStyle = '#ffffff';
            ctx.beginPath(); ctx.arc(x, y, 3.2, 0, Math.PI * 2); ctx.fill();
            if (c.t >= 1) { c.onArrive?.(); return false; }
            return true;
        });
    }

    private drawWaves(dt: number) {
        const { ctx } = this;
        this.waves = this.waves.filter((wv) => {
            wv.life -= dt * 0.9;
            wv.r += dt * 90;
            if (wv.life <= 0) return false;
            ctx.strokeStyle = hexA(wv.color, Math.min(1, wv.life) * 0.7);
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.ellipse(wv.x, wv.y, wv.r, wv.r * Math.max(0.45, this.tilt + 0.15), 0, 0, Math.PI * 2);
            ctx.stroke();
            return true;
        });
    }

    private placeTooltip() {
        if (!this.tooltip) return;
        const id = this.hovered ?? this.selected;
        const p = id ? this.planets.get(id) : undefined;
        if (!p) return;
        const x = Math.min(Math.max(p.x, 130), this.w - 130);
        const above = p.y > 150;
        const y = above ? p.y - p.r * p.scale - 18 : p.y + p.r * p.scale + 48;
        this.tooltip.style.transform = `translate(${x}px, ${y}px) translate(-50%, ${above ? '-100%' : '0'})`;
    }
}

function hexA(hex: string, a: number) {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${Math.max(0, Math.min(1, a))})`;
}
const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const truncate = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

/* ------------------------------------------------------------------ */
/* Odometer                                                            */
/* ------------------------------------------------------------------ */

function Odometer({ value, className }: { value: number; className?: string }) {
    const chars = value.toLocaleString('en-IN').split('');
    return (
        <span className={cn('inline-flex tabular-nums leading-none', className)} aria-label={value.toLocaleString('en-IN')}>
            {chars.map((ch, i) =>
                /\d/.test(ch) ? (
                    <span key={chars.length - i} className="relative inline-block h-[1.15em] w-[0.62em] overflow-hidden" aria-hidden>
                        <span
                            className="absolute inset-x-0 top-0 flex flex-col transition-transform duration-[1400ms] ease-[cubic-bezier(0.2,0.9,0.2,1)]"
                            style={{ transform: `translateY(-${Number(ch) * 1.15}em)` }}
                        >
                            {Array.from({ length: 10 }, (_, d) => (
                                <span key={d} className="block h-[1.15em] text-center leading-[1.15em]">{d}</span>
                            ))}
                        </span>
                    </span>
                ) : (
                    <span key={`s${chars.length - i}`} className="leading-[1.15em]" aria-hidden>{ch}</span>
                )
            )}
        </span>
    );
}

/* ------------------------------------------------------------------ */
/* Heartbeat monitor                                                   */
/* ------------------------------------------------------------------ */

function Heartbeat({ hourly }: { hourly: number[] }) {
    const max = Math.max(1, ...hourly);
    const W = 960; const H = 64; const mid = H * 0.62;
    const step = W / hourly.length;
    let d = `M0 ${mid}`;
    hourly.forEach((v, i) => {
        const x = i * step;
        if (v > 0) {
            const amp = 10 + (v / max) * (mid - 6);
            d += ` L${x + step * 0.35} ${mid} L${x + step * 0.45} ${mid - amp} L${x + step * 0.55} ${mid + amp * 0.35} L${x + step * 0.65} ${mid}`;
        }
        d += ` L${x + step} ${mid}`;
    });
    return (
        <div className="relative overflow-hidden">
            <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="block h-16 w-full">
                <defs>
                    <linearGradient id="hb-fade" x1="0" x2="1">
                        <stop offset="0" stopColor={NEON} stopOpacity="0.15" />
                        <stop offset="1" stopColor={NEON} stopOpacity="1" />
                    </linearGradient>
                </defs>
                {Array.from({ length: 25 }, (_, i) => (
                    <line key={i} x1={i * step} x2={i * step} y1="0" y2={H} stroke="rgba(255,255,255,0.05)" vectorEffect="non-scaling-stroke" />
                ))}
                <path d={d} fill="none" stroke="url(#hb-fade)" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
            </svg>
            <div className="pointer-events-none absolute inset-y-0 w-24 animate-[hb-scan_4s_linear_infinite] bg-gradient-to-r from-transparent via-brand-400/25 to-transparent" />
            <span className="absolute right-0 top-1/2 h-2 w-2 -translate-y-1/2 animate-ping rounded-full bg-brand-400" />
        </div>
    );
}

/* ------------------------------------------------------------------ */
/* Feed                                                                */
/* ------------------------------------------------------------------ */

function shortHash(key: string) {
    let h = 2166136261;
    for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(16).padStart(8, '0').slice(0, 7);
}

function ago(iso: string, now: number) {
    const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
    if (s < 45) return 'just now';
    if (s < 3600) return `${Math.round(s / 60)}m ago`;
    if (s < 86400) return `${Math.round(s / 3600)}h ago`;
    return `${Math.round(s / 86400)}d ago`;
}

const VERB: Record<LiveEvent['kind'], { tag: string; cls: string }> = {
    ship: { tag: 'SHIPPED', cls: 'bg-brand-400 text-ink-950' },
    submit: { tag: 'PUSHED', cls: 'bg-white/10 text-white' },
    join: { tag: 'JOINED', cls: 'bg-cyan-300/15 text-cyan-200' },
    certified: { tag: 'CERTIFIED', cls: 'bg-yellow-300/15 text-yellow-200' },
};

function FeedLine({ ev, now, fresh }: { ev: LiveEvent; now: number; fresh: boolean }) {
    const v = VERB[ev.kind];
    const what =
        ev.kind === 'join' ? <>joined <b className="font-semibold text-white">{ev.internship ?? 'an internship'}</b></>
        : ev.kind === 'certified' ? <>earned a certificate · <b className="font-semibold text-white">{ev.internship ?? 'program'}</b></>
        : <>{ev.kind === 'ship' ? 'completed' : 'submitted'} <b className="font-semibold text-white">“{ev.task ?? 'a task'}”</b>{ev.internship ? <span className="text-white/40"> · {ev.internship}</span> : null}</>;
    return (
        <motion.li
            layout
            initial={fresh ? { opacity: 0, x: -16, backgroundColor: 'rgba(198,255,46,0.16)' } : false}
            animate={{ opacity: 1, x: 0, backgroundColor: 'rgba(198,255,46,0)' }}
            transition={{ duration: 0.5, backgroundColor: { duration: 2.4 } }}
            className="grid grid-cols-[auto_1fr] gap-x-3 rounded-lg px-2 py-2 font-mono text-[12.5px] leading-snug"
        >
            <span className="text-brand-400/70">{shortHash(ev.key)}</span>
            <span className="min-w-0 text-white/70">
                <span className={cn('mr-2 rounded px-1.5 py-0.5 text-[10px] font-bold tracking-wider', v.cls)}>{v.tag}</span>
                <span className="text-white">{ev.name}</span> {what}
                <span className="ml-2 text-white/35">{ago(ev.at, now)}</span>
            </span>
        </motion.li>
    );
}

/* ------------------------------------------------------------------ */
/* Section                                                             */
/* ------------------------------------------------------------------ */

export default function LiveLab() {
    const sectionRef = useRef<HTMLElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const tipRef = useRef<HTMLDivElement>(null);
    const engineRef = useRef<OrbitEngine | null>(null);
    const seen = useRef<Set<string>>(new Set());
    const queue = useRef<LiveEvent[]>([]);
    const visible = useRef(false);
    const retryTimer = useRef<ReturnType<typeof setTimeout>>();
    const failures = useRef(0);

    const [data, setData] = useState<LiveData | null>(null);
    const [failed, setFailed] = useState(false);
    const [feed, setFeed] = useState<LiveEvent[]>([]);
    const [fresh, setFresh] = useState<Set<string>>(new Set());
    const [focus, setFocus] = useState<string | null>(null);
    const [selected, setSelected] = useState<string | null>(null);
    const [now, setNow] = useState(() => Date.now());
    const [updatedAt, setUpdatedAt] = useState<number | null>(null);

    const load = useCallback(async () => {
        try {
            const res = await fetch('/api/public/live-activity', { cache: 'no-store' });
            const json = await res.json();
            if (json.status !== 'success') throw new Error();
            const d: LiveData = json.data;
            setData(d);
            setFailed(false);
            failures.current = 0;
            setUpdatedAt(Date.now());
            engineRef.current?.setInternships(d.internships);

            const first = seen.current.size === 0;
            const incoming = d.events.filter((e) => !seen.current.has(e.key));
            incoming.forEach((e) => seen.current.add(e.key));
            if (first) {
                const replay = incoming.slice(0, REPLAY_COUNT).reverse();
                setFeed(incoming.slice(REPLAY_COUNT));
                queue.current.push(...replay);
            } else {
                queue.current.push(...incoming.reverse());
            }
        } catch {
            setFailed(true);
            // Wait longer after each failure, so a broken server isn't asked again and again.
            const wait = Math.min(4000 * 2 ** failures.current++, 5 * 60_000);
            clearTimeout(retryTimer.current);
            retryTimer.current = setTimeout(() => {
                if (visible.current && document.visibilityState === 'visible') load();
            }, wait);
        }
    }, []);

    // engine lifecycle
    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const engine = new OrbitEngine(canvas, tipRef.current, setFocus, setSelected, reduced);
        engineRef.current = engine;
        const ro = new ResizeObserver(() => engine.resize());
        ro.observe(canvas);
        const io = new IntersectionObserver(([entry]) => {
            visible.current = entry.isIntersecting;
            if (entry.isIntersecting && document.visibilityState === 'visible') engine.start();
            else engine.stop();
        }, { rootMargin: '120px' });
        io.observe(canvas);
        const onVis = () => {
            if (document.visibilityState === 'visible' && visible.current) engine.start();
            else engine.stop();
        };
        document.addEventListener('visibilitychange', onVis);
        return () => {
            ro.disconnect(); io.disconnect();
            document.removeEventListener('visibilitychange', onVis);
            engine.destroy();
            engineRef.current = null;
        };
    }, []);

    // polling (only while the section is on screen and the tab is visible)
    useEffect(() => {
        load();
        const id = setInterval(() => {
            if (visible.current && document.visibilityState === 'visible') load();
        }, POLL_MS);
        const tick = setInterval(() => setNow(Date.now()), 5000);
        return () => { clearInterval(id); clearInterval(tick); clearTimeout(retryTimer.current); };
    }, [load]);

    // play queued events one at a time
    useEffect(() => {
        const id = setInterval(() => {
            if (!visible.current) return;
            const ev = queue.current.shift();
            if (!ev) return;
            engineRef.current?.fire(ev);
            setFeed((f) => [ev, ...f.filter((x) => x.key !== ev.key)].slice(0, 30));
            setFresh((s) => new Set(s).add(ev.key));
        }, REPLAY_GAP_MS);
        return () => clearInterval(id);
    }, []);

    useEffect(() => {
        if (engineRef.current && data) engineRef.current.coreLabel = data.totals.shipped.toLocaleString('en-IN');
    }, [data]);

    const active = useMemo(() => data?.internships.find((i) => i.id === (focus ?? selected)) ?? null, [data, focus, selected]);
    const visibleFeed = useMemo(
        () => (selected ? feed.filter((e) => e.internshipId === selected) : feed).slice(0, 9),
        [feed, selected]
    );
    const clearSelection = () => {
        if (engineRef.current) engineRef.current.selected = null;
        setSelected(null);
    };
    const selectedTitle = data?.internships.find((i) => i.id === selected)?.title;
    const secondsAgo = updatedAt ? Math.max(0, Math.round((now - updatedAt) / 1000)) : null;

    const counters = [
        { label: 'Students on the platform', value: data?.totals.students ?? 0 },
        { label: 'Active enrollments', value: data?.totals.enrolled ?? 0 },
        { label: 'Tasks completed', value: data?.totals.shipped ?? 0 },
        { label: 'Certificates issued', value: data?.totals.certified ?? 0 },
    ];

    return (
        <section ref={sectionRef} className="relative overflow-hidden bg-ink-950 py-24 text-white md:py-28" id="live">
            <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(198,255,46,0.08),transparent_60%)]" />
            <div className="relative mx-auto max-w-[1200px] px-5 md:px-8">
                {/* heading */}
                <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
                    <div>
                        <div className="inline-flex items-center gap-2 rounded-full border border-white/15 px-3 py-1 font-mono text-[11px] uppercase tracking-[0.14em] text-white/70">
                            <span className="relative flex h-2 w-2">
                                <span className={cn('absolute inline-flex h-full w-full rounded-full opacity-75', failed ? 'bg-red-400' : 'animate-ping bg-brand-400')} />
                                <span className={cn('relative inline-flex h-2 w-2 rounded-full', failed ? 'bg-red-400' : 'bg-brand-400')} />
                            </span>
                            {failed ? 'Reconnecting' : 'Live'}
                            {secondsAgo !== null && !failed && <span className="text-white/40">· synced {secondsAgo < 5 ? 'now' : `${secondsAgo}s ago`}</span>}
                        </div>
                        <h2 className="mt-5 max-w-2xl text-[40px] font-bold leading-[1] tracking-[-0.045em] md:text-[64px]">
                            The lab, <span className="font-serif font-normal italic tracking-[-0.02em] text-brand-400">live.</span>
                        </h2>
                    </div>
                    <p className="max-w-sm text-[16px] leading-relaxed text-white/60">
                        Every planet is a live internship. Every moon is an enrolled student. Every comet is a task someone just completed. Drag to spin, hover to inspect.
                    </p>
                </div>

                {/* counters */}
                <div className="mt-12 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-white/10 bg-white/10 md:grid-cols-4">
                    {counters.map((c) => (
                        <div key={c.label} className="bg-ink-950 px-5 py-5">
                            <Odometer value={c.value} className="text-[34px] font-bold tracking-[-0.03em] md:text-[44px]" />
                            <div className="mt-2 font-mono text-[11px] uppercase tracking-[0.12em] text-white/45">{c.label}</div>
                        </div>
                    ))}
                </div>

                {/* stage + feed */}
                <div className="mt-5 grid gap-5 lg:grid-cols-[1.55fr_1fr]">
                    <div className="relative overflow-hidden rounded-[28px] border border-white/10 bg-[radial-gradient(ellipse_at_center,#14170f,#0a0a0a_70%)]">
                        <canvas ref={canvasRef} className="block h-[420px] w-full cursor-grab touch-pan-y md:h-[540px]" aria-label="Live orbital map of internships, enrolled students and completed tasks" role="img" />

                        {/* tooltip positioned by the engine */}
                        <div ref={tipRef} className="pointer-events-none absolute left-0 top-0 z-10">
                            <AnimatePresence>
                                {active && (
                                    <motion.div
                                        key={active.id}
                                        initial={{ opacity: 0, scale: 0.94 }}
                                        animate={{ opacity: 1, scale: 1 }}
                                        exit={{ opacity: 0, scale: 0.94 }}
                                        transition={{ duration: 0.15 }}
                                        className="w-56 rounded-2xl border border-white/15 bg-ink-950/85 p-4 shadow-2xl backdrop-blur-md"
                                    >
                                        <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-brand-400">{active.domain ?? 'Internship'}</div>
                                        <div className="mt-1 text-[15px] font-semibold leading-tight">{active.title}</div>
                                        <div className="mt-3 grid grid-cols-2 gap-2">
                                            <div className="rounded-xl bg-white/[0.06] px-3 py-2">
                                                <div className="text-[20px] font-bold tabular-nums">{active.enrolled}</div>
                                                <div className="text-[10px] uppercase tracking-wider text-white/45">Enrolled</div>
                                            </div>
                                            <div className="rounded-xl bg-white/[0.06] px-3 py-2">
                                                <div className="text-[20px] font-bold tabular-nums text-brand-400">{active.shipped}</div>
                                                <div className="text-[10px] uppercase tracking-wider text-white/45">Tasks done</div>
                                            </div>
                                        </div>
                                        <div className="mt-2 text-[11px] text-white/45">{selected === active.id ? 'Click again to release' : 'Click to lock & filter the log'}</div>
                                    </motion.div>
                                )}
                            </AnimatePresence>
                        </div>

                        <div className="pointer-events-none absolute bottom-4 left-4 flex items-center gap-2 rounded-full bg-white/[0.06] px-3 py-1.5 font-mono text-[10.5px] text-white/50 backdrop-blur">
                            <Move3d size={13} /> drag to spin · move to tilt · click the core
                        </div>
                        <div className="pointer-events-none absolute bottom-4 right-4 hidden flex-col gap-1.5 rounded-xl bg-white/[0.06] px-3 py-2 font-mono text-[10.5px] text-white/55 backdrop-blur sm:flex">
                            <span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-brand-400" /> internship</span>
                            <span className="flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-white" /> enrolled student</span>
                            <span className="flex items-center gap-2"><span className="h-0.5 w-3 rounded bg-gradient-to-r from-transparent to-brand-400" /> task completed</span>
                        </div>
                        {data && data.internships.length === 0 && (
                            <div className="pointer-events-none absolute inset-x-0 top-6 text-center font-mono text-xs text-white/50">No live internships right now — new ones appear here the moment they open.</div>
                        )}
                    </div>

                    {/* git log */}
                    <div className="flex min-h-[420px] flex-col overflow-hidden rounded-[28px] border border-white/10 bg-[#0d0f0b]">
                        <div className="flex items-center gap-2 border-b border-white/10 px-4 py-3">
                            <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
                            <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
                            <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
                            <span className="ml-2 truncate font-mono text-[11.5px] text-white/45">
                                ~/codesprint-labs <span className="text-brand-400">$</span> git log --live{selected ? ` --internship="${truncate(selectedTitle ?? '', 18)}"` : ''}
                            </span>
                        </div>
                        <ul className="flex-1 space-y-0.5 overflow-hidden p-2" aria-live="polite">
                            <AnimatePresence initial={false}>
                                {visibleFeed.map((ev) => (
                                    <FeedLine key={ev.key} ev={ev} now={now} fresh={fresh.has(ev.key)} />
                                ))}
                            </AnimatePresence>
                            <li className="px-2 py-2 font-mono text-[12.5px] text-white/40">
                                <span className="text-brand-400">$</span> {visibleFeed.length ? 'listening for the next commit' : data ? 'waiting for the first commit' : 'connecting'}
                                <span className="ml-1 inline-block h-3.5 w-2 translate-y-0.5 animate-pulse bg-brand-400" />
                            </li>
                        </ul>
                        {selected && (
                            <button onClick={clearSelection} className="border-t border-white/10 px-4 py-2.5 text-left font-mono text-[11.5px] text-white/55 hover:text-white">
                                × clear filter
                            </button>
                        )}
                    </div>
                </div>

                {/* heartbeat */}
                <div className="mt-5 rounded-[28px] border border-white/10 bg-[#0d0f0b] px-5 pb-4 pt-5">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] uppercase tracking-[0.12em] text-white/45">
                        <span>Lab heartbeat · enrollments + submissions, last 24h</span>
                        <span className="text-brand-400">{(data?.hourly ?? []).reduce((a, b) => a + b, 0)} events · {data?.totals.shipped24h ?? 0} tasks completed</span>
                    </div>
                    <Heartbeat hourly={data?.hourly ?? new Array(24).fill(0)} />
                    <div className="mt-1 flex justify-between font-mono text-[10px] text-white/30"><span>24h ago</span><span>12h</span><span>now</span></div>
                </div>

                <div className="mt-10 flex flex-wrap items-center gap-3">
                    <Link href="/internships" className="group inline-flex items-center gap-2 rounded-full bg-brand-400 py-3 pl-6 pr-2.5 text-[15px] font-semibold text-ink-950 transition-colors hover:bg-brand-300">
                        Join an orbit
                        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-ink-950 text-brand-400 transition-transform group-hover:rotate-45"><ArrowUpRight size={16} /></span>
                    </Link>
                    <span className="font-mono text-[11.5px] text-white/40">Names are shown as first name + initial. Updates every minute.</span>
                </div>
            </div>
        </section>
    );
}

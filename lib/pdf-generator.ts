/**
 * Zero-dependency PDF writer (PDF 1.4) with a small flow-layout engine:
 * word-wrapping with real font metrics, justified text, bullets, numbered lists,
 * clauses, bordered tables, shaded boxes, rules, running page footers and automatic
 * page breaks. Supports two font families — sans (Helvetica) and serif (Times) — plus
 * landscape pages and absolute-position helpers for certificates.
 */

const MARGIN = 56;
const BOTTOM = 60;

export type Color = [number, number, number];
export const CYAN: Color = [0.0, 0.78, 0.95];
export const INK: Color = [0.07, 0.07, 0.09];
export const MUTED: Color = [0.4, 0.43, 0.5];
export const RULE: Color = [0.85, 0.87, 0.9];
export const NAVY: Color = [0.11, 0.16, 0.38];

export type Family = 'sans' | 'serif';
interface Font { bold?: boolean; italic?: boolean; family?: Family }

// Glyph widths (1/1000 em) for ASCII 32..126, from the Adobe Core-14 AFM metrics.
const HELV = [
    278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278,
    556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556,
    1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778,
    667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556,
    333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556,
    556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
];
const HELV_B = [
    278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278,
    556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611,
    975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778,
    667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556,
    333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611,
    611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584,
];
const TIMES = [
    250, 333, 408, 500, 500, 833, 778, 180, 333, 333, 500, 564, 250, 333, 250, 278,
    500, 500, 500, 500, 500, 500, 500, 500, 500, 500, 278, 278, 564, 564, 564, 444,
    921, 722, 667, 667, 722, 611, 556, 722, 722, 333, 389, 722, 611, 889, 722, 722,
    556, 722, 667, 556, 611, 722, 722, 944, 722, 722, 611, 333, 278, 333, 469, 500,
    333, 444, 500, 444, 500, 444, 333, 500, 500, 278, 278, 500, 278, 778, 500, 500,
    500, 500, 333, 389, 278, 500, 500, 722, 500, 500, 444, 480, 200, 480, 541,
];
const TIMES_B = [
    250, 333, 555, 500, 500, 1000, 833, 278, 333, 333, 500, 570, 250, 333, 250, 278,
    500, 500, 500, 500, 500, 500, 500, 500, 500, 500, 333, 333, 570, 570, 570, 500,
    930, 722, 667, 722, 722, 667, 611, 778, 778, 389, 500, 778, 667, 944, 722, 778,
    611, 778, 722, 556, 667, 722, 722, 1000, 722, 722, 667, 333, 278, 333, 581, 500,
    333, 500, 556, 444, 556, 444, 333, 500, 556, 278, 333, 556, 278, 833, 556, 500,
    556, 556, 444, 389, 333, 556, 500, 722, 500, 500, 444, 394, 220, 394, 520,
];
const TIMES_I = [
    250, 333, 420, 500, 500, 833, 778, 214, 333, 333, 500, 675, 250, 333, 250, 278,
    500, 500, 500, 500, 500, 500, 500, 500, 500, 500, 333, 333, 675, 675, 675, 500,
    920, 611, 611, 667, 722, 611, 611, 722, 722, 333, 444, 667, 556, 833, 667, 722,
    611, 722, 611, 500, 556, 722, 611, 833, 611, 556, 556, 389, 278, 389, 422, 500,
    333, 500, 500, 444, 500, 444, 278, 500, 500, 278, 278, 444, 278, 722, 500, 500,
    500, 500, 389, 389, 278, 500, 444, 667, 444, 444, 389, 400, 275, 400, 541,
];

function tableFor(f: Font): number[] {
    if ((f.family ?? 'sans') === 'serif') return f.italic ? TIMES_I : f.bold ? TIMES_B : TIMES;
    return f.bold ? HELV_B : HELV;
}
function resFor(f: Font): string {
    if ((f.family ?? 'sans') === 'serif') return f.italic ? 'F5' : f.bold ? 'F4' : 'F3';
    return f.bold ? 'F2' : 'F1';
}

// Typographic characters mapped to their WinAnsiEncoding codes (the fonts use /WinAnsiEncoding),
// so documents keep real dashes, curly quotes and ellipses instead of ASCII stand-ins.
const WINANSI: Record<string, string> = {
    '—': '\x97', '–': '\x96', '‘': '\x91', '’': '\x92',
    '“': '\x93', '”': '\x94', '…': '\x85', '•': '\x95',
};
// Approximate widths (1/1000 em) for those codes; close for both Times and Helvetica.
const WINANSI_WIDTH: Record<number, number> = { 0x97: 1000, 0x96: 520, 0x91: 300, 0x92: 300, 0x93: 420, 0x94: 420, 0x85: 1000, 0x95: 350 };

function clean(s: string): string {
    return String(s ?? '')
        .replace(/[—–‘’“”…•]/g, (c) => WINANSI[c])
        .replace(/€/g, 'EUR')
        .replace(/ /g, ' ')
        .replace(/[\r\n\t]+/g, ' ')
        .replace(/[^\x20-\x7E\x85\x91-\x97\xA1-\xFF]/g, '?');
}

function esc(s: string): string {
    return s
        .replace(/\\/g, '\\\\')
        .replace(/\(/g, '\\(')
        .replace(/\)/g, '\\)')
        .replace(/[\x80-\xFF]/g, (c) => `\\${c.charCodeAt(0).toString(8).padStart(3, '0')}`);
}

function measure(s: string, size: number, f: Font): number {
    const table = tableFor(f);
    let w = 0;
    for (let i = 0; i < s.length; i++) {
        const c = s.charCodeAt(i);
        w += c >= 32 && c <= 126 ? table[c - 32] : WINANSI_WIDTH[c] ?? table[0];
    }
    return (w * size) / 1000;
}

/** Back-compat helper (sans-serif only). */
export function textWidth(s: string, size: number, bold: boolean): number {
    return measure(clean(s), size, { bold });
}

function wrap(text: string, size: number, f: Font, maxW: number): string[] {
    const words = clean(text).split(' ').filter(Boolean);
    const lines: string[] = [];
    let line = '';
    for (const word of words) {
        const trial = line ? `${line} ${word}` : word;
        if (measure(trial, size, f) <= maxW || !line) line = trial;
        else { lines.push(line); line = word; }
    }
    if (line) lines.push(line);
    return lines.length ? lines : [''];
}

const rgb = (c: Color) => `${c[0]} ${c[1]} ${c[2]}`;

export interface TextOpts {
    size?: number;
    bold?: boolean;
    italic?: boolean;
    family?: Family;
    color?: Color;
    align?: 'left' | 'center' | 'right' | 'justify';
    x?: number;
    width?: number;
    gap?: number;
    underline?: boolean;
}

export class PdfDoc {
    readonly pw: number;
    readonly ph: number;
    private readonly cw: number;
    readonly family: Family;
    private pages: string[][] = [];
    private ops: string[] = [];
    private footerCfg?: { left: string };
    y: number;

    constructor(opts: { landscape?: boolean; serif?: boolean } = {}) {
        this.pw = opts.landscape ? 841.89 : 595.28;
        this.ph = opts.landscape ? 595.28 : 841.89;
        this.cw = this.pw - 2 * MARGIN;
        this.family = opts.serif ? 'serif' : 'sans';
        this.y = this.ph - MARGIN;
        this.newPage();
    }

    get left() { return MARGIN; }
    get right() { return this.pw - MARGIN; }
    get contentWidth() { return this.cw; }

    newPage() {
        if (this.ops.length) this.pages.push(this.ops);
        this.ops = [];
        this.y = this.ph - MARGIN;
    }

    ensure(h: number) {
        if (this.y - h < BOTTOM) this.newPage();
    }

    spacer(h = 10) {
        this.y -= h;
    }

    private emit(s: string, x: number, y: number, size: number, f: Font, color: Color, ws = 0): string {
        return `BT /${resFor({ ...f, family: f.family ?? this.family })} ${size} Tf ${rgb(color)} rg ${ws.toFixed(3)} Tw ${x.toFixed(2)} ${y.toFixed(2)} Td (${esc(s)}) Tj ET`;
    }

    private put(s: string, x: number, y: number, size: number, f: Font, color: Color, ws = 0) {
        this.ops.push(this.emit(s, x, y, size, f, color, ws));
    }

    /** Wrapped paragraph; advances y. */
    text(text: string, o: TextOpts = {}) {
        const size = o.size ?? 10.5;
        const f: Font = { bold: o.bold, italic: o.italic, family: o.family ?? this.family };
        const color = o.color ?? INK;
        const x0 = o.x ?? MARGIN;
        const width = o.width ?? this.cw - (x0 - MARGIN);
        const lead = size * 1.5;
        const lines = wrap(text, size, f, width);
        lines.forEach((line, i) => {
            this.ensure(lead);
            this.y -= lead;
            const w = measure(line, size, f);
            let x = x0;
            let ws = 0;
            if (o.align === 'center') x = x0 + (width - w) / 2;
            else if (o.align === 'right') x = x0 + width - w;
            else if (o.align === 'justify' && i < lines.length - 1) {
                const gaps = (line.match(/ /g) || []).length;
                if (gaps) ws = (width - w) / gaps;
            }
            this.put(line, x, this.y, size, f, color, ws);
            if (o.underline) {
                this.ops.push(`${rgb(color)} RG 0.7 w ${x.toFixed(2)} ${(this.y - 2).toFixed(2)} m ${(x + w).toFixed(2)} ${(this.y - 2).toFixed(2)} l S`);
            }
        });
        this.y -= o.gap ?? 4;
    }

    /** Left text and right text on the same baseline (e.g. "Ref No ...   Date ..."). */
    rowLR(left: string, right: string, o: { size?: number; bold?: boolean; color?: Color; gap?: number } = {}) {
        const size = o.size ?? 10.5;
        const f: Font = { bold: o.bold, family: this.family };
        const color = o.color ?? INK;
        const lead = size * 1.5;
        this.ensure(lead);
        this.y -= lead;
        this.put(clean(left), MARGIN, this.y, size, f, color);
        const rw = measure(clean(right), size, f);
        this.put(clean(right), this.pw - MARGIN - rw, this.y, size, f, color);
        this.y -= o.gap ?? 4;
    }

    rule(color: Color = RULE, weight = 0.8, gap = 8) {
        this.ensure(gap * 2);
        this.y -= gap;
        this.ops.push(`${rgb(color)} RG ${weight} w ${MARGIN} ${this.y.toFixed(2)} m ${(this.pw - MARGIN).toFixed(2)} ${this.y.toFixed(2)} l S`);
        this.y -= gap;
    }

    heading(text: string, size = 12) {
        this.ensure(size * 3);
        this.spacer(4);
        this.text(text, { size, bold: true, gap: 4 });
    }

    /** Article/section heading kept with at least the first lines of what follows. */
    articleHeading(text: string, keep = 60) {
        this.ensure(keep);
        this.spacer(6);
        this.text(text, { size: 11, bold: true, gap: 3 });
    }

    /** A numbered/lettered clause: label hangs to the left, body wraps in the remaining width. */
    clause(label: string, body: string, o: { indent?: number; hang?: number; size?: number; bold?: boolean; gap?: number } = {}) {
        const size = o.size ?? 10.5;
        const indent = o.indent ?? 0;
        const hang = o.hang ?? 28;
        const f: Font = { family: this.family };
        const bodyX = MARGIN + indent + hang;
        const width = this.pw - MARGIN - bodyX;
        const lead = size * 1.5;
        const lines = wrap(body, size, f, width);
        lines.forEach((line, i) => {
            this.ensure(lead);
            this.y -= lead;
            if (i === 0) this.put(clean(label), MARGIN + indent, this.y, size, { bold: o.bold, family: this.family }, INK);
            this.put(line, bodyX, this.y, size, f, INK);
        });
        this.y -= o.gap ?? 3;
    }

    /** "Label:  value" pairs in a two-column layout. */
    kv(rows: [string, string][], labelW = 150) {
        const f: Font = { family: this.family };
        for (const [k, v] of rows) {
            const lines = wrap(v || '-', 10.5, f, this.cw - labelW);
            const lead = 10.5 * 1.55;
            this.ensure(lead * lines.length);
            this.y -= lead;
            this.put(clean(k) + ':', MARGIN, this.y, 10.5, { bold: true, family: this.family }, INK);
            lines.forEach((line, i) => {
                if (i > 0) this.y -= lead;
                this.put(line, MARGIN + labelW, this.y, 10.5, f, INK);
            });
        }
        this.y -= 4;
    }

    bullets(items: string[], size = 10.5) {
        const f: Font = { family: this.family };
        for (const item of items) {
            const lines = wrap(item, size, f, this.cw - 22);
            const lead = size * 1.5;
            this.ensure(lead);
            lines.forEach((line, i) => {
                if (i > 0) this.ensure(lead);
                this.y -= lead;
                if (i === 0) this.ops.push(`${rgb(INK)} rg ${(MARGIN + 6).toFixed(2)} ${(this.y + size * 0.3).toFixed(2)} 3 3 re f`);
                this.put(line, MARGIN + 20, this.y, size, f, INK);
            });
        }
        this.y -= 4;
    }

    numbered(items: string[], size = 10.5) {
        const f: Font = { family: this.family };
        items.forEach((item, n) => {
            const lines = wrap(item, size, f, this.cw - 24);
            const lead = size * 1.5;
            lines.forEach((line, i) => {
                this.ensure(lead);
                this.y -= lead;
                if (i === 0) this.put(`${n + 1}.`, MARGIN + 4, this.y, size, f, INK);
                this.put(line, MARGIN + 24, this.y, size, f, INK);
            });
        });
        this.y -= 4;
    }

    /** Bordered grid table. First row is treated as a header when header=true. */
    table(colWidths: number[], rows: string[][], o: { header?: boolean; boldFirstCol?: boolean; size?: number } = {}) {
        const size = o.size ?? 10;
        const pad = 5;
        const lead = size * 1.35;
        const totalW = colWidths.reduce((a, b) => a + b, 0);
        const x0 = MARGIN;
        rows.forEach((row, ri) => {
            const isHeader = o.header && ri === 0;
            const f: Font = { family: this.family };
            const cellLines = row.map((cell, ci) =>
                wrap(cell || '', size, { ...f, bold: isHeader || (o.boldFirstCol && ci === 0) }, colWidths[ci] - 2 * pad)
            );
            const rowH = Math.max(...cellLines.map((l) => l.length)) * lead + 2 * pad;
            this.ensure(rowH);
            const top = this.y;
            const bottom = top - rowH;
            if (isHeader) this.ops.push(`0.93 0.94 0.96 rg ${x0} ${bottom.toFixed(2)} ${totalW} ${rowH.toFixed(2)} re f`);
            let cx = x0;
            colWidths.forEach((cw, ci) => {
                this.ops.push(`${rgb(RULE)} RG 0.7 w ${cx.toFixed(2)} ${bottom.toFixed(2)} ${cw} ${rowH.toFixed(2)} re S`);
                const bold = isHeader || (o.boldFirstCol && ci === 0);
                cellLines[ci].forEach((line, li) => {
                    this.put(line, cx + pad, top - pad - lead * (li + 1) + lead * 0.25, size, { bold, family: this.family }, INK);
                });
                cx += cw;
            });
            this.y = bottom;
        });
        this.y -= 8;
    }

    /** Two-column label/value details, muted labels and a thin rule under each row (letter style). */
    detailsTable(rows: [string, string][], labelW = 120, size = 10.5) {
        const f: Font = { family: this.family };
        const valX = MARGIN + labelW;
        const valW = this.pw - MARGIN - valX;
        const lead = size * 1.5;
        for (const [k, v] of rows) {
            const lines = wrap(v || '-', size, f, valW);
            const rowH = lines.length * lead + 6;
            this.ensure(rowH);
            const top = this.y;
            this.put(clean(k), MARGIN, top - lead, size, f, MUTED);
            lines.forEach((line, i) => this.put(line, valX, top - lead * (i + 1), size, f, INK));
            this.y = top - rowH;
            this.ops.push(`${rgb(RULE)} RG 0.5 w ${MARGIN} ${this.y.toFixed(2)} m ${(this.pw - MARGIN).toFixed(2)} ${this.y.toFixed(2)} l S`);
        }
        this.y -= 8;
    }

    /** Shaded, bordered box with a title and label/value rows. */
    box(title: string, rows: [string, string][]) {
        const pad = 14;
        const lead = 10.5 * 1.7;
        const labelW = 130;
        const f: Font = { family: this.family };
        const laid = rows.map(([k, v]) => ({ k, lines: wrap(v || '-', 10.5, f, this.cw - 2 * pad - labelW) }));
        const height = pad * 2 + 18 + laid.reduce((a, r) => a + lead * r.lines.length, 0);
        this.ensure(height + 6);
        const top = this.y;
        const bottom = top - height;
        this.ops.push(`0.972 0.977 0.985 rg ${RULE.join(' ')} RG 0.8 w ${MARGIN} ${bottom.toFixed(2)} ${this.cw} ${height.toFixed(2)} re B`);
        let y = top - pad - 10;
        this.put(clean(title), MARGIN + pad, y, 11.5, { bold: true, family: this.family }, INK);
        y -= 6;
        for (const r of laid) {
            r.lines.forEach((line, i) => {
                y -= lead;
                if (i === 0) this.put(clean(r.k) + ':', MARGIN + pad, y, 10.5, { bold: true, family: this.family }, INK);
                this.put(line, MARGIN + pad + labelW, y, 10.5, f, INK);
            });
        }
        this.y = bottom - 12;
    }

    /** Large grade badge + headline marks, used in completion letters. */
    highlight(grade: string, caption: string) {
        const h = 62;
        this.ensure(h + 12);
        const top = this.y;
        const bottom = top - h;
        this.ops.push(`0.93 0.98 1 rg ${CYAN.join(' ')} RG 1 w ${MARGIN} ${bottom.toFixed(2)} ${this.cw} ${h} re B`);
        const gw = measure(grade, 26, { bold: true, family: this.family });
        this.put(clean(grade), MARGIN + 28, top - 40, 26, { bold: true, family: this.family }, [0.0, 0.45, 0.62]);
        this.put(clean(caption), MARGIN + 28 + gw + 24, top - 37, 14, { bold: true, family: this.family }, INK);
        this.y = bottom - 12;
    }

    /** Two labelled signature lines side by side. */
    signatures(left: string, right: string) {
        this.ensure(70);
        this.y -= 40;
        const mid = MARGIN + this.cw / 2 + 20;
        this.ops.push(`${rgb(INK)} RG 0.7 w ${MARGIN} ${this.y} m ${MARGIN + 190} ${this.y} l S`);
        this.ops.push(`${rgb(INK)} RG 0.7 w ${mid} ${this.y} m ${mid + 190} ${this.y} l S`);
        this.y -= 13;
        this.put(clean(left), MARGIN, this.y, 10, { family: this.family }, INK);
        this.put(clean(right), mid, this.y, 10, { family: this.family }, INK);
        this.y -= 8;
    }

    /**
     * Two side-by-side signature blocks (used by the MOU). Each column: a heading,
     * a signature line, then the lines below it (name bold, then plain lines).
     */
    signatureColumns(leftHead: string[], leftName: string, leftSub: string[], rightHead: string[], rightName: string, rightSub: string[]) {
        const colW = (this.cw - 30) / 2;
        const lx = MARGIN;
        const rx = MARGIN + colW + 30;
        const headLines = Math.max(leftHead.length, rightHead.length);
        const subLines = Math.max(leftSub.length, rightSub.length);
        const blockH = headLines * 15 + 46 + 16 + subLines * 13 + 10;
        this.ensure(blockH);
        const startY = this.y;
        const drawCol = (x: number, head: string[], name: string, sub: string[]) => {
            let y = startY;
            for (const h of head) { y -= 15; this.put(clean(h), x, y, 10.5, { bold: true, family: this.family }, INK); }
            y -= 46; // space for signature/seal
            this.ops.push(`${rgb(INK)} RG 0.7 w ${x} ${y.toFixed(2)} m ${x + colW - 20} ${y.toFixed(2)} l S`);
            y -= 13; this.put('(Signature with Seal)', x, y, 9, { italic: true, family: this.family }, MUTED);
            if (name) { y -= 14; this.put(clean(name), x, y, 10.5, { bold: true, family: this.family }, INK); }
            for (const s of sub) { y -= 13; this.put(clean(s), x, y, 10, { family: this.family }, INK); }
            return y;
        };
        const yL = drawCol(lx, leftHead, leftName, leftSub);
        const yR = drawCol(rx, rightHead, rightName, rightSub);
        this.y = Math.min(yL, yR) - 12;
    }

    /** "IN THE PRESENCE OF WITNESSES" block: two numbered columns with signature, name and address lines. */
    witnesses() {
        const colW = (this.cw - 30) / 2;
        this.ensure(130);
        this.spacer(4);
        this.text('IN THE PRESENCE OF WITNESSES:', { size: 10.5, bold: true, gap: 4 });
        const startY = this.y;
        const blank = '_________________________________';
        const drawCol = (x: number, n: string) => {
            let y = startY;
            y -= 15; this.put(n, x, y, 10.5, { bold: true, family: this.family }, INK);
            y -= 34; this.put(blank, x, y, 10, { family: this.family }, INK);
            y -= 13; this.put('Signature', x, y, 9, { italic: true, family: this.family }, MUTED);
            y -= 18; this.put('Name: ___________________________', x, y, 10, { family: this.family }, INK);
            y -= 18; this.put('Address: _________________________', x, y, 10, { family: this.family }, INK);
            return y;
        };
        const yL = drawCol(MARGIN, '1.');
        const yR = drawCol(MARGIN + colW + 30, '2.');
        this.y = Math.min(yL, yR) - 12;
    }

    /** Centered brand header used at the top of the first page (sans/brand style). */
    letterhead() {
        this.text('CodeSprint Labs', { size: 28, bold: true, color: CYAN, align: 'center', gap: 0 });
        this.text('Empowering Future Tech Leaders', { size: 11.5, color: MUTED, align: 'center', gap: 0 });
        this.text('Email: contact@codesprintlabs.com  |  Phone: +91-8160901481', { size: 9.5, color: MUTED, align: 'center', gap: 2 });
        this.rule(CYAN, 1.6, 6);
        this.spacer(4);
    }

    /** Formal serif letterhead (used by the MOU/offer letter). */
    serifLetterhead() {
        this.text('CodeSprint Labs', { size: 26, bold: true, color: NAVY, align: 'center', gap: 1, family: 'serif' });
        this.text('Empowering Future Tech Leaders', { size: 11, italic: true, color: MUTED, align: 'center', gap: 0, family: 'serif' });
        this.text('Ahmedabad, Gujarat, India  |  contact@codesprintlabs.com  |  +91-8160901481', { size: 9.5, color: MUTED, align: 'center', gap: 3, family: 'serif' });
        this.rule(NAVY, 1.4, 5);
        this.spacer(2);
    }

    footer(lines: string[]) {
        this.ensure(60);
        this.spacer(6);
        this.rule(RULE, 0.8, 5);
        for (const l of lines) this.text(l, { size: 9, color: MUTED, align: 'center', gap: 0 });
    }

    /** Running footer stamped on every page at build time (left caption + page X of Y + initials). */
    setPageFooter(left: string) {
        this.footerCfg = { left };
    }

    private renderFooter(page: number, total: number): string[] {
        const cfg = this.footerCfg!;
        const y = 44;
        const out: string[] = [`${rgb(RULE)} RG 0.6 w ${MARGIN} ${y + 10} m ${(this.pw - MARGIN).toFixed(2)} ${y + 10} l S`];
        // left caption (italic), clipped so it never collides with the centre
        let left = clean(cfg.left);
        const maxLeft = this.cw / 2 - 20;
        while (left.length > 4 && measure(left, 8, { italic: true, family: this.family }) > maxLeft) left = left.slice(0, -2);
        if (left !== clean(cfg.left)) left = left.replace(/\s+\S*$/, '') + WINANSI['\u2026'];
        out.push(this.emit(left, MARGIN, y, 8, { italic: true, family: this.family }, MUTED));
        const mid = `Page ${page} of ${total}`;
        out.push(this.emit(mid, (this.pw - measure(mid, 8, { family: this.family })) / 2, y, 8, { family: this.family }, MUTED));
        const right = 'Initials: ________  ________';
        out.push(this.emit(right, this.pw - MARGIN - measure(right, 8, { family: this.family }), y, 8, { family: this.family }, MUTED));
        return out;
    }

    // ---- absolute-position helpers (certificates) ----

    frame(color: Color, inset: number, weight: number) {
        this.ops.push(`${rgb(color)} RG ${weight} w ${inset} ${inset} ${(this.pw - 2 * inset).toFixed(2)} ${(this.ph - 2 * inset).toFixed(2)} re S`);
    }

    centerText(text: string, y: number, size: number, bold = false, color: Color = INK) {
        const t = clean(text);
        const w = measure(t, size, { bold, family: this.family });
        this.put(t, (this.pw - w) / 2, y, size, { bold, family: this.family }, color);
    }

    /** Text centred on a given x (e.g. under a signature line). */
    centerTextAt(text: string, cx: number, y: number, size: number, bold = false, color: Color = INK) {
        const t = clean(text);
        const w = measure(t, size, { bold, family: this.family });
        this.put(t, cx - w / 2, y, size, { bold, family: this.family }, color);
    }

    hline(x1: number, x2: number, y: number, color: Color = INK, weight = 0.8) {
        this.ops.push(`${rgb(color)} RG ${weight} w ${x1.toFixed(2)} ${y.toFixed(2)} m ${x2.toFixed(2)} ${y.toFixed(2)} l S`);
    }

    leftText(text: string, x: number, y: number, size: number, bold = false, color: Color = INK) {
        this.put(clean(text), x, y, size, { bold, family: this.family }, color);
    }

    fitSize(text: string, maxW: number, size: number, bold = false, min = 12): number {
        const t = clean(text);
        let s = size;
        while (s > min && measure(t, s, { bold, family: this.family }) > maxW) s -= 1;
        return s;
    }

    build(): Buffer<ArrayBuffer> {
        if (this.ops.length) this.pages.push(this.ops);
        this.ops = [];

        const n = this.pages.length;
        if (this.footerCfg) this.pages = this.pages.map((ops, i) => ops.concat(this.renderFooter(i + 1, n)));

        const objs: string[] = [];
        const fontBase = 3 + n * 2;
        const kids = this.pages.map((_, i) => `${3 + i * 2} 0 R`).join(' ');

        objs.push('<< /Type /Catalog /Pages 2 0 R >>');
        objs.push(`<< /Type /Pages /Kids [${kids}] /Count ${n} >>`);
        this.pages.forEach((ops, i) => {
            const contentId = 4 + i * 2;
            objs.push(
                `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${this.pw} ${this.ph}] /Contents ${contentId} 0 R /Resources << /Font << /F1 ${fontBase} 0 R /F2 ${fontBase + 1} 0 R /F3 ${fontBase + 2} 0 R /F4 ${fontBase + 3} 0 R /F5 ${fontBase + 4} 0 R >> >> >>`
            );
            const stream = ops.join('\n');
            objs.push(`<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream`);
        });
        for (const bf of ['Helvetica', 'Helvetica-Bold', 'Times-Roman', 'Times-Bold', 'Times-Italic']) {
            objs.push(`<< /Type /Font /Subtype /Type1 /BaseFont /${bf} /Encoding /WinAnsiEncoding >>`);
        }

        const chunks: Buffer[] = [Buffer.from('%PDF-1.4\n', 'latin1')];
        const offsets: number[] = [];
        let pos = chunks[0].length;
        objs.forEach((o, i) => {
            offsets.push(pos);
            const b = Buffer.from(`${i + 1} 0 obj\n${o}\nendobj\n`, 'latin1');
            chunks.push(b);
            pos += b.length;
        });
        let xref = `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
        for (const off of offsets) xref += `${String(off).padStart(10, '0')} 00000 n \n`;
        xref += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${pos}\n%%EOF\n`;
        chunks.push(Buffer.from(xref, 'latin1'));
        return Buffer.concat(chunks) as Buffer<ArrayBuffer>;
    }
}

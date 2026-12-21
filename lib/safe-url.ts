/**
 * Returns the URL only if it is a plain http(s) link; otherwise undefined.
 * Use for every link whose address came from a user (blocks javascript:/data: links).
 */
export function safeUrl(value: unknown): string | undefined {
    if (typeof value !== 'string') return undefined;
    const v = value.trim();
    if (!v) return undefined;
    try {
        const u = new URL(v);
        return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : undefined;
    } catch {
        return undefined;
    }
}

/** True when the value is an http(s) URL of reasonable length. */
export function isHttpUrl(value: unknown, max = 500): boolean {
    return typeof value === 'string' && value.length <= max && safeUrl(value) !== undefined;
}

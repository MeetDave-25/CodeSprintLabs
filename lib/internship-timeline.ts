/**
 * Rolling enrollment: every student's internship runs on their own clock.
 * It starts when their enrollment is approved and lasts the internship's
 * duration from that day, so a student who joins late gets the full period too.
 *
 * Finishing early is allowed once all tasks are done AND at least
 * MIN_COMPLETION_SHARE of the student's own period has passed. Admins can
 * still complete anyone at any time. The completion date that is recorded
 * (and printed on letters/certificates) is the actual one, not the planned end.
 */

/** Share of the internship period a student must spend before requesting completion. */
export const MIN_COMPLETION_SHARE = 0.5;

const DAY = 24 * 60 * 60 * 1000;

/** Adds an internship duration such as "8 weeks", "3 months" or "45 days" to a date. */
export function addDuration(start: Date, durationText: string | null | undefined): Date {
    const text = String(durationText || '4 weeks');
    const count = parseInt(text.match(/\d+/)?.[0] || '4', 10) || 4;
    const end = new Date(start);
    if (/month/i.test(text)) {
        const day = end.getDate();
        end.setDate(1);
        end.setMonth(end.getMonth() + count);
        // Clamp e.g. 31 Jan + 1 month to 28/29 Feb instead of rolling into March.
        end.setDate(Math.min(day, new Date(end.getFullYear(), end.getMonth() + 1, 0).getDate()));
    }
    else if (/day/i.test(text)) end.setDate(end.getDate() + count);
    else end.setDate(end.getDate() + count * 7);
    return end;
}

export interface Timeline {
    startDate: string;
    endDate: string;
    totalDays: number;
    /** 1-based day of the student's own internship, capped to totalDays. 0 if not started. */
    dayNumber: number;
    daysLeft: number;
    percentElapsed: number;
    earliestCompletionDate: string;
    /** True once enough of the period has passed to request completion. */
    minPeriodMet: boolean;
    phase: 'upcoming' | 'running' | 'ended' | 'completed';
}

function toDate(v: any): Date | null {
    if (!v) return null;
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? null : d;
}

/** Works out a student's own timeline from their enrollment row. */
export function timelineOf(
    e: { startDate?: any; endDate?: any; plannedEndDate?: any; approvedAt?: any; created_at?: any; status?: string },
    duration?: string | null,
    now: Date = new Date(),
): Timeline | null {
    const start = toDate(e.startDate) || toDate(e.approvedAt);
    if (!start) return null;
    const plannedEnd = toDate(e.plannedEndDate) || toDate(e.endDate) || addDuration(start, duration);
    const end = toDate(e.endDate) || plannedEnd;

    const totalDays = Math.max(1, Math.round((plannedEnd.getTime() - start.getTime()) / DAY));
    const elapsedDays = Math.floor((now.getTime() - start.getTime()) / DAY);
    const earliest = new Date(start.getTime() + Math.ceil(totalDays * MIN_COMPLETION_SHARE) * DAY);
    const completed = e.status === 'completed';

    return {
        startDate: start.toISOString(),
        endDate: (completed ? end : plannedEnd).toISOString(),
        totalDays,
        dayNumber: now < start ? 0 : Math.min(totalDays, elapsedDays + 1),
        daysLeft: Math.max(0, Math.ceil((plannedEnd.getTime() - now.getTime()) / DAY)),
        percentElapsed: Math.max(0, Math.min(100, Math.round((elapsedDays / totalDays) * 100))),
        earliestCompletionDate: earliest.toISOString(),
        minPeriodMet: now >= earliest,
        phase: completed ? 'completed' : now < start ? 'upcoming' : now >= plannedEnd ? 'ended' : 'running',
    };
}

export function fmtDay(iso: string) {
    return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

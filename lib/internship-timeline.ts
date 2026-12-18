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

/** Hours of internship work assumed per calendar day when a duration is given in hours. */
export const HOURS_PER_DAY = 4;

/**
 * Adds an internship duration such as "8 weeks", "3 months", "45 days",
 * "1 year" or "120 hours" to a date. Hours are effort, not calendar time, so
 * they are spread over days at HOURS_PER_DAY (120 hours -> 30 days).
 */
export function addDuration(start: Date, durationText: string | null | undefined): Date {
    const text = String(durationText || '4 weeks');
    const count = parseInt(text.match(/\d+/)?.[0] || '4', 10) || 4;
    const end = new Date(start);
    const addMonths = (months: number) => {
        const day = end.getDate();
        end.setDate(1);
        end.setMonth(end.getMonth() + months);
        // Clamp e.g. 31 Jan + 1 month to 28/29 Feb instead of rolling into March.
        end.setDate(Math.min(day, new Date(end.getFullYear(), end.getMonth() + 1, 0).getDate()));
    };
    if (/\b(hours?|hrs?)\b/i.test(text)) end.setDate(end.getDate() + Math.max(1, Math.ceil(count / HOURS_PER_DAY)));
    else if (/month/i.test(text)) addMonths(count);
    else if (/\b(years?|yrs?)\b/i.test(text)) addMonths(count * 12);
    else if (/day/i.test(text)) end.setDate(end.getDate() + count);
    else end.setDate(end.getDate() + count * 7);
    return end;
}

/**
 * Dates for a newly approved student.
 * - Starts today, or on the internship's start date if that is still ahead.
 * - Ends on the internship's own End Date when one is set (the batch end the
 *   admin chose), otherwise after the internship duration.
 * Admins can still move one student's dates afterwards.
 */
export function planEnrollmentDates(
    now: Date,
    internship: { startDate?: any; endDate?: any; duration?: string | null }
): { startDate: Date; endDate: Date } {
    const iStart = toDate(internship.startDate);
    const iEnd = toDate(internship.endDate);
    const startDate = iStart && iStart.getTime() > now.getTime() ? iStart : now;
    const endDate = iEnd && iEnd.getTime() > startDate.getTime()
        ? iEnd
        : addDuration(startDate, internship.duration);
    return { startDate, endDate };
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

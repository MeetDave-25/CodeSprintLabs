import type { Metadata } from 'next';

export const metadata: Metadata = {
    title: 'Workshops & FDP | CodeSprint Labs',
    description:
        'Hands-on workshops and Faculty Development Programs (FDP) by CodeSprint Labs — practical, industry-oriented training led by experienced trainers.',
    openGraph: {
        title: 'Workshops & FDP | CodeSprint Labs',
        description: 'Hands-on workshops and Faculty Development Programs by CodeSprint Labs.',
    },
};

export default function ProgramsLayout({ children }: { children: React.ReactNode }) {
    return children;
}

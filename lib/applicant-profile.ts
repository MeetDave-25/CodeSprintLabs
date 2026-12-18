/** Who is applying for an internship. Client-safe: no database imports. */

export type ApplicantType = 'student' | 'professional' | 'freelancer';

export const APPLICANT_TYPES: { value: ApplicantType; label: string; hint: string }[] = [
    { value: 'student', label: 'Student', hint: 'College / university' },
    { value: 'professional', label: 'Industry professional', hint: 'Working at a company' },
    { value: 'freelancer', label: 'Freelancer', hint: 'Independent' },
];

export const INDUSTRIES = [
    'IT / Software',
    'Education / EdTech',
    'Healthcare',
    'Banking / Finance',
    'Manufacturing',
    'Retail / E-commerce',
    'Telecom',
    'Government / Public sector',
    'Media / Marketing',
    'Consulting',
    'Other',
];

export const STUDY_YEARS = ['1st year', '2nd year', '3rd year', '4th year', '5th year', 'Final year', 'Postgraduate', 'Passed out'];

export const EXPERIENCE = ['Less than 1 year', '1–2 years', '3–5 years', '6–10 years', '10+ years'];

export interface ApplicantProfile {
    applicantType: ApplicantType | '';
    phone: string;
    city: string;
    // student
    collegeName: string;
    university: string;
    course: string;
    studyYear: string;
    enrollmentNumber: string;
    // professional
    organizationName: string;
    industry: string;
    designation: string;
    // professional + freelancer
    experience: string;
    // freelancer
    skills: string;
    portfolioUrl: string;
}

export const EMPTY_APPLICANT: ApplicantProfile = {
    applicantType: '', phone: '', city: '',
    collegeName: '', university: '', course: '', studyYear: '', enrollmentNumber: '',
    organizationName: '', industry: '', designation: '', experience: '',
    skills: '', portfolioUrl: '',
};

const LIMITS: Partial<Record<keyof ApplicantProfile, number>> = {
    phone: 20, city: 100, collegeName: 200, university: 200, course: 150, studyYear: 30, enrollmentNumber: 60,
    organizationName: 200, industry: 60, designation: 120, experience: 30, skills: 500, portfolioUrl: 300,
};

/** Trims and length-limits every field; returns errors keyed by field for anything required but missing. */
export function validateApplicant(input: Partial<Record<keyof ApplicantProfile, unknown>>): {
    value: ApplicantProfile;
    errors: Partial<Record<keyof ApplicantProfile, string>>;
} {
    const value = { ...EMPTY_APPLICANT };
    for (const k of Object.keys(EMPTY_APPLICANT) as (keyof ApplicantProfile)[]) {
        const raw = typeof input[k] === 'string' ? (input[k] as string).trim() : '';
        (value as Record<string, string>)[k] = raw.slice(0, LIMITS[k] ?? 50);
    }
    const errors: Partial<Record<keyof ApplicantProfile, string>> = {};
    const need = (k: keyof ApplicantProfile, msg: string) => { if (!value[k]) errors[k] = msg; };

    if (!APPLICANT_TYPES.some((t) => t.value === value.applicantType)) {
        errors.applicantType = 'Tell us who you are';
        value.applicantType = '';
    }
    need('phone', 'Phone number is required');
    if (value.phone && !/^[+\d][\d\s-]{6,18}$/.test(value.phone)) errors.phone = 'Enter a valid phone number';

    if (value.applicantType === 'student') {
        need('collegeName', 'College / institute name is required');
        need('university', 'University name is required');
        need('course', 'Course / degree is required');
        need('studyYear', 'Select your year');
    } else if (value.applicantType === 'professional') {
        need('organizationName', 'Company / organisation is required');
        need('industry', 'Select your industry');
        need('designation', 'Designation is required');
        need('experience', 'Select your experience');
    } else if (value.applicantType === 'freelancer') {
        need('skills', 'Tell us your main skills');
        need('experience', 'Select your experience');
        if (value.portfolioUrl && !/^https?:\/\/\S+\.\S+/i.test(value.portfolioUrl)) errors.portfolioUrl = 'Enter a full link starting with https://';
    }
    return { value, errors };
}

'use client';

import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Briefcase, GraduationCap, Laptop, Info } from 'lucide-react';
import {
    APPLICANT_TYPES, EXPERIENCE, INDUSTRIES, STUDY_YEARS,
    type ApplicantProfile, type ApplicantType,
} from '@/lib/applicant-profile';
import { cn } from '@/lib/utils';

const ICONS: Record<ApplicantType, typeof GraduationCap> = {
    student: GraduationCap,
    professional: Briefcase,
    freelancer: Laptop,
};

const inputCls = (err?: string) =>
    cn(
        'w-full rounded-lg border bg-white/5 px-3.5 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none',
        err ? 'border-red-500/70 focus:border-red-400' : 'border-white/10 focus:border-brand-500'
    );

type Errors = Partial<Record<keyof ApplicantProfile, string>>;

function Field({ label, required, error, children, className }: { label: string; required?: boolean; error?: string; children: React.ReactNode; className?: string }) {
    return (
        <label className={cn('block', className)}>
            <span className="mb-1.5 block text-xs font-medium text-gray-400">
                {label} {required ? <span className="text-brand-400">*</span> : <span className="text-gray-600">(optional)</span>}
            </span>
            {children}
            {error && <span className="mt-1 block text-xs text-red-400">{error}</span>}
        </label>
    );
}

export default function ApplicantFields({
    value, errors, onChange,
}: {
    value: ApplicantProfile;
    errors: Errors;
    onChange: (patch: Partial<ApplicantProfile>) => void;
}) {
    const text = (k: keyof ApplicantProfile, placeholder: string, opts: { type?: string; inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode'] } = {}) => (
        <input
            type={opts.type ?? 'text'}
            inputMode={opts.inputMode}
            value={value[k]}
            onChange={(e) => onChange({ [k]: e.target.value })}
            placeholder={placeholder}
            aria-invalid={!!errors[k]}
            className={inputCls(errors[k])}
        />
    );
    const select = (k: keyof ApplicantProfile, options: string[], placeholder: string) => (
        <select
            value={value[k]}
            onChange={(e) => onChange({ [k]: e.target.value })}
            aria-invalid={!!errors[k]}
            className={cn(inputCls(errors[k]), 'appearance-none', !value[k] && 'text-gray-500')}
        >
            <option value="" disabled>{placeholder}</option>
            {options.map((o) => <option key={o} value={o} className="bg-[#0f0f13] text-white">{o}</option>)}
        </select>
    );

    return (
        <div className="mb-4">
            <span className="mb-2 block text-sm text-gray-400">
                Who are you? <span className="text-brand-400">*</span>
            </span>
            <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Who are you?">
                {APPLICANT_TYPES.map((t) => {
                    const Icon = ICONS[t.value];
                    const active = value.applicantType === t.value;
                    return (
                        <button
                            key={t.value}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            onClick={() => onChange({ applicantType: t.value })}
                            className={cn(
                                'flex flex-col items-center gap-1.5 rounded-xl border-2 px-2 py-3 text-center transition-all',
                                active ? 'border-brand-400 bg-brand-400/10' : 'border-white/10 bg-white/5 hover:border-white/25'
                            )}
                        >
                            <Icon size={20} className={active ? 'text-brand-400' : 'text-gray-400'} />
                            <span className={cn('text-[13px] font-semibold leading-tight', active ? 'text-white' : 'text-gray-300')}>{t.label}</span>
                            <span className="text-[10.5px] leading-tight text-gray-500">{t.hint}</span>
                        </button>
                    );
                })}
            </div>
            {errors.applicantType && <span className="mt-1.5 block text-xs text-red-400">{errors.applicantType}</span>}

            <AnimatePresence initial={false} mode="wait">
                {value.applicantType && (
                    <motion.div
                        key={value.applicantType}
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.22 }}
                        className="overflow-hidden"
                    >
                        <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
                            {value.applicantType === 'student' && (
                                <>
                                    <Field label="College / institute name" required error={errors.collegeName} className="col-span-2">
                                        {text('collegeName', 'e.g. L.D. College of Engineering')}
                                    </Field>
                                    <Field label="University" required error={errors.university} className="col-span-2">
                                        {text('university', 'e.g. Gujarat Technological University')}
                                    </Field>
                                    <Field label="Course / degree" required error={errors.course}>
                                        {text('course', 'e.g. B.Tech CSE')}
                                    </Field>
                                    <Field label="Year" required error={errors.studyYear}>
                                        {select('studyYear', STUDY_YEARS, 'Select year')}
                                    </Field>
                                    <Field label="Enrollment / roll no." error={errors.enrollmentNumber} className="col-span-2">
                                        {text('enrollmentNumber', 'As on your college ID')}
                                    </Field>
                                    <p className="col-span-2 flex items-start gap-2 text-[11.5px] leading-snug text-gray-400">
                                        <Info size={13} className="mt-0.5 shrink-0 text-brand-400" />
                                        Your college and university names are printed on your MOU exactly as typed — please use the full official names.
                                    </p>
                                </>
                            )}

                            {value.applicantType === 'professional' && (
                                <>
                                    <Field label="Company / organisation" required error={errors.organizationName} className="col-span-2">
                                        {text('organizationName', 'Where you work')}
                                    </Field>
                                    <Field label="Industry" required error={errors.industry}>
                                        {select('industry', INDUSTRIES, 'Select industry')}
                                    </Field>
                                    <Field label="Experience" required error={errors.experience}>
                                        {select('experience', EXPERIENCE, 'Select')}
                                    </Field>
                                    <Field label="Designation" required error={errors.designation} className="col-span-2">
                                        {text('designation', 'e.g. Software Engineer')}
                                    </Field>
                                </>
                            )}

                            {value.applicantType === 'freelancer' && (
                                <>
                                    <Field label="Main skills" required error={errors.skills} className="col-span-2">
                                        {text('skills', 'e.g. React, Shopify, UI design')}
                                    </Field>
                                    <Field label="Experience" required error={errors.experience}>
                                        {select('experience', EXPERIENCE, 'Select')}
                                    </Field>
                                    <Field label="Portfolio link" error={errors.portfolioUrl}>
                                        {text('portfolioUrl', 'https://…', { type: 'url' })}
                                    </Field>
                                </>
                            )}

                            <Field label="Phone" required error={errors.phone}>
                                {text('phone', '+91 98xxxxxxxx', { type: 'tel', inputMode: 'tel' })}
                            </Field>
                            <Field label="City" error={errors.city}>
                                {text('city', 'e.g. Ahmedabad')}
                            </Field>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}

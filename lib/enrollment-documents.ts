import sql from '@/lib/db';
import { ensureApplicantColumns } from '@/lib/applicant-schema';
import { PdfDoc, CYAN, MUTED, INK, NAVY } from '@/lib/pdf-generator';
import {
    DOC_STATUSES, ensureLifecycleSchema, ensureUserColumns, getProgress, gradeFor, Progress,
} from '@/lib/enrollment-lifecycle';

export interface FetchOpts {
    userId?: string;
    statuses?: string[];
    progress?: boolean;
}

/** Loads an enrollment with student + internship details (and optionally task progress) for document generation. */
export async function fetchEnrollment(enrollmentId: string, opts: FetchOpts = {}): Promise<any | null> {
    await ensureLifecycleSchema();
    await ensureUserColumns();
    await ensureApplicantColumns();
    const statuses = opts.statuses ?? DOC_STATUSES;
    const userId = opts.userId ?? null;
    const rows = await sql`
        SELECT e.*,
            COALESCE(NULLIF(u.name, ''), e."studentName") as "studentName",
            COALESCE(NULLIF(u.email, ''), e."studentEmail") as "studentEmail",
            COALESCE(NULLIF(u.phone, ''), e."studentPhone") as "studentPhone",
            CASE e."applicantType"
                WHEN 'professional' THEN NULLIF(e."organizationName", '')
                WHEN 'freelancer' THEN NULL
                ELSE COALESCE(NULLIF(e."studentCollegeName", ''), NULLIF(u."collegeName", ''))
            END as "studentCollege",
            CASE e."applicantType"
                WHEN 'professional' THEN NULLIF(e."designation", '')
                WHEN 'freelancer' THEN NULL
                ELSE COALESCE(NULLIF(e."studentCourse", ''), NULLIF(u.course, ''))
            END as "studentCourse",
            COALESCE(NULLIF(e."studentEnrollmentNumber", ''), NULLIF(u."enrollmentNumber", '')) as "studentEnrollmentNo",
            COALESCE(i.title, e."internshipTitle") as "internshipTitle",
            COALESCE(i.domain, e."internshipDomain") as "internshipDomain",
            COALESCE(i.duration, e."internshipDuration") as "internshipDuration", i.type as "internshipType",
            i.location as "internshipLocation", i.stipend as "internshipStipend",
            i.responsibilities as "internshipResponsibilities", i.skills as "internshipSkills"
        FROM enrollment_requests e
        LEFT JOIN users u ON u.id::text = e."userId"::text
        LEFT JOIN internships i ON i.id::text = e."internshipId"::text
        WHERE e.id::text = ${String(enrollmentId)}
          AND e.status = ANY(${statuses})
          AND (${userId}::text IS NULL OR e."userId"::text = ${userId}::text)
        LIMIT 1
    `;
    if (!rows || rows.length === 0) return null;
    const e = rows[0];
    if (opts.progress) e.progress = await getProgress(e.userId, e.internshipId);
    return e;
}

const fmt = (d: any, fallback = 'TBD') =>
    d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }) : fallback;

function toList(v: any): string[] {
    if (!v) return [];
    let arr: any = v;
    if (typeof v === 'string') {
        try { arr = JSON.parse(v); } catch { arr = v.split(/\r?\n|,/); }
    }
    return Array.isArray(arr) ? arr.map((s) => String(s).trim()).filter(Boolean) : [];
}

function refNo(e: any, kind = 'INT'): string {
    const year = new Date(e.approvedAt || e.created_at || Date.now()).getFullYear();
    const tail = e.studentEnrollmentNo || String(e.id).replace(/-/g, '').slice(0, 8).toUpperCase();
    return `CSL/${kind}/${year}/${tail}`;
}

function studentBlock(doc: PdfDoc, e: any, compact = false) {
    doc.text((e.studentName || 'Intern').toUpperCase(), { size: 12.5, bold: true, gap: 1 });
    if (e.studentCollege) doc.text(e.studentCollege, { gap: 0 });
    if (e.studentCourse) doc.text(e.studentCourse, { gap: 0 });
    if (compact) return;
    if (e.studentEnrollmentNo) doc.text(`Enrollment No: ${e.studentEnrollmentNo}`, { gap: 0 });
    if (e.studentEmail) doc.text(`Email: ${e.studentEmail}`, { gap: 0 });
    if (e.studentPhone) doc.text(`Phone: ${e.studentPhone}`, { gap: 0 });
}

const COMPUTER_FOOTER = [
    'This is a computer-generated document and does not require a physical signature from CodeSprint Labs.',
    'For queries: contact@codesprintlabs.com  |  +91-8160901481',
];

export function buildOfferLetterPdf(e: any): Buffer<ArrayBuffer> {
    const doc = new PdfDoc({ serif: true });
    const title = e.internshipTitle || 'Internship';
    const name = e.studentName || 'Candidate';
    const start = fmt(e.startDate, 'To be confirmed');

    doc.serifLetterhead();
    doc.rowLR(`Ref. No.: ${refNo(e, 'OFR')}`, `Date: ${fmt(e.approvedAt || new Date())}`, { gap: 12 });

    doc.text('INTERNSHIP OFFER LETTER', { size: 13.5, bold: true, align: 'center', underline: true, gap: 12 });

    doc.text('To,', { gap: 0 });
    doc.text(name.toUpperCase(), { bold: true, gap: 0 });
    if (e.studentCollege) doc.text(e.studentCollege, { gap: 0 });
    if (e.studentCourse) doc.text(e.studentCourse, { gap: 0 });
    if (e.studentEmail) doc.text(`Email: ${e.studentEmail}`, { gap: 0 });
    doc.spacer(8);

    doc.text(`Subject: Offer of internship in ${title}`, { bold: true, gap: 8 });
    doc.text(`Dear ${name},`, { gap: 6 });
    doc.text(
        `We are pleased to offer you an internship with CodeSprint Labs in the role of ${title}${e.internshipDomain ? ` (${e.internshipDomain})` : ''}. This offer is made with reference to your application and the selection process for our internship programme.`,
        { align: 'justify', gap: 6 }
    );
    doc.text(
        'We were impressed by your academic background, technical skills and enthusiasm. We believe this internship will give you valuable, industry-oriented experience. The details of your internship are set out below.',
        { align: 'justify', gap: 10 }
    );

    doc.text('Internship Details', { bold: true, gap: 6 });
    doc.detailsTable([
        ['Name', name],
        ['Role', title],
        ['Domain', e.internshipDomain || '-'],
        ['Duration', e.internshipDuration || 'As per programme'],
        ['Start Date', start],
        ['End Date', fmt(e.endDate)],
        ['Location / Mode', e.internshipLocation || e.internshipType || 'Remote'],
        ['Stipend', e.internshipStipend ? String(e.internshipStipend) : 'Unpaid (learning internship)'],
        ['Reporting To', 'Mentor assigned by CodeSprint Labs'],
    ]);

    const resp = toList(e.internshipResponsibilities);
    if (resp.length) {
        doc.text('Key Responsibilities', { bold: true, gap: 6 });
        doc.bullets(resp);
    }

    doc.text('Terms and Conditions', { bold: true, gap: 6 });
    doc.numbered([
        'This internship is for the duration stated above and is a learning engagement; it does not constitute an offer of employment.',
        'You will report to the mentor or supervisor assigned by CodeSprint Labs and follow the applicable guidelines and schedule.',
        'You shall maintain strict confidentiality of all information, data, code and materials of CodeSprint Labs, both during and after the internship.',
        'Regular participation and timely completion of assigned tasks are expected.',
        'Either party may discontinue the internship by giving seven (7) days’ prior written notice.',
        'On successful completion, CodeSprint Labs will issue a Certificate of Completion.',
        'Any work produced during the internship using the resources of CodeSprint Labs shall belong to CodeSprint Labs, unless agreed otherwise in writing.',
    ]);

    doc.spacer(2);
    doc.text(`Please confirm your acceptance by signing the acknowledgement below and returning a copy of this letter by ${start}.`, { align: 'justify', gap: 6 });
    doc.text('We look forward to welcoming you to CodeSprint Labs and wish you a productive internship.', { align: 'justify', gap: 20 });
    doc.text('For CodeSprint Labs', { gap: 34 });
    doc.text('Authorised Signatory', { bold: true, gap: 0 });
    doc.text('CodeSprint Labs, Ahmedabad', { color: MUTED, gap: 12 });

    doc.rule(undefined, 0.8, 6);
    doc.text('ACCEPTANCE BY THE INTERN', { bold: true, gap: 4 });
    doc.text(
        `I, ${name}, accept the internship offered by CodeSprint Labs on the terms and conditions stated above.`,
        { align: 'justify', gap: 0 }
    );
    doc.signatures('Signature of Intern', 'Date');

    doc.footer(COMPUTER_FOOTER);
    return doc.build();
}

interface FirstParty {
    /** Defined term used throughout the MOU, e.g. “College”. */
    term: string;
    /** Name printed in the title, coordinators table and signature block. */
    name: string;
    /** Extra line under the name in the title, e.g. the affiliating university. */
    subtitle: string;
    intro: string;
    whereas: string;
    /** How the intern relates to the first party, e.g. “a bonafide student of the College”. */
    relation: string;
    obligations: string[];
    contact: string;
    individual: boolean;
}

/** The FIRST PART of the MOU depends on who applied: a student's college, a professional's company, or a freelancer themself. */
function mouFirstParty(e: any, name: string): FirstParty {
    if (e.applicantType === 'professional' && e.organizationName) {
        const org = String(e.organizationName);
        return {
            term: 'Company',
            name: org,
            subtitle: e.industry ? `(${e.industry})` : '',
            intro: `${org}, an organisation${e.industry ? ` in the ${e.industry} sector` : ''}, acting through its authorised signatory (hereinafter referred to as the “Company”) of the FIRST PART;`,
            whereas: 'The Company is committed to the continuous professional development and upskilling of its employees and associates;',
            relation: `${e.designation ? `${e.designation}, ` : ''}an employee or associate of the Company`,
            obligations: [
                'To confirm that the Intern is an employee or associate of the Company for the period of the Internship.',
                'To brief the Intern on the discipline, conduct and confidentiality required under this MOU.',
                'To permit the Intern reasonable time to take part in the Internship, as agreed between the Company and the Intern.',
                'To ensure that no confidential information of the Company is brought into the Internship by the Intern without its consent.',
            ],
            contact: '(As per Company records)',
            individual: false,
        };
    }
    if (e.applicantType === 'freelancer') {
        return {
            term: 'Participant',
            name,
            subtitle: '(Independent professional)',
            intro: `${name}, an independent professional${e.studentCity ? ` based in ${e.studentCity}` : ''}, acting in an individual capacity (hereinafter referred to as the “Participant”, which expression shall also mean the “Intern”) of the FIRST PART;`,
            whereas: `The Participant is an independent professional${e.skillsSummary ? ` working in ${e.skillsSummary}` : ''} who wishes to gain structured, mentor-led industry experience;`,
            relation: 'the Participant',
            obligations: [
                'To take part in the Internship with honesty and diligence, and to follow the schedule and guidelines of the Organisation.',
                'To inform the Organisation in advance of any planned absence or inability to continue.',
                'To ensure that no work done for any other client is shared in the Internship, and that no Confidential Information of the Organisation is used for any other client.',
                'To bear any tax or statutory obligation arising from the Participant’s own independent work.',
            ],
            contact: e.studentEmail || e.studentPhone || '(As provided)',
            individual: true,
        };
    }
    const college = e.studentCollege || 'The Student’s College';
    const uni = e.studentUniversity ? String(e.studentUniversity) : '';
    return {
        term: 'College',
        name: college,
        subtitle: uni ? `(Affiliated to ${uni})` : '',
        intro: `${college}${uni ? `, affiliated to ${uni},` : ','} an educational institution committed to providing its students with practical and industry-oriented exposure, acting through its authorised signatory (hereinafter referred to as the “College”) of the FIRST PART;`,
        whereas: 'The College is engaged in imparting education and is committed to providing its students with practical and industry-oriented exposure as part of their academic development;',
        relation: `a bonafide student of the College${e.studentYear ? ` (${e.studentYear})` : ''}`,
        obligations: [
            'To confirm that the Intern is a bonafide student of the College for the whole period of the Internship.',
            'To brief the Intern, before joining, on the discipline, conduct and confidentiality required under this MOU.',
            'To grant attendance and academic consideration to the Intern on submission of the participation record issued by the Organisation.',
            'To ensure that the Intern completes all academic work and assessments missed during the internship period.',
        ],
        contact: '(As per College records)',
        individual: false,
    };
}

export function buildMouPdf(e: any): Buffer<ArrayBuffer> {
    const doc = new PdfDoc({ serif: true });
    const name = e.studentName || 'the Intern';
    const fp = mouFirstParty(e, name);
    const P = fp.term;
    const college = fp.name;
    const field = e.internshipDomain || e.internshipTitle || 'technology';
    const duration = e.internshipDuration || 'the agreed period';
    const effective = fmt(e.approvedAt || new Date());
    const start = fmt(e.startDate, 'the agreed start date');
    const end = fmt(e.endDate, 'the completion of the Internship');
    const mode = e.internshipType || e.internshipLocation || 'as per the working mode of the Organisation';

    const idbits: string[] = [];
    if (P === 'College' && e.studentCourse) idbits.push(e.studentCourse);
    if (P === 'College' && e.studentEnrollmentNo) idbits.push(`Enrollment No. ${e.studentEnrollmentNo}`);
    if (e.studentPhone) idbits.push(`Mobile: ${e.studentPhone}`);
    if (e.studentEmail) idbits.push(`Email: ${e.studentEmail}`);
    const idStr = idbits.length ? ` (${idbits.join('; ')})` : '';

    const shortCollege = college.length > 42 ? college.slice(0, 40).trim() + '…' : college;
    doc.setPageFooter(`MOU for the Internship of ${name} — ${shortCollege} and CodeSprint Labs`);

    // Title block
    doc.text('MEMORANDUM OF UNDERSTANDING', { size: 16, bold: true, align: 'center', gap: 3 });
    doc.text('BETWEEN', { size: 10.5, italic: true, align: 'center', gap: 2 });
    doc.text(college.toUpperCase(), { size: 12, bold: true, align: 'center', gap: fp.subtitle ? 1 : 2 });
    if (fp.subtitle) doc.text(fp.subtitle, { size: 10, italic: true, align: 'center', gap: 2 });
    doc.text('AND', { size: 10.5, italic: true, align: 'center', gap: 2 });
    doc.text('CODESPRINT LABS, AHMEDABAD', { size: 12, bold: true, align: 'center', gap: 4 });
    doc.text(`for the Internship of ${name}${e.internshipDomain ? ` in the field of ${e.internshipDomain}` : ''}`, { size: 10.5, italic: true, align: 'center', gap: 4 });
    doc.rule(NAVY, 1.2, 6);

    doc.text(`This Memorandum of Understanding (the “MOU”) is made and executed at Ahmedabad on ${effective} (the “Effective Date”),`, { align: 'justify', gap: 6 });
    doc.text('BY AND BETWEEN', { bold: true, align: 'center', gap: 6 });
    doc.text(fp.intro, { align: 'justify', gap: 4 });
    doc.text('AND', { bold: true, align: 'center', gap: 6 });
    doc.text('CODESPRINT LABS, having its office at Ahmedabad, Gujarat, India, engaged in software development, technology services and structured, mentor-led internships, acting through its authorised representative (hereinafter referred to as the “Organisation”) of the SECOND PART.', { align: 'justify', gap: 4 });
    doc.text(`The ${P} and the Organisation are hereinafter individually referred to as a “Party” and collectively as the “Parties”.`, { align: 'justify', gap: 8 });

    doc.text('WHEREAS:', { bold: true, gap: 4 });
    doc.clause('(A)', fp.whereas, { hang: 28 });
    doc.clause('(B)', 'The Organisation is engaged, inter alia, in software development, training and technology services, and provides structured, mentor-led internships to students and professionals;', { hang: 28 });
    doc.clause('(C)', `${fp.individual ? 'The Participant' : `${name}, ${fp.relation},`} has applied for an internship with the Organisation in the field of ${field}, and the Organisation has agreed to offer the said internship;`, { hang: 28 });
    doc.clause('(D)', 'The Parties wish to record the terms and conditions governing the said internship in this MOU;', { hang: 28, gap: 6 });
    doc.text('NOW, THEREFORE, THIS MOU WITNESSETH that, in consideration of the mutual covenants and understandings set out herein, the Parties hereby agree as follows:', { align: 'justify', gap: 4 });

    const articles: [string, [string, string][]][] = [
        ['ARTICLE 1 — DEFINITIONS AND INTERPRETATION', [
            ['1.1', `“Intern” means ${name}, ${fp.relation}${idStr};`],
            ['1.2', '“Internship” means the internship, training and practical exposure offered by the Organisation to the Intern under this MOU;'],
            ['1.3', `“Confidential Information” means all information, data, documents, code, software, methods and materials of the Organisation, in any form, that the Intern${fp.individual ? '' : ` or the ${P}`} receives or comes to know in connection with this MOU.`],
        ]],
        ['ARTICLE 2 — OBJECTIVES', [
            ['2.1', `To provide the Intern with hands-on exposure to ${field} in a real working environment.`],
            ['2.2', P === 'College' ? 'To bridge the gap between academic learning and professional practice.' : 'To build current, industry-relevant skills through structured, mentor-led work.'],
            ['2.3', P === 'College' ? 'To enable the Intern to apply classroom learning to practical work under expert guidance.' : 'To enable the Intern to apply new skills to practical work under expert guidance.'],
        ]],
        ['ARTICLE 3 — SCOPE OF THE MOU', [
            ['3.1', 'This MOU is limited to the Internship of the Intern named in Article 1 only. It does not cover any other person or any other activity between the Parties.'],
            ['3.2', `The Intern may be assigned work related to ${field}, as decided by the Organisation.`],
            ['3.3', 'Any internship of another person, or any other collaboration between the Parties, shall require a separate written agreement.'],
        ]],
        ['ARTICLE 4 — INTERNSHIP DETAILS', [
            ['4.1', `The Internship shall be in the field of ${field} for a duration of ${duration}, expected to run from ${start} to ${end}.`],
            ['4.2', `The Internship shall be conducted ${mode}, as per the schedule and guidelines of the Organisation.`],
            ['4.3', 'The Organisation shall maintain a record of the Intern’s participation and, on successful completion, shall issue a certificate of completion stating the work done.'],
        ]],
        [`ARTICLE 5 — OBLIGATIONS OF THE ${P.toUpperCase()}`, fp.obligations.map((t, i): [string, string] => [`5.${i + 1}`, t])],
        ['ARTICLE 6 — OBLIGATIONS OF THE ORGANISATION', [
            ['6.1', 'To assign a mentor or supervisor to guide and supervise the Intern.'],
            ['6.2', `To assign work to the Intern that is suited to the Intern’s ${P === 'College' ? 'academic' : 'skill'} level.`],
            ['6.3', 'To provide a safe working and learning environment to the Intern during the internship.'],
            ['6.4', fp.individual ? 'To inform the Participant in writing of any concern about conduct, attendance or progress.' : `To inform the ${P} in writing of any misconduct, prolonged absence or discontinuation of the Intern.`],
        ]],
        ['ARTICLE 7 — CODE OF CONDUCT OF THE INTERN', [
            ['7.1', 'The Intern shall follow the rules, timings, security procedures and lawful instructions of the Organisation.'],
            ['7.2', `The Organisation may suspend or end the Internship of the Intern, and shall inform the ${fp.individual ? 'Participant' : P} of the same in writing.`],
        ]],
        ['ARTICLE 8 — CONFIDENTIALITY AND DATA PROTECTION', [
            ['8.1', `${fp.individual ? 'The Participant' : `The ${P} and the Intern`} shall keep all Confidential Information strictly confidential and shall not copy, record, store, share, publish or post any part of it, during or after the internship.`],
            ['8.2', 'The Intern shall not remove any document, device, storage media or data from the premises or systems of the Organisation.'],
            ['8.3', 'The Parties shall comply with all applicable laws, including the Information Technology Act, 2000 and the Digital Personal Data Protection Act, 2023, in respect of any data handled under this MOU.'],
            ['8.4', 'The obligations under this Article shall survive the expiry or termination of this MOU.'],
        ]],
        ['ARTICLE 9 — INTELLECTUAL PROPERTY', [
            ['9.1', 'Each Party shall remain the owner of its own intellectual property, data and materials.'],
            ['9.2', 'Any tool, report or material prepared by the Intern using the resources or information of the Organisation shall belong to the Organisation, unless agreed otherwise in writing.'],
        ]],
        ['ARTICLE 10 — FINANCIAL ARRANGEMENTS', [
            ['10.1', 'This MOU is non-commercial in nature. No training fee or internship fee of any kind shall be charged for the Internship.'],
            ['10.2', 'No stipend shall be payable to the Intern unless the Organisation decides otherwise in writing.'],
            ['10.3', fp.individual ? 'Each Party shall bear its own costs in respect of this MOU.' : `The ${P} shall not bear any cost, expense or financial liability of any kind in respect of the Internship or this MOU.`],
        ]],
        ['ARTICLE 11 — LIABILITY', [
            ['11.1', 'Neither Party shall be liable to the other for any indirect or consequential loss arising out of this MOU.'],
            ['11.2', 'The Intern shall travel to and from the premises of the Organisation at the Intern’s own risk and cost.'],
        ]],
        ['ARTICLE 13 — TERM', [
            ['13.1', 'This MOU shall come into force on the Effective Date and shall remain valid until the Intern completes the Internship and the certificate of completion is issued, unless terminated earlier under Article 14.'],
        ]],
        ['ARTICLE 14 — TERMINATION', [
            ['14.1', 'Either Party may terminate this MOU by giving seven (7) days’ prior written notice to the other Party.'],
            ['14.2', 'The Organisation may terminate this MOU with immediate effect in the event of misconduct, breach of confidentiality or breach of any law by the Intern.'],
        ]],
        ['ARTICLE 15 — GOVERNING LAW AND DISPUTE RESOLUTION', [
            ['15.1', 'Any dispute arising out of this MOU shall first be resolved amicably through mutual discussion between the Parties within thirty (30) days.'],
            ['15.2', 'This MOU shall be governed by the laws of India, and the courts at Ahmedabad, Gujarat shall have exclusive jurisdiction.'],
        ]],
        ['ARTICLE 16 — MISCELLANEOUS', [
            ['16.1', 'This MOU does not create any partnership, joint venture, agency or employment relationship between the Parties, or between the Organisation and the Intern.'],
            ['16.2', 'Any amendment to this MOU shall be valid only if made in writing and signed by the authorised representatives of both Parties.'],
            ['16.3', 'If any provision of this MOU is held invalid, the remaining provisions shall continue in full force and effect.'],
            ['16.4', 'This MOU constitutes the entire understanding between the Parties on its subject matter and supersedes all prior discussions.'],
        ]],
    ];
    const renderArticle = ([h, items]: [string, [string, string][]]) => {
        doc.articleHeading(h);
        for (const [n, t] of items) doc.clause(n, t, { hang: n.length > 3 ? 34 : 28 });
    };
    // Articles 1–11, then Article 12 (coordinators table), then 13–16 — keeps numeric order.
    const splitAt = articles.findIndex(([h]) => h.startsWith('ARTICLE 13'));
    articles.slice(0, splitAt).forEach(renderArticle);

    doc.articleHeading('ARTICLE 12 — COORDINATORS');
    doc.clause('12.1', 'The Parties nominate the following Coordinators to manage the day-to-day working of the Internship:', { hang: 34, gap: 6 });
    doc.table([86, 196, 201], [
        ['', `For the ${P}`, 'For the Organisation'],
        ['Name', fp.individual ? name : `(${P} representative)`, 'Authorised Signatory'],
        ['Entity', fp.individual ? 'Individual (independent professional)' : college, 'CodeSprint Labs, Ahmedabad'],
        ['Contact', fp.contact, 'contact@codesprintlabs.com  |  +91-8160901481'],
    ], { header: true, boldFirstCol: true });

    articles.slice(splitAt).forEach(renderArticle);

    // Execution
    doc.articleHeading('IN WITNESS WHEREOF');
    doc.text('the Parties hereto have set their respective hands on this MOU through their authorised representatives, on the day, month and year first written above at Ahmedabad.', { align: 'justify', gap: 10 });
    doc.signatureColumns(
        fp.individual ? ['SIGNED AND DELIVERED', 'by the Participant', name.toUpperCase()] : ['SIGNED AND DELIVERED', 'for and on behalf of', college.toUpperCase()], '',
        [fp.individual ? '(Signature)' : '(Name & Designation)', 'Place: Ahmedabad', `Date: ${effective}`],
        ['SIGNED AND DELIVERED', 'for and on behalf of', 'CODESPRINT LABS'], '',
        ['Authorised Signatory', 'Place: Ahmedabad', `Date: ${effective}`]
    );

    if (!fp.individual) {
        doc.articleHeading('ACKNOWLEDGEMENT BY THE INTERN');
        doc.text(`I, ${name}, have read and understood this MOU, and I agree to abide by its terms, especially the confidentiality and code of conduct provisions.`, { align: 'justify', gap: 2 });
        doc.signatures(`${name} (Intern)`, 'Date');
    }

    doc.footer([
        'This is a computer-generated document issued by CodeSprint Labs.',
        'For queries: contact@codesprintlabs.com  |  +91-8160901481',
    ]);
    return doc.build();
}

const pctOf = (p: Progress) => (p.totalTasks > 0 ? Math.round((p.tasksCompleted / p.totalTasks) * 100) : 0);

/** Data shape used by the on-screen completion-letter previews (student + admin). */
export function completionLetterData(e: any) {
    const p: Progress = e.progress || { totalTasks: 0, tasksCompleted: 0, totalPoints: 0 };
    const marks = e.marks !== null && e.marks !== undefined ? Number(e.marks) : null;
    return {
        available: e.status === 'completed',
        issueDate: fmt(e.reviewedAt || new Date()),
        studentName: e.studentName || '',
        studentCollegeName: e.studentCollege || 'N/A',
        startDate: fmt(e.startDate, 'N/A'),
        endDate: fmt(e.endDate, 'N/A'),
        internshipTitle: e.internshipTitle || '',
        internshipDomain: e.internshipDomain || '',
        marks: marks ?? 0,
        maxMarks: 50,
        grade: marks !== null ? gradeFor(marks) : '-',
        tasksCompleted: p.tasksCompleted,
        totalTasks: p.totalTasks,
        totalPoints: p.totalPoints,
        percentage: marks !== null ? Math.round((marks / 50) * 100) : pctOf(p),
        reviewedAt: fmt(e.reviewedAt, 'N/A'),
        adminFeedback: e.feedback || '',
    };
}

export function buildCompletionLetterPdf(e: any): Buffer<ArrayBuffer> {
    const d = completionLetterData(e);
    const doc = new PdfDoc();

    doc.letterhead();
    doc.text(`Date: ${d.issueDate}`, { gap: 0 });
    doc.text(`Ref No: ${refNo(e, 'CMP')}`, { gap: 12 });

    doc.text('INTERNSHIP COMPLETION LETTER', { size: 14, bold: true, align: 'center', underline: true, gap: 10 });
    doc.text('To Whom It May Concern,', { size: 11.5, gap: 6 });
    doc.text(
        `This is to certify that ${d.studentName}${d.studentCollegeName !== 'N/A' ? ` from ${d.studentCollegeName}` : ''} has successfully completed the internship program at CodeSprint Labs.`,
        { align: 'justify', gap: 6 }
    );
    doc.text(
        `During the internship period from ${d.startDate} to ${d.endDate}, the intern was engaged in the ${d.internshipTitle} program${d.internshipDomain ? ` under the ${d.internshipDomain} domain` : ''}.`,
        { align: 'justify', gap: 10 }
    );

    if (e.marks !== null && e.marks !== undefined) {
        doc.highlight(d.grade, `${d.marks} / ${d.maxMarks} Marks`);
    }
    doc.box('Performance Summary', [
        ['Tasks Completed', `${d.tasksCompleted} / ${d.totalTasks}`],
        ['Total Points', String(d.totalPoints)],
        ['Percentage', `${d.percentage}%`],
        ['Review Date', d.reviewedAt],
    ]);

    if (d.adminFeedback) {
        doc.heading("Supervisor's Remarks:", 11);
        doc.text(d.adminFeedback, { align: 'justify', gap: 8 });
    }

    doc.text('We appreciate the dedication shown during the program and wish the intern every success in future endeavours.', { align: 'justify', gap: 14 });
    doc.text('Sincerely,', { size: 11.5, gap: 18 });
    doc.text('CodeSprint Labs', { size: 12, bold: true, gap: 0 });
    doc.text('Human Resources Department', { gap: 4 });

    doc.footer(COMPUTER_FOOTER);
    return doc.build();
}

export function buildCertificatePdf(cert: any, e?: any): Buffer<ArrayBuffer> {
    const doc = new PdfDoc({ landscape: true });
    const { pw } = doc;
    const accent: [number, number, number] = [0.0, 0.45, 0.62];

    const name = cert.studentName || e?.studentName || 'Student';
    const program = cert.internshipTitle || cert.courseTitle || e?.internshipTitle || 'Program';
    const marks = cert.marks !== null && cert.marks !== undefined ? Number(cert.marks) : null;
    const grade = cert.grade || (marks !== null ? gradeFor(marks) : null);

    doc.frame(CYAN, 24, 3);
    doc.frame([0.8, 0.85, 0.9], 32, 0.8);

    doc.centerText('CodeSprint Labs', 500, 30, true, CYAN);
    doc.centerText('Empowering Future Tech Leaders', 482, 11, false, MUTED);

    doc.centerText('CERTIFICATE OF COMPLETION', 432, 26, true, INK);
    doc.hline(pw / 2 - 120, pw / 2 + 120, 420, CYAN, 1.6);

    doc.centerText('This is to certify that', 390, 13, false, MUTED);
    const nameSize = doc.fitSize(name, 640, 34, true, 18);
    doc.centerText(name, 348, nameSize, true, accent);
    doc.hline(pw / 2 - 260, pw / 2 + 260, 338, INK, 0.8);

    doc.centerText('has successfully completed the internship program', 312, 13, false, INK);
    const progSize = doc.fitSize(program, 700, 20, true, 12);
    doc.centerText(program, 282, progSize, true, INK);

    const details = [
        e?.internshipDomain ? `Domain: ${e.internshipDomain}` : '',
        e?.internshipDuration ? `Duration: ${e.internshipDuration}` : '',
    ].filter(Boolean).join('   |   ');
    if (details) doc.centerText(details, 258, 11, false, MUTED);
    if (e?.startDate && e?.endDate) {
        doc.centerText(`Internship Period: ${fmt(e.startDate)} to ${fmt(e.endDate)}`, 242, 11, false, MUTED);
    }
    if (marks !== null && grade) {
        doc.centerText(`Grade: ${grade}   |   Marks: ${marks} / 50`, 214, 13, true, INK);
    }

    doc.leftText(`Date of Issue: ${fmt(cert.issueDate || new Date())}`, 90, 128, 10.5, false, INK);
    doc.hline(pw - 290, pw - 90, 128, INK, 0.8);
    doc.leftText('Authorized Signatory', pw - 240, 112, 10.5, true, INK);
    doc.leftText('CodeSprint Labs', pw - 232, 98, 10, false, MUTED);

    doc.centerText(`Certificate ID: ${cert.verificationCode || '-'}`, 70, 10, true, MUTED);
    doc.centerText('Verify this certificate using the Certificate ID above on the CodeSprint Labs website.', 56, 9, false, MUTED);
    return doc.build();
}

export function buildPartialCompletionPdf(e: any): Buffer<ArrayBuffer> {
    const p: Progress = e.progress || { totalTasks: 0, tasksCompleted: 0, totalPoints: 0 };
    const doc = new PdfDoc();
    const name = e.studentName || 'Intern';
    const left = e.withdrawalApprovedAt || new Date();

    doc.letterhead();
    doc.text(`Date: ${fmt(left)}`, { gap: 0 });
    doc.text(`Ref No: ${refNo(e, 'PCL')}`, { gap: 12 });

    doc.text('PARTIAL COMPLETION LETTER', { size: 14, bold: true, align: 'center', underline: true, gap: 10 });
    doc.text('To Whom It May Concern,', { size: 11.5, gap: 6 });
    doc.text(
        `This is to certify that ${name}${e.studentCollege ? ` from ${e.studentCollege}` : ''} was enrolled in the ${e.internshipTitle || 'internship'} program${e.internshipDomain ? ` (${e.internshipDomain})` : ''} at CodeSprint Labs from ${fmt(e.startDate, 'the date of enrollment')} and participated in the program until ${fmt(left)}, when the withdrawal request was accepted.`,
        { align: 'justify', gap: 10 }
    );

    doc.box('Participation Summary', [
        ['Program', e.internshipTitle || '-'],
        ['Domain', e.internshipDomain || '-'],
        ['Enrolled On', fmt(e.startDate, 'N/A')],
        ['Withdrawn On', fmt(left)],
        ['Tasks Completed', `${p.tasksCompleted} / ${p.totalTasks}`],
        ['Points Earned', String(p.totalPoints)],
        ['Progress', `${pctOf(p)}%`],
    ]);

    doc.text(
        'This letter records the intern\'s partial participation only. As the program was not completed in full, no Internship Completion Certificate has been issued.',
        { align: 'justify', gap: 6 }
    );
    doc.text('We thank the intern for the time and effort contributed and wish them success in future endeavours.', { align: 'justify', gap: 14 });
    doc.text('Sincerely,', { size: 11.5, gap: 18 });
    doc.text('CodeSprint Labs', { size: 12, bold: true, gap: 0 });
    doc.text('Human Resources Department', { gap: 4 });

    doc.footer(COMPUTER_FOOTER);
    return doc.build();
}

export function buildRelievingLetterPdf(e: any): Buffer<ArrayBuffer> {
    const doc = new PdfDoc();
    const name = e.studentName || 'Intern';
    const effective = e.withdrawalApprovedAt || new Date();

    doc.letterhead();
    doc.text(`Date: ${fmt(effective)}`, { gap: 0 });
    doc.text(`Ref No: ${refNo(e, 'REL')}`, { gap: 10 });
    studentBlock(doc, e, true);
    doc.spacer(10);

    doc.text('RELIEVING LETTER', { size: 14, bold: true, align: 'center', underline: true, gap: 10 });
    doc.text(`Dear ${name},`, { size: 11.5, gap: 6 });
    doc.text(
        `With reference to your request${e.withdrawalRequestedAt ? ` dated ${fmt(e.withdrawalRequestedAt)}` : ''} to withdraw from the ${e.internshipTitle || 'internship'} program, we confirm that your request has been accepted and you stand relieved from your internship responsibilities at CodeSprint Labs with effect from ${fmt(effective)}.`,
        { align: 'justify', gap: 10 }
    );

    doc.box('Relieving Details', [
        ['Position', e.internshipTitle || '-'],
        ['Domain', e.internshipDomain || '-'],
        ['Date of Joining', fmt(e.startDate, 'N/A')],
        ['Relieving Date', fmt(effective)],
    ]);

    doc.heading('Please note:', 11);
    doc.bullets([
        'You are no longer associated with CodeSprint Labs as an intern from the relieving date.',
        'Your obligation to keep all company information and project material confidential continues after relieving.',
        'There are no pending dues from either party in connection with this internship.',
    ]);

    doc.spacer(4);
    doc.text('We thank you for your time at CodeSprint Labs and wish you the very best for your future.', { gap: 14 });
    doc.text('Sincerely,', { size: 11.5, gap: 18 });
    doc.text('CodeSprint Labs', { size: 12, bold: true, gap: 0 });
    doc.text('Human Resources Department', { gap: 4 });

    doc.footer(COMPUTER_FOOTER);
    return doc.build();
}

export function pdfResponseHeaders(prefix: string, name: string) {
    return {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${prefix}_${String(name || 'student').replace(/[^A-Za-z0-9]+/g, '_')}.pdf"`,
    };
}

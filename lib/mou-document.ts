import { PdfDoc, NAVY } from '@/lib/pdf-generator';

/**
 * Internship MOU, following the reference MOU format article by article
 * (17 articles, coordinators table, signatures with seal, witnesses and the
 * intern's acknowledgement, with "Page X of Y" and initials on every page).
 *
 * The FIRST PART depends on who applied:
 *   student      → their College (with affiliating university)
 *   professional → their Company
 *   freelancer   → the Participant themself (no third party)
 */

// Documents are for India: always print the IST calendar day, whatever the server timezone (Vercel is UTC).
const TZ = 'Asia/Kolkata';
const fmt = (d: any, fallback = 'TBD') =>
    d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: TZ }) : fallback;

/** Day / month / year of a date as seen in IST. */
function istParts(d: any) {
    const dt = d ? new Date(d) : new Date();
    const get = (o: Intl.DateTimeFormatOptions) => dt.toLocaleDateString('en-IN', { ...o, timeZone: TZ });
    return {
        day: Number(get({ day: 'numeric' })),
        month: Number(get({ month: 'numeric' })),
        monthName: get({ month: 'long' }),
        year: Number(get({ year: 'numeric' })),
    };
}

/** “16th day of December, 2026”. */
function dayOfMonth(d: any) {
    const p = istParts(d);
    const n = p.day;
    const suffix = n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th';
    return `${n}${suffix} day of ${p.monthName}, ${p.year}`;
}

/** “16-12-2026”. */
function ddmmyyyy(d: any) {
    const p = istParts(d);
    return `${String(p.day).padStart(2, '0')}-${String(p.month).padStart(2, '0')}-${p.year}`;
}

// The Organisation signs by office, not by personal name.
const ORG_SIGNATORY = { name: 'Founder & CEO', title: 'Founder & CEO, CodeSprint Labs', designation: 'Authorised Signatory' };
const SUCCESSORS = 'which expression shall, unless repugnant to the context or meaning thereof, include its successors, administrators and permitted assigns';

interface FirstParty {
    /** Defined term used throughout the MOU, e.g. “College”. */
    term: 'College' | 'Company' | 'Participant';
    /** Name printed in the title, coordinators table and signature block. */
    name: string;
    /** Extra line under the name in the title, e.g. the affiliating university. */
    subtitle: string;
    intro: string;
    whereas: string;
    /** How the intern relates to the first party, e.g. “a bonafide student of B.E. (3rd year) of the College”. */
    relation: string;
    /** Tail of WHEREAS (C): the consent given by the first party, if any. */
    consent: string;
    /** Clause 4.1 (consent / NOC). Empty for an individual participant. */
    consentClause: string;
    /** Weekly schedule clause in Article 4. */
    schedule: string;
    obligations: string[];
    /** Clause 11.2. */
    responsibility: string;
    contact: string;
    individual: boolean;
}

function mouFirstParty(e: any, name: string): FirstParty {
    if (e.applicantType === 'professional' && e.organizationName) {
        const org = String(e.organizationName);
        return {
            term: 'Company',
            name: org,
            subtitle: e.industry ? `(${e.industry})` : '',
            intro: `${org.toUpperCase()}, an organisation${e.industry ? ` in the ${e.industry} sector` : ''}, acting through its authorised signatory (hereinafter referred to as the “Company”, ${SUCCESSORS}) of the FIRST PART;`,
            whereas: 'The Company is committed to the continuous professional development and upskilling of its employees and associates, and encourages them to gain structured, industry-oriented exposure;',
            relation: `${e.designation ? `${e.designation}, ` : ''}an employee or associate of the Company`,
            consent: ', and the Company has given its consent for the same',
            consentClause: 'The Company has given its consent to the Intern taking part in the Internship.',
            schedule: 'The Intern shall attend the Internship as per the schedule communicated by the Organisation, planned so as not to affect the Intern’s working hours with the Company.',
            obligations: [
                'To confirm that the Intern is an employee or associate of the Company for the whole period of the Internship.',
                'To brief the Intern, before joining, on the discipline, conduct and confidentiality required under this MOU.',
                'To permit the Intern reasonable time to take part in the Internship, as agreed between the Company and the Intern.',
                'To ensure that no confidential information of the Company is brought into the Internship by the Intern without its consent.',
                'To take appropriate action against the Intern, as per its policies, if found guilty of misconduct during the internship.',
            ],
            responsibility: 'The Company shall co-operate with the Organisation in any action taken for a breach of this MOU by the Intern.',
            contact: '',
            individual: false,
        };
    }
    if (e.applicantType === 'freelancer') {
        return {
            term: 'Participant',
            name,
            subtitle: '(Independent professional)',
            intro: `${name.toUpperCase()}, an independent professional${e.studentCity ? ` based in ${e.studentCity}` : ''}, acting in an individual capacity (hereinafter referred to as the “Participant”, which expression shall also mean the “Intern” and shall, unless repugnant to the context or meaning thereof, include the Participant’s legal heirs and representatives) of the FIRST PART;`,
            whereas: `The Participant is an independent professional${e.skillsSummary ? ` working in ${e.skillsSummary}` : ''} who wishes to gain structured, mentor-led industry experience;`,
            relation: 'the Participant',
            consent: '',
            consentClause: '',
            schedule: 'The Intern shall attend the Internship as per the schedule communicated by the Organisation.',
            obligations: [
                'To take part in the Internship with honesty and diligence, and to follow the schedule and guidelines of the Organisation.',
                'To inform the Organisation in advance of any planned absence or inability to continue.',
                'To ensure that no work done for any other client is shared in the Internship, and that no Confidential Information of the Organisation is used for any other client.',
                'To bear any tax or statutory obligation arising from the Participant’s own independent work.',
                'To accept the action taken by the Organisation, including discontinuation of the Internship, in case of misconduct.',
            ],
            responsibility: 'The Participant shall be solely responsible for the Participant’s own conduct and shall indemnify the Organisation against any loss caused by a breach of this MOU by the Participant.',
            contact: [e.studentPhone, e.studentEmail].filter(Boolean).join('  |  '),
            individual: true,
        };
    }
    const college = e.studentCollege || 'The Student’s College';
    const uni = e.studentUniversity ? String(e.studentUniversity) : '';
    const programme = [e.studentCourse, e.studentYear].filter(Boolean).join(', ');
    return {
        term: 'College',
        name: college,
        subtitle: uni ? `(Affiliated to ${uni})` : '',
        intro: `${college.toUpperCase()}, an educational institution${uni ? ` affiliated to ${uni}` : ''}, acting through its Principal / Director or authorised signatory (hereinafter referred to as the “College”, ${SUCCESSORS}) of the FIRST PART;`,
        whereas: `The College is engaged in imparting education${e.studentCourse ? `, including the ${e.studentCourse} programme,` : ''} and is committed to providing its students with practical and industry-oriented exposure as part of their academic development;`,
        relation: `a bonafide student${programme ? ` of ${programme}` : ''} of the College`,
        consent: ', and the College has issued its No Objection Certificate for the same',
        consentClause: 'The College has issued, or shall issue before the Intern joins, a No Objection Certificate to the Organisation for the Internship of the Intern.',
        schedule: 'The Intern shall attend the Internship as per the weekly schedule communicated by the Organisation, planned so as not to clash with the Intern’s college lectures.',
        obligations: [
            'To confirm that the Intern is a bonafide student of the College for the whole period of the Internship.',
            'To brief the Intern, before joining, on the discipline, conduct and confidentiality required under this MOU.',
            'To grant attendance consideration to the Intern for internship days on submission of the attendance record issued by the Organisation.',
            'To ensure that the Intern completes all academic work, assignments and assessments missed during the internship period.',
            'To take appropriate disciplinary action against the Intern if found guilty of misconduct during the internship.',
        ],
        responsibility: 'The College shall be responsible for the conduct of the Intern as its student, and shall co-operate with the Organisation in any action taken for a breach of this MOU by the Intern.',
        contact: '',
        individual: false,
    };
}

/** A clause; `sub` items are the indented (a), (b) … definitions. Numbering (5.1, 5.2 …) is automatic. */
type Item = { text: string } | { sub: string; text: string };

export function buildMouPdf(e: any): Buffer<ArrayBuffer> {
    const doc = new PdfDoc({ serif: true });
    const name = e.studentName || 'the Intern';
    const fp = mouFirstParty(e, name);
    const P = fp.term;
    const party = fp.name;
    const isCollege = P === 'College';
    const field = e.internshipDomain || e.internshipTitle || 'technology';
    const duration = e.internshipDuration || 'the agreed duration';
    const effectiveDate = e.approvedAt || new Date();
    const start = fmt(e.startDate, 'the Effective Date');
    const end = fmt(e.endDate, 'the completion of the Internship');
    const sigDate = ddmmyyyy(effectiveDate);
    const programme = isCollege ? [e.studentCourse, e.studentYear].filter(Boolean).join(', ') : '';
    const enrolNo = isCollege && e.studentEnrollmentNo ? String(e.studentEnrollmentNo) : '';
    const contactBits = [e.studentPhone ? `Mobile: ${e.studentPhone}` : '', e.studentEmail ? `Email: ${e.studentEmail}` : ''].filter(Boolean);
    const otherSide = fp.individual ? 'the Participant' : `the ${P}`;

    const shortParty = party.length > 42 ? party.slice(0, 40).trim() + '…' : party;
    doc.setPageFooter(`MOU for the Internship of ${name} — ${shortParty} and CodeSprint Labs`);

    // ---------- Title ----------
    doc.text('MEMORANDUM OF UNDERSTANDING', { size: 16, bold: true, align: 'center', gap: 3 });
    doc.text('BETWEEN', { size: 10.5, italic: true, align: 'center', gap: 2 });
    doc.text(party.toUpperCase(), { size: 12, bold: true, align: 'center', gap: fp.subtitle ? 1 : 2 });
    if (fp.subtitle) doc.text(fp.subtitle, { size: 10, italic: true, align: 'center', gap: 2 });
    doc.text('AND', { size: 10.5, italic: true, align: 'center', gap: 2 });
    doc.text('CODESPRINT LABS, AHMEDABAD', { size: 12, bold: true, align: 'center', gap: 4 });
    doc.text(`for the Internship of ${name}${programme ? ` (${programme})` : ''} in the field of ${field}`, { size: 10.5, italic: true, align: 'center', gap: 4 });
    doc.rule(NAVY, 1.2, 6);

    // ---------- Parties ----------
    doc.text(`This Memorandum of Understanding (hereinafter referred to as the “MOU”) is made and executed at Ahmedabad on this ${dayOfMonth(effectiveDate)} (hereinafter referred to as the “Effective Date”),`, { align: 'justify', gap: 6 });
    doc.text('BY AND BETWEEN', { bold: true, align: 'center', gap: 6 });
    doc.text(fp.intro, { align: 'justify', gap: 4 });
    doc.text('AND', { bold: true, align: 'center', gap: 6 });
    doc.text(`CODESPRINT LABS, having its office at Ahmedabad, Gujarat, India, acting through its duly authorised representative, the Founder & CEO of CodeSprint Labs (hereinafter referred to as the “Organisation”, which expression shall, unless repugnant to the context or meaning thereof, include its successors and permitted assigns) of the SECOND PART.`, { align: 'justify', gap: 4 });
    doc.text(`The ${P} and the Organisation are hereinafter individually referred to as a “Party” and collectively as the “Parties”.`, { align: 'justify', gap: 8 });

    // ---------- Recitals ----------
    doc.text('WHEREAS:', { bold: true, gap: 4 });
    doc.clause('(A)', fp.whereas, { hang: 28 });
    doc.clause('(B)', 'The Organisation is engaged, inter alia, in software development, IT services and technology training, and possesses expertise in building websites, SaaS products, artificial intelligence solutions and applications, and in providing structured, mentor-led internships;', { hang: 28 });
    doc.clause('(C)', `${fp.individual ? 'The Participant' : `${name}, ${fp.relation},`} has applied for an internship of ${duration} with the Organisation in the field of ${field}, the Organisation has agreed to offer the said internship${fp.consent};`, { hang: 28 });
    doc.clause('(D)', 'The Parties wish to record the terms and conditions governing the said internship in this MOU.', { hang: 28, gap: 6 });
    doc.text('NOW, THEREFORE, THIS MOU WITNESSETH that, in consideration of the mutual covenants and understandings set out herein, the Parties hereby agree as follows:', { align: 'justify', gap: 4 });

    // ---------- Articles ----------
    const internIds = [enrolNo ? `Enrollment No. ${enrolNo}` : '', contactBits.length ? `(${contactBits.join('; ')})` : ''].filter(Boolean).join(' ');
    const article4: Item[] = [];
    if (fp.consentClause) article4.push({ text: fp.consentClause });
    article4.push(
        { text: `The Internship shall be of ${duration} in the field of ${field}, and is expected to run from ${start} to ${end}, depending on the completion of the required work.` },
        { text: fp.schedule },
        { text: `The above schedule may be changed only with the consent of the Organisation and ${otherSide}, and shall not seriously affect the Intern’s ${isCollege ? 'academic' : P === 'Company' ? 'professional' : 'other'} work.` },
        { text: 'The Organisation shall maintain a record of attendance of the Intern and, on successful completion, shall issue a certificate of completion stating the period completed and the work done.' },
    );

    const before12: [string, Item[]][] = [
        ['ARTICLE 1  —  DEFINITIONS AND INTERPRETATION', [
            { text: 'In this MOU, unless the context otherwise requires:' },
            { sub: '(a)', text: `“Intern” means ${name}, ${fp.relation}${internIds ? `, ${internIds}` : ''};` },
            { sub: '(b)', text: `“Internship” means the internship, training and practical exposure of ${duration} offered by the Organisation to the Intern under this MOU;` },
            { sub: '(c)', text: `“Confidential Information” means all information, data, documents, source code, software, client records, methods and procedures of the Organisation, in any form, that the Intern${fp.individual ? '' : ` or the ${P}`} receives or comes to know in connection with this MOU;` },
            { sub: '(d)', text: '“Coordinator” means the person nominated by each Party under Article 12 of this MOU.' },
            { text: 'Headings in this MOU are for convenience only and shall not affect its interpretation. Words in the singular include the plural and vice versa.' },
        ]],
        ['ARTICLE 2  —  OBJECTIVES', [
            { text: `To provide the Intern with hands-on exposure to ${field} in a real working environment.` },
            { text: isCollege ? 'To bridge the gap between academic learning and professional practice in the software industry.' : 'To build current, industry-relevant skills through structured, mentor-led work.' },
            { text: `To enable the Intern to apply ${isCollege ? 'classroom learning' : 'new skills'} to real software and technology work under expert guidance.` },
        ]],
        ['ARTICLE 3  —  SCOPE OF THE MOU', [
            { text: `This MOU is limited to the Internship of the Intern named in Article 1 only. It does not cover any other ${isCollege ? 'student of the College' : 'person'} or any other activity between the Parties.` },
            { text: `The Intern may be assigned work related to ${field}, including software development, testing, documentation and allied tasks, as decided by the Organisation.` },
            { text: `Any internship of another ${isCollege ? 'student' : 'person'}, or any other collaboration between the Parties, shall require a separate written agreement.` },
        ]],
        ['ARTICLE 4  —  INTERNSHIP DETAILS', article4],
        [`ARTICLE 5  —  OBLIGATIONS OF THE ${P.toUpperCase()}`, fp.obligations.map((text) => ({ text }))],
        ['ARTICLE 6  —  OBLIGATIONS OF THE ORGANISATION', [
            { text: 'To assign a mentor or supervisor to guide and supervise the Intern.' },
            { text: `To assign work to the Intern that is suited to the Intern’s ${isCollege ? 'academic' : 'skill'} level and is permitted under the policies of the Organisation.` },
            { text: 'To provide a safe working and learning environment to the Intern during the internship hours.' },
            { text: fp.individual ? 'To inform the Participant in writing of any concern about conduct, attendance or progress, or of discontinuation of the Internship.' : `To inform the ${P} in writing of any misconduct, prolonged absence or discontinuation of the Intern.` },
        ]],
        ['ARTICLE 7  —  CODE OF CONDUCT OF THE INTERN', [
            { text: 'The Intern shall follow the rules, timings, dress code, security procedures and lawful instructions of the Organisation.' },
            { text: 'The Intern shall sign a confidentiality undertaking in the form required by the Organisation before starting the internship.' },
            { text: `The Organisation may suspend or end the Internship of the Intern, without assigning any reason, and shall inform ${otherSide} of the same in writing.` },
        ]],
        ['ARTICLE 8  —  CONFIDENTIALITY AND DATA PROTECTION', [
            { text: `${fp.individual ? 'The Participant' : `The ${P} and the Intern`} shall keep all Confidential Information strictly confidential and shall not copy, photograph, record, store, share, publish or post on social media any part of it, during or after the internship.` },
            { text: 'The Intern shall not remove any document, device, storage media, source code or data from the premises or systems of the Organisation.' },
            { text: 'The Parties shall comply with all applicable laws, including the Information Technology Act, 2000 and the Digital Personal Data Protection Act, 2023, in respect of any data handled under this MOU.' },
            { text: 'Any project report, presentation or publication based on the Internship shall be submitted only after written approval of the Organisation and shall not contain any Confidential Information.' },
            { text: 'The obligations under this Article shall survive the expiry or termination of this MOU.' },
        ]],
        ['ARTICLE 9  —  INTELLECTUAL PROPERTY', [
            { text: 'Each Party shall remain the owner of its own intellectual property, data and materials. Nothing in this MOU transfers any right, title or licence in such property to the other Party.' },
            { text: 'Any code, tool, report or material prepared by the Intern using the resources or information of the Organisation shall belong to the Organisation, unless agreed otherwise in writing.' },
        ]],
        ['ARTICLE 10  —  FINANCIAL ARRANGEMENTS', [
            { text: 'This MOU is non-commercial in nature.' },
            { text: 'No training fee, internship fee or any other fee of any kind shall be charged for the Internship.' },
            { text: `Only a nominal administrative cost, if any, towards documentation (such as the issue of letters and certificates) may be charged, and no other amount shall be charged for any reason.${fp.individual ? '' : ` Such administrative cost, if any, shall not be paid by the ${P}.`}` },
            { text: fp.individual ? 'Each Party shall bear its own costs in respect of this MOU, save as stated above.' : `The ${P} shall not bear any cost, expense or financial liability of any kind in respect of the Internship or this MOU.` },
            { text: 'No stipend shall be payable to the Intern unless the Organisation decides otherwise in writing.' },
        ]],
        ['ARTICLE 11  —  LIABILITY AND INDEMNITY', [
            { text: 'Neither Party shall be liable to the other for any indirect or consequential loss arising out of this MOU.' },
            { text: fp.responsibility },
            { text: 'The Intern shall travel to and from the premises of the Organisation at the Intern’s own risk and cost.' },
        ]],
    ];

    const after12: [string, Item[]][] = [
        ['ARTICLE 13  —  TERM', [
            { text: `This MOU shall come into force on the Effective Date and shall remain valid until the Intern completes the Internship of ${duration} and the certificate of completion is issued, unless terminated earlier in accordance with Article 14.` },
            { text: 'If the Intern needs more time to complete the required work, the term may be extended by the written consent of both Parties.' },
        ]],
        ['ARTICLE 14  —  TERMINATION', [
            { text: 'Either Party may terminate this MOU by giving seven (7) days’ prior written notice to the other Party.' },
            { text: 'The Organisation may terminate this MOU with immediate effect in the event of misconduct, breach of confidentiality or breach of any law by the Intern.' },
            { text: 'On termination, the Organisation may issue a certificate stating the period completed by the Intern till the date of termination. The obligations under Article 8 shall survive termination.' },
        ]],
        ['ARTICLE 15  —  FORCE MAJEURE', [
            { text: 'Neither Party shall be liable for any delay or failure in performing its obligations caused by events beyond its reasonable control, including natural calamities, epidemics, riots, orders of Government or law and order situations.' },
        ]],
        ['ARTICLE 16  —  DISPUTE RESOLUTION AND GOVERNING LAW', [
            { text: 'Any dispute or difference arising out of this MOU shall first be resolved amicably through mutual discussion between the authorised representatives of the Parties within thirty (30) days.' },
            { text: 'This MOU shall be governed by the laws of India, and the courts at Ahmedabad, Gujarat shall have exclusive jurisdiction in respect of any matter arising out of this MOU.' },
        ]],
        ['ARTICLE 17  —  MISCELLANEOUS', [
            { text: 'Nature of MOU: This MOU records the intent and cooperation of the Parties. It does not create any partnership, joint venture, agency or employment relationship between the Parties, or between the Organisation and the Intern.' },
            { text: `Non-exclusivity: This MOU does not prevent either Party from entering into similar arrangements for other ${isCollege ? 'students or with other institutions' : 'persons or with other organisations'}.` },
            { text: 'Use of Name and Logo: Neither Party shall use the name, logo or emblem of the other Party without its prior written consent.' },
            { text: 'Amendment: Any amendment to this MOU shall be valid only if made in writing and signed by the authorised representatives of both Parties.' },
            { text: 'Assignment: Neither Party shall assign or transfer its rights or obligations under this MOU without the prior written consent of the other Party.' },
            { text: 'Severability: If any provision of this MOU is held invalid, the remaining provisions shall continue in full force and effect.' },
            { text: 'Entire Understanding: This MOU constitutes the entire understanding between the Parties on its subject matter and supersedes all prior discussions.' },
            { text: `Counterparts: This MOU is executed in two (2) original counterparts, each of which shall be deemed an original, and one counterpart shall be retained by each Party.${fp.individual ? '' : ' A copy shall be given to the Intern.'}` },
        ]],
    ];

    const renderArticle = ([heading, items]: [string, Item[]]) => {
        const artNo = (heading.match(/ARTICLE (\d+)/) || [])[1] || '';
        doc.articleHeading(heading);
        let n = 0;
        for (const it of items) {
            if ('sub' in it) {
                doc.clause(it.sub, it.text, { indent: 34, hang: 24 });
            } else {
                n += 1;
                const label = `${artNo}.${n}`;
                doc.clause(label, it.text, { hang: label.length > 3 ? 34 : 28 });
            }
        }
    };

    before12.forEach(renderArticle);

    doc.articleHeading('ARTICLE 12  —  COORDINATORS AND NOTICES', 120);
    doc.clause('12.1', 'The Parties nominate the following Coordinators to manage the day-to-day working of the Internship:', { hang: 34, gap: 6 });
    doc.table([86, 196, 201], [
        ['', `For the ${P}`, 'For the Organisation'],
        ['Name', fp.individual ? name : '______________________', ORG_SIGNATORY.title],
        ['Designation', fp.individual ? 'Independent professional' : '______________________', ORG_SIGNATORY.designation],
        ['Contact', fp.individual ? (fp.contact || '______________________') : `${party}, ______________`, 'CodeSprint Labs, Ahmedabad  |  +91 81609 01481  |  contact@codesprintlabs.com'],
    ], { header: true, boldFirstCol: true });
    doc.clause('12.2', 'Either Party may change its Coordinator by written intimation to the other Party.', { hang: 34 });
    doc.clause('12.3', 'All notices under this MOU shall be in writing and shall be delivered by hand, registered post or email to the address of the receiving Party stated in this MOU.', { hang: 34 });

    after12.forEach(renderArticle);

    // ---------- Execution ----------
    doc.ensure(240);
    doc.spacer(8);
    doc.text('IN WITNESS WHEREOF, the Parties hereto have set their respective hands and seals on this MOU through their authorised representatives, on the day, month and year first written above at Ahmedabad.', { align: 'justify', gap: 10 });
    doc.signatureColumns(
        fp.individual
            ? ['SIGNED AND DELIVERED', 'by the Participant']
            : ['SIGNED, SEALED AND DELIVERED', 'for and on behalf of', party.toUpperCase()],
        fp.individual ? name : '',
        fp.individual
            ? ['Place: Ahmedabad', `Date: ${sigDate}`]
            : ['Name: ______________________', 'Designation: _________________', 'Place: Ahmedabad', `Date: ${sigDate}`],
        ['SIGNED, SEALED AND DELIVERED', 'for and on behalf of', 'CODESPRINT LABS, AHMEDABAD'],
        ORG_SIGNATORY.name,
        ['CodeSprint Labs', 'Place: Ahmedabad', `Date: ${sigDate}`],
    );
    doc.witnesses();

    // ---------- Intern's acknowledgement (not needed when the intern is the party) ----------
    if (!fp.individual) {
        doc.articleHeading('ACKNOWLEDGEMENT BY THE INTERN', 130);
        const who = isCollege
            ? `student${programme ? ` of ${programme}` : ''}${enrolNo ? ` (Enrollment No. ${enrolNo})` : ''}, ${party}`
            : `${e.designation ? `${e.designation}, ` : ''}${party}`;
        doc.text(`I, ${name}, ${who}, have read and understood this MOU, and I agree to abide by its terms, especially the confidentiality and code of conduct provisions.`, { align: 'justify', gap: 30 });
        doc.text('_________________________________', { gap: 2 });
        doc.text(`${name} (Intern)${enrolNo ? `, Enrollment No. ${enrolNo}` : ''}${programme ? `, ${programme}` : ''}`, { size: 10, bold: true, gap: 1 });
        if (contactBits.length) doc.text(contactBits.join('  |  '), { size: 10, gap: 2 });
    }

    return doc.build();
}

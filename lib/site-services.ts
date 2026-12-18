/**
 * The IT services CodeSprint Labs offers to clients.
 * Fixed content (no admin CRUD) — edit this file to change what the website shows.
 * `icon` maps to a lucide icon in components/home/Services.tsx.
 */
export interface SiteService {
    slug: string;
    title: string;
    tagline: string;
    description: string;
    bullets: string[];
    icon: 'globe' | 'cart' | 'code' | 'phone' | 'pen' | 'trend' | 'layers' | 'sparkles' | 'bot' | 'wand';
    /** Rendered as a full-width highlight card. */
    featured?: boolean;
}

export const SITE_SERVICES: SiteService[] = [
    {
        slug: 'website-development',
        title: 'Website Development',
        tagline: 'Fast, modern business websites',
        description:
            'Business websites, landing pages and web applications built to load fast, work on every screen and be easy for you to update.',
        bullets: ['Business & portfolio websites', 'Landing pages that convert', 'Web apps and dashboards', 'Fast, mobile-first and SEO-ready'],
        icon: 'globe',
    },
    {
        slug: 'saas-development',
        title: 'SaaS Product Development',
        tagline: 'From idea to paying customers',
        description:
            'Multi-tenant SaaS platforms with subscriptions, user roles and dashboards — designed, built and scaled for your first thousand customers and beyond.',
        bullets: ['MVP to production-grade SaaS', 'Subscriptions & payment gateways', 'Multi-tenant auth, roles and admin', 'Cloud hosting, scaling and monitoring'],
        icon: 'layers',
    },
    {
        slug: 'generative-ai',
        title: 'Generative AI Solutions',
        tagline: 'Custom AI for any industry',
        description:
            'Custom AI built on your data — chatbots, assistants, content and document generation — for education, healthcare, retail, finance and any other field.',
        bullets: ['AI chatbots & assistants on your data (RAG)', 'Education: AI tutors, quiz & content generation', 'Healthcare: report summaries & patient support', 'LLM integration into existing apps'],
        icon: 'sparkles',
    },
    {
        slug: 'ai-content-generation',
        title: 'AI Image, Video & Audio Generation',
        tagline: 'Brand content, created with AI',
        description:
            'On-brand visuals, video and sound produced with the latest generative AI — product shoots, ad creatives, explainer videos, voice-overs and jingles, at a fraction of the time and cost of a traditional studio.',
        bullets: [
            'AI product photos, posters & social creatives',
            'Logo concepts, brand kits and visual identity',
            'AI video ads, reels and explainer videos',
            'AI avatars and presenter videos',
            'Voice-overs in multiple languages',
            'Brand jingles, background music & sound',
        ],
        icon: 'wand',
        featured: true,
    },
    {
        slug: 'agentic-ai',
        title: 'Agentic AI & Automation',
        tagline: 'AI agents that do the work',
        description:
            'Autonomous AI agents that plan, use tools and complete multi-step tasks — automating workflows across your CRM, email, documents and internal systems.',
        bullets: ['Custom AI agents & multi-agent systems', 'Workflow & business process automation', 'Tool, API and database integrations', 'Human-in-the-loop review and guardrails'],
        icon: 'bot',
    },
    {
        slug: 'shopify-ecommerce',
        title: 'Shopify & E-commerce',
        tagline: 'Online stores that sell',
        description:
            'Shopify stores and custom e-commerce builds — product catalogue, payments, shipping and order management set up end to end.',
        bullets: ['Shopify store setup & theme customisation', 'Payment and shipping integration', 'Product catalogue & inventory', 'Store migration and speed fixes'],
        icon: 'cart',
    },
    {
        slug: 'custom-software',
        title: 'Custom Software & Freelancing',
        tagline: 'Built around how you work',
        description:
            'Freelance and contract development for custom business software, internal tools and APIs — delivered by a team that ships.',
        bullets: ['Internal tools & admin panels', 'REST APIs and integrations', 'Automation of manual work', 'Dedicated developers on contract'],
        icon: 'code',
    },
    {
        slug: 'mobile-apps',
        title: 'Mobile App Development',
        tagline: 'Android & iOS from one codebase',
        description:
            'Cross-platform mobile apps with clean design and a proper release pipeline to the Play Store and App Store.',
        bullets: ['Android & iOS apps', 'API and backend integration', 'Push notifications & analytics', 'Store submission and updates'],
        icon: 'phone',
    },
    {
        slug: 'ui-ux-design',
        title: 'UI/UX Design',
        tagline: 'Interfaces people understand',
        description:
            'Research, wireframes, design systems and clickable prototypes — so what gets built is already proven to work.',
        bullets: ['Wireframes & prototypes', 'Design systems and components', 'Website and app redesigns', 'Usability and accessibility review'],
        icon: 'pen',
    },
    {
        slug: 'digital-marketing-seo',
        title: 'Digital Marketing & SEO',
        tagline: 'Get found by the right people',
        description:
            'Technical SEO, performance tuning and content structure so your site ranks and the traffic you get actually converts.',
        bullets: ['Technical SEO & site audits', 'Core Web Vitals / speed', 'Content and keyword structure', 'Analytics and reporting'],
        icon: 'trend',
    },
];

/** Service names used in the enquiry form dropdown. */
export const SERVICE_OPTIONS = [...SITE_SERVICES.map((s) => s.title), 'Something else'];

export const WHATSAPP_NUMBER = '918160901481';
export const CONTACT_EMAIL = 'contact@codesprintlabs.com';

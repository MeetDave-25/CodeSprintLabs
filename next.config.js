/** @type {import('next').NextConfig} */
const nextConfig = {
    reactStrictMode: true,
    poweredByHeader: false,
    swcMinify: true,

    // Performance optimizations
    compiler: {
        removeConsole: process.env.NODE_ENV === 'production',
    },

    // Optimize package imports
    experimental: {
        optimizePackageImports: ['framer-motion', 'lucide-react', '@react-three/fiber', '@react-three/drei'],
    },

    images: {
        domains: [],
        formats: ['image/avif', 'image/webp'],
    },

    async headers() {
        const securityHeaders = [
            { key: 'X-DNS-Prefetch-Control', value: 'on' },
            { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
            { key: 'X-Content-Type-Options', value: 'nosniff' },
            { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
            { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
            {
                key: 'Strict-Transport-Security',
                value: 'max-age=63072000; includeSubDomains; preload',
            },
            { key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' },
            { key: 'X-Permitted-Cross-Domain-Policies', value: 'none' },
            // Enforced: parts that cannot break the site.
            {
                key: 'Content-Security-Policy',
                value: "object-src 'none'; base-uri 'self'; frame-ancestors 'self'; upgrade-insecure-requests",
            },
            // Report-only (logged in the browser console, not blocked) until Google Tag Manager's
            // tags are confirmed; then move this into the enforced header above.
            {
                key: 'Content-Security-Policy-Report-Only',
                value: [
                    "default-src 'self'",
                    "script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://*.google-analytics.com https://checkout.razorpay.com https://*.razorpay.com",
                    "style-src 'self' 'unsafe-inline'",
                    "img-src 'self' data: blob: https:",
                    "font-src 'self' data:",
                    "connect-src 'self' https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com https://*.razorpay.com",
                    "frame-src 'self' https://www.googletagmanager.com https://*.razorpay.com",
                    "worker-src 'self' blob:",
                    "object-src 'none'",
                    "base-uri 'self'",
                    "frame-ancestors 'self'",
                ].join('; '),
            },
        ];

        return [
            {
                // Push service worker: always revalidate so phones pick up new versions.
                source: '/sw.js',
                headers: [
                    { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
                    { key: 'Service-Worker-Allowed', value: '/' },
                ],
            },
            {
                source: '/_next/static/:path*',
                headers: [
                    { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
                ],
            },
            {
                source: '/(.*)',
                headers: securityHeaders,
            },
        ];
    },

    // Domain canonicalization (www <-> apex) is handled entirely by the host (Vercel).
    // Do NOT add a www<->apex redirect here: if the app and Vercel redirect in opposite
    // directions it causes an infinite loop (ERR_TOO_MANY_REDIRECTS).
    async redirects() {
        return [];
    },

    // Rewrites: local app/api/* routes execute first; unmigrated endpoints proxy cleanly without browser CORS
    async rewrites() {
        const backendUrl = process.env.BACKEND_API_URL || 'https://codesprintlabs.onrender.com';
        return {
            fallback: [
                {
                    source: '/api/:path*',
                    destination: `${backendUrl}/api/:path*`,
                },
            ],
        };
    },

    webpack: (config) => {
        config.externals.push({
            'utf-8-validate': 'commonjs utf-8-validate',
            'bufferutil': 'commonjs bufferutil',
        });
        return config;
    },
};

module.exports = nextConfig;

import type { Metadata, Viewport } from "next";
import { Instrument_Serif, JetBrains_Mono } from "next/font/google";
import localFont from "next/font/local";
import Script from "next/script";
import "./globals.css";
import { AuthProvider } from "@/contexts/AuthContext";
import SmoothScroll from "@/components/SmoothScroll";
import { ChristmasProvider } from '@/components/christmas/Christmas';
import InstallPrompt from '@/components/pwa/InstallPrompt';

const inter = localFont({
    src: './fonts/Inter-Variable-latin.woff2',
    weight: '100 900',
    display: 'swap',
    variable: '--font-inter',
    fallback: ['Segoe UI', 'system-ui', 'sans-serif'],
});

const mono = JetBrains_Mono({
    subsets: ['latin'],
    display: 'swap',
    variable: '--font-mono',
    weight: ['400', '500'],
});

const serif = Instrument_Serif({ subsets: ['latin'], weight: '400', style: ['normal', 'italic'], display: 'swap', variable: '--font-serif' });

const siteUrl = 'https://codesprintlabs.com';

export const metadata: Metadata = {
    metadataBase: new URL(siteUrl),
    title: {
        default: "CodeSprint Labs - Industry-Ready Internships",
        template: "%s · CodeSprint Labs",
    },
    description: "Join CodeSprint Labs for real-world internships, daily coding tasks, and skill development courses. Build your career with hands-on experience.",
    keywords: ["internship", "coding", "programming", "web development", "python", "java", "DSA", "courses", "tech education", "India"],
    authors: [{ name: 'CodeSprint Labs', url: siteUrl }],
    creator: 'CodeSprint Labs',
    publisher: 'CodeSprint Labs',
    openGraph: {
        type: 'website',
        locale: 'en_IN',
        url: siteUrl,
        siteName: 'CodeSprint Labs',
        title: 'CodeSprint Labs – Industry-Ready Internships',
        description: 'Real-world internships, daily coding tasks, mentor reviews and verifiable certificates. Build your tech career with hands-on experience.',
        images: [
            {
                url: '/og-image.png',
                width: 1200,
                height: 630,
                alt: 'CodeSprint Labs – Industry-Ready Internships',
            },
        ],
    },
    twitter: {
        card: 'summary_large_image',
        title: 'CodeSprint Labs – Industry-Ready Internships',
        description: 'Real-world internships, daily coding tasks, mentor reviews and verifiable certificates.',
        images: ['/og-image.png'],
    },
    robots: {
        index: true,
        follow: true,
        googleBot: { index: true, follow: true },
    },
    // Installable app (needed for phone notifications on iPhone: Add to Home Screen).
    manifest: '/manifest.webmanifest',
    icons: {
        icon: [{ url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
        apple: [{ url: '/icons/apple-touch-icon.png', sizes: '180x180' }],
    },
    appleWebApp: { capable: true, title: 'CodeSprint', statusBarStyle: 'black-translucent' },
};

export const viewport: Viewport = {
    width: 'device-width',
    initialScale: 1,
    // App-like on phones: the page keeps one size (no pinch or double-tap zoom, no zoom on input focus).
    minimumScale: 1,
    maximumScale: 1,
    userScalable: false,
    viewportFit: 'cover',
    themeColor: '#0b0d0a',
    colorScheme: 'dark',
};

const GTM_ID = 'GTM-P6MMB4TH';

export default function RootLayout({
    children,
}: Readonly<{
    children: React.ReactNode;
}>) {
    return (
        <html lang="en" suppressHydrationWarning className={`${inter.variable} ${mono.variable} ${serif.variable}`}>
            <head>
                {/* Google Tag Manager */}
                <Script id="gtm-script" strategy="afterInteractive">
                    {`(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
})(window,document,'script','dataLayer','${GTM_ID}');`}
                </Script>
                {/* Keep Chrome's install event if it fires before the app has loaded (PWA install button). */}
                <Script id="pwa-install-capture" strategy="beforeInteractive">
                    {`window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.__cslInstallEvent=e;});`}
                </Script>
            </head>
            <body className={`${inter.className} antialiased`}>
                {/* GTM noscript fallback */}
                <noscript>
                    <iframe
                        src={`https://www.googletagmanager.com/ns.html?id=${GTM_ID}`}
                        height="0"
                        width="0"
                        style={{ display: 'none', visibility: 'hidden' }}
                    />
                </noscript>
                <SmoothScroll />
                <AuthProvider>
                    <ChristmasProvider>{children}</ChristmasProvider>
                </AuthProvider>
                <InstallPrompt />
            </body>
        </html>
    );
}

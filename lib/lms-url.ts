/** Address of the LMS, without a trailing slash. Safe to use in the browser. */
export const LMS_URL = (process.env.NEXT_PUBLIC_LMS_URL || 'https://codesprintlabs-lms-liard.vercel.app').replace(/\/+$/, '');

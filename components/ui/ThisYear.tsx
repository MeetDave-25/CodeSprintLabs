'use client';

import { useEffect, useState } from 'react';

/** The current year. Set in the browser, so pages built last year stay correct and don't mismatch. */
export default function ThisYear() {
    const [year, setYear] = useState(2027);
    useEffect(() => setYear(new Date().getFullYear()), []);
    return <>{year}</>;
}

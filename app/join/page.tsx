import type { Metadata } from 'next';
import { Suspense } from 'react';
import Join from '../../components/Join.tsx';

export const metadata: Metadata = { title: 'Join a Game' };
export default function Page() { return <Suspense><Join /></Suspense>; }

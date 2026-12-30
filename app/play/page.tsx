import { Suspense } from 'react';
import type { Metadata } from 'next';
import Play from '../../components/Play.tsx';

export const metadata: Metadata = { title: 'Play' };
export default function Page() { return <Suspense><Play /></Suspense>; }

import { Suspense } from 'react';
import type { Metadata } from 'next';
import Editor from '../../components/Editor.tsx';

export const metadata: Metadata = { title: 'Quiz Editor' };
export default function Page() { return <Suspense><Editor /></Suspense>; }

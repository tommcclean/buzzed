import type { Metadata } from 'next';
import Library from '../../components/Library.tsx';

export const metadata: Metadata = { title: 'Pick a Quiz' };
export default function Page() { return <Library />; }

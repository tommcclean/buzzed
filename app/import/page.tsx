import type { Metadata } from 'next';
import Import from '../../components/Import.tsx';

export const metadata: Metadata = { title: 'Import a CSV' };
export default function Page() { return <Import />; }

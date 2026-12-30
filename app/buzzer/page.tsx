import type { Metadata } from 'next';
import Buzzer from '../../components/Buzzer.tsx';

export const metadata: Metadata = { title: 'My Buzzer' };
export default function Page() { return <Buzzer />; }

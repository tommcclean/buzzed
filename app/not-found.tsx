import Link from 'next/link';
export default function NotFound() {
  return <main className="page mid"><h1 className="s big">Wrong Answer</h1><p>There&rsquo;s nothing at this address.</p><Link className="b red" href="/">Back to Buzzed</Link></main>;
}

import Link from 'next/link';

const mats = [
  { href: '/quizzes/', a: 'Build', b: 'a Quiz', bg: '#f2b632', ink: '#0b2a20', rim: '#fff', size: 44 },
  { href: '/quizzes/', a: 'Host', b: 'a Quiz', bg: '#d6303a', ink: '#fff', rim: '#fff', size: 52 },
  { href: '/buzzer/', a: 'Get My', b: 'Buzzer', bg: '#fff', ink: '#0f3d2e', rim: '#cfe6d6', size: 42 },
];

export default function Home() {
  return <main className="home"><div className="wood" />
    <div className="hh"><h1 className="s">Buzzed</h1><p>Host on the big screen. Buzz from your phone.</p></div>
    <div className="mats">{mats.map((m, i) =>
      <Link key={m.a} href={m.href} aria-label={`${m.a} ${m.b}`} style={{ animationDelay: `${i * .4}s` }}>
        <svg viewBox="0 0 300 300" aria-hidden="true"><circle cx="154" cy="158" r="142" fill="#07251b" /><circle cx="150" cy="150" r="142" fill={m.rim} /><circle cx="150" cy="150" r="128" fill={m.bg} />
          <circle cx="150" cy="150" r="116" fill="none" stroke={m.ink} strokeWidth="3" />
          <g textAnchor="middle" fontSize={m.size} fill={m.ink}><text x="150" y="146">{m.a}</text><text x="150" y={146 + m.size * 1.05}>{m.b}</text></g></svg>
      </Link>)}</div>
  </main>;
}

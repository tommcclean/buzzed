'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Problem, peek, signIn } from '../lib/online.ts';
import { useReady, useStored, write } from '../lib/store.ts';
import { Profile } from './Profile.tsx';
import { Avatar } from './ui.tsx';

const mats = [
  { href: '/quizzes/', a: 'Host', b: 'a Quiz', bg: '#d6303a', ink: '#fff', rim: '#fff', size: 52 },
  { href: '/join/', a: 'Join', b: 'a Game', bg: '#f2b632', ink: '#0b2a20', rim: '#fff', size: 48 },
  { href: '/buzzer/', a: 'Just a', b: 'Buzzer', bg: '#fff', ink: '#0f3d2e', rim: '#cfe6d6', size: 42 },
];

export default function Home() {
  const ready = useReady(), [me] = useStored('buzzer'), [edit, setEdit] = useState(false);
  if (edit) return <main><Profile title="Your Profile" button="Done" done={() => setEdit(false)} /></main>;
  return <main className="home"><div className="wood" />
    {ready && me.name.trim() && <button className="you" aria-label={`Your profile, ${me.name}`} onClick={() => setEdit(true)}><Avatar player={me} /><b>{me.name}</b></button>}
    <div className="hh"><h1 className="s">Buzzed</h1><p>Host on the big screen. Buzz from your phone.</p></div>
    <Unfinished />
    <div className="mats">{mats.map((m, i) =>
      <Link key={m.a} href={m.href} aria-label={`${m.a} ${m.b}`} style={{ animationDelay: `${i * .4}s` }}>
        <svg viewBox="0 0 300 300" aria-hidden="true"><circle cx="154" cy="158" r="142" fill="#07251b" /><circle cx="150" cy="150" r="142" fill={m.rim} /><circle cx="150" cy="150" r="128" fill={m.bg} />
          <circle cx="150" cy="150" r="116" fill="none" stroke={m.ink} strokeWidth="3" />
          <g textAnchor="middle" fontSize={m.size} fill={m.ink}><text x="150" y="146">{m.a}</text><text x="150" y={146 + m.size * 1.05}>{m.b}</text></g></svg>
      </Link>)}</div>
  </main>;
}

/** The way back into a game this browser was in, for anyone who closed the tab. */
function Unfinished() {
  const ready = useReady(), [seat] = useStored('seat'), [room] = useStored('room'), [saved] = useStored('game'), [open, setOpen] = useState<string[]>([]);
  useEffect(() => {
    let gone = false;
    void (async () => {
      if ((!seat && !room) || !await signIn()) return;
      for (const [key, code] of [['seat', seat], ['room', room?.code]] as const) {
        if (!code) continue;
        const on = await peek(code).then(r => !r.over && (key === 'seat' ? !!r.you : r.host), e => { if ((e as Problem).status === 404) write(key, null); return (e as Problem).status !== 404; });
        if (on && !gone) setOpen(o => [...new Set([...o, code])]);
      }
    })();
    return () => { gone = true; };
  }, [seat, room]);
  if (!ready) return null;
  const [href, what, title] = room && open.includes(room.code) ? [`/play/?room=${room.code}`, 'Back to Hosting', room.title] : seat && open.includes(seat) ? [`/join/?code=${seat}`, 'Back to Your Game', seat]
    : saved && saved.game.phase !== 'over' ? ['/play/?resume=1', 'Carry On', saved.quiz.title] : [];
  return href ? <Link className="b gold backin" href={href}><span className="s">{what}</span><span>{title}</span></Link> : null;
}

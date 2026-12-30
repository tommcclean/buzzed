'use client';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useReady, useStored } from '../lib/store.ts';
import { useServer } from '../lib/online.ts';
import { play, wake } from '../lib/sounds.ts';
import { Avatar } from './Face.tsx';
import { Bell } from './Bell.tsx';
import { Profile } from './Profile.tsx';

export const TOUR = 'buzzed:tour';
const CARDS = [
  { h: 'It\u2019s Quiz Night', p: 'Pick one of the ready-made quizzes or write your own. Then put it on the big screen.' },
  { h: 'Phones Are the Buzzers', p: 'Everyone gets a buzzer with their own noise. Go on, hit the bell.' },
  { h: 'Quick or Frozen', p: 'First to buzz gets a countdown to answer. Get it wrong and you\u2019re frozen out until the next question.' },
  { h: 'Together or Apart', p: 'In the same room, just shout your answers. Playing online, share a code and everyone answers on their own screen.' },
];

/** The first visit: a short tour, then who you are. Join and Buzzer ask for a profile themselves, so nobody in a hurry sees the tour. */
export function Welcome() {
  const ready = useReady(), path = usePathname(), [toured, setToured] = useStored('toured'), [me] = useStored('buzzer');
  const server = useServer();
  const [again, setAgain] = useState(false), [card, setCard] = useState(0), [hits, setHits] = useState(0), [naming, setNaming] = useState(false), ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const f = () => { setCard(0); setAgain(true); }; addEventListener(TOUR, f); return () => removeEventListener(TOUR, f); }, []);
  const known = !!me.name.trim(), home = !/^\/(join|buzzer)\b/.test(path);
  // Once somebody starts typing a name they are "known", so the profile stays up until they say they are done.
  useEffect(() => { if (ready && home && !known) setNaming(true); }, [ready, home, known]);
  const touring = ready && (again || (home && !toured && (path === '/' || path === '/quizzes/'))), profile = ready && home && naming && !touring, show = touring || profile;
  useEffect(() => { const d = ref.current; if (show && d && !d.open) { d.showModal(); d.querySelector<HTMLElement>('.tcard .red')?.focus({ focusVisible: false } as FocusOptions); } }, [show]);
  if (!show) return null;
  const finish = () => { setToured(true); setAgain(false); };
  const c = CARDS[card], last = card === CARDS.length - 1;
  return <dialog ref={ref} className="wel" aria-label={touring ? 'Welcome to Buzzed' : 'Your profile'} onCancel={e => { e.preventDefault(); if (touring) finish(); }}>
    {touring ? <div className="tour" data-card={card}>
      <div className="stage" key={card}>
        {card === 0 && <div className="t0" aria-hidden="true"><i style={{ background: '#d6303a' }}>Sport</i><i style={{ background: '#6a3d9a' }}>Music</i><i style={{ background: '#1d5fa8' }}>Film</i><i style={{ background: '#f2b632', color: '#0b2a20' }}>History</i></div>}
        {card === 1 && <button className="t1" aria-label="Try the buzzer" onPointerDown={() => { setHits(hits + 1); void wake().then(() => play('Honk')); }} onClick={e => { if (!e.detail) { setHits(hits + 1); void play('Honk'); } }}><Bell hits={hits} /></button>}
        {card === 2 && <div className="t2" aria-hidden="true"><span className="seat on"><Avatar player={{ name: 'Priya', avatar: 0 }} /><b>Priya</b><em className="s">7</em></span><span className="seat ice"><Avatar player={{ name: 'Sam', avatar: 9 }} frozen /><b>Sam</b><em>Frozen out</em></span></div>}
        {card === 3 && <div className="t3" aria-hidden="true"><span className="code s">BZZ42</span><div>{[4, 7, 2, 10].map((n, i) => <Avatar key={n} player={{ name: '', avatar: n }} status={i === 3 ? 'away' : 'here'} />)}</div></div>}
      </div>
      <div className="tcard"><div aria-live="polite"><h1 className="s">{c.h}</h1><p>{card === 0 && server?.ai ? 'Pick a ready-made quiz, write your own, or have AI write one. Then put it on the big screen.' : c.p}</p></div>
        <div className="dots" aria-hidden="true">{CARDS.map((_, i) => <i key={i} className={i === card ? 'on' : ''} />)}</div>
        <div className="bar">{!last && <button className="b soft" onClick={finish}>Skip Tour</button>}<button className="b red g" onClick={() => (last ? finish() : setCard(card + 1))}>{last ? (known ? 'Let\u2019s Play' : 'Make My Profile') : 'Next'}</button></div></div>
    </div> : <Profile title="Who Are You?" note={'This is how you\u2019ll look in games. This browser remembers it.'} button={'Let\u2019s Go'} done={() => setNaming(false)} />}
  </dialog>;
}

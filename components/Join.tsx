'use client';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CODE_LENGTH, tidyCode } from '../lib/room.ts';
import { TYPES, toNumber } from '../lib/quiz.ts';
import { lastOne } from '../lib/game.ts';
import { Problem, api, peek, signIn, useLeft, useRoom, type Ended, type Peek, type RoomState } from '../lib/online.ts';
import { read, write, useQuery, useReady, useStored } from '../lib/store.ts';
import { useWakeLock } from '../lib/hooks.ts';
import { OWN, play, wake } from '../lib/sounds.ts';
import { BuzzButton } from './Buzzer.tsx';
import { Results } from './Board.tsx';
import { STATUS, statusOf, useNow } from './Face.tsx';
import { Profile } from './Profile.tsx';
import { Avatar } from './ui.tsx';

/** Joins with this browser's profile. Joining again just updates it. */
async function join(code: string) {
  if (!await signIn()) throw new Error('Online games aren\u2019t available right now.');
  const { name, avatar, sound, pitch, photo } = read('buzzer');
  await api(`rooms/${code}/join`, 'POST', { name, avatar, sound, pitch, photo: !!photo });
  if (photo) await api(`rooms/${code}/photo`, 'PUT', new Blob([Uint8Array.from(atob(photo.slice(photo.indexOf(',') + 1)), c => c.charCodeAt(0))], { type: 'image/jpeg' })).catch(() => { /* the drawn face shows instead */ });
}

export default function Join() {
  const link = useQuery('code'), ready = useReady(), [code, setCode] = useState<string | null>(null), [step, setStep] = useState<'code' | 'look' | 'who' | 'which' | 'in'>('code'), [room, setRoom] = useState<Peek | null>(null), [goes, setGoes] = useState(0), [typed, setTyped] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { const c = tidyCode(link ?? ''); if (ready && c.length === CODE_LENGTH) { if (read('seat') === c) { setCode(c); setStep('in'); } else void arrive(c); } }, [link, ready]); // eslint-disable-line react-hooks/exhaustive-deps
  // A new go each time, so a screen that had ended starts afresh.
  const sit = (c: string) => { write('seat', c); setCode(c); setGoes(n => n + 1); setStep('in'); history.replaceState(null, '', `/join/?code=${c}`); };
  /** Straight back in if this browser is already playing. Otherwise a new player before it starts, or somebody coming back after. */
  const arrive = async (c: string) => {
    setCode(c); setError(''); setStep('look');
    try {
      if (!await signIn()) throw new Problem('Online games aren\u2019t available right now.');
      const r = await peek(c);
      setRoom(r);
      if (r.you) { if (r.left) await api(`rooms/${c}/join`, 'POST', { seat: r.you }); sit(c); }
      else if (!r.started) setStep('who');
      else if (r.over || !r.seats.length) throw new Problem(r.over ? 'That game has finished.' : 'That game has already started, and everyone in it is still playing.');
      else setStep('which');
    } catch (e) { if ((e as Problem).status === 404 && read('seat') === c) write('seat', null); setTyped(c); setError((e as Error).message); setStep('code'); }
  };
  const reclaim = async (s: Peek['seats'][number]) => {
    if (!code || busy) return;
    setBusy(true); setError('');
    try {
      await api(`rooms/${code}/join`, 'POST', { seat: s.id });
      if (!read('buzzer').name.trim()) write('buzzer', { ...read('buzzer'), name: s.name, avatar: s.avatar, pitch: s.pitch, sound: s.sound === OWN ? 'Bell' : s.sound });
      sit(code);
    } catch (e) { await arrive(code); setError((e as Error).message); } finally { setBusy(false); }
  };
  const enter = async (c: string) => {
    setBusy(true); setError('');
    try { await join(c); sit(c); } catch (e) { setError((e as Error).message); if (/no game/i.test((e as Error).message)) setStep('code'); } finally { setBusy(false); }
  };
  const seat = ready ? read('seat') : null;
  if (!ready) return <main className="page" />;
  if (step === 'in' && code) return <Seat key={code + goes} code={code} change={() => setStep('who')} again={() => void arrive(code)} />;
  if (step === 'look') return <main className="page mid"><h1 className="s big">Finding Your Seat</h1></main>;
  if (step === 'which' && room) return <main className="page mid which"><h1 className="s big">Which One Are You?</h1><p>{room.title} has already started. Tap your name to carry on with your score.</p>
    <ul>{room.seats.map((s, i) => <li key={s.id} style={{ animationDelay: `${i * .06}s` }}><button disabled={busy} onClick={() => void reclaim(s)}><Avatar player={{ ...s, photo: s.photo && `/api/photos/${s.photo}` }} /><span className="s">{s.name}</span></button></li>)}</ul>
    {error && <p className="fixme" role="alert">{error}</p>}<div className="bar mid"><button className="b line" onClick={() => void arrive(code!)}>I&rsquo;m Not Listed. Look Again</button><Link className="b line" href="/">Home</Link></div></main>;
  if (step === 'who' && code) return <main><Profile title={`Join Game ${code}`} note="Pick how you look and sound. This browser remembers it." button={busy ? 'Joining' : 'Join the Game'} done={() => { if (!busy) void enter(code); }}
    extra={error && <p className="fixme" role="alert">{error}</p>} /></main>;
  return <main className="page mid join"><h1 className="s big">Join a Game</h1><p>The code is on the host&rsquo;s screen.</p>
    <form onSubmit={e => { e.preventDefault(); if (typed.length === CODE_LENGTH) void arrive(typed); }}><input className="f s codein" aria-label="Game code" value={typed} autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false} placeholder="BZZ42" onChange={e => setTyped(tidyCode(e.target.value))} />
      <button className="b red" disabled={typed.length !== CODE_LENGTH}>Next</button></form>
    {seat && <button className="b gold" onClick={() => { setCode(seat); setStep('in'); }}>Back to Game {seat}</button>}
    {error && <p className="fixme" role="alert">{error}</p>}<Link className="b line" href="/">Home</Link></main>;
}

const OVER: Record<Ended, [string, string]> = {
  gone: ['That\u2019s All, Folks', 'The host has closed this game.'], removed: ['You\u2019re Out', 'You\u2019ve left this game.'],
  elsewhere: ['Open Somewhere Else', 'You\u2019re playing this in another tab.'], join: ['Not in This Game', 'Join again to play.'],
};

function Seat({ code, change, again }: { code: string; change: () => void; again: () => void }) {
  const { state, live, ended, send, ahead } = useRoom(code, 'player'), left = useLeft(state?.timer ?? null, ahead), now = useNow() + ahead.current, [me] = useStored('buzzer');
  useWakeLock(true);
  useEffect(() => { if (ended === 'gone' || ended === 'removed') write('seat', null); }, [ended]);
  // This browser isn't in the game any more, so find out how to get back in.
  useEffect(() => { if (ended === 'join') again(); }, [ended]); // eslint-disable-line react-hooks/exhaustive-deps
  const mine = state?.players.find(p => p.id === state.you), g = state?.game?.g;
  // A little fanfare when it is your turn, and the result when it is yours.
  const was = useRef<{ who: string | null; phase: string } | null>(null);
  useEffect(() => {
    if (!g || !state) return;
    const w = was.current; was.current = { who: g.who, phase: g.phase };
    if (w && w.phase === 'open' && g.phase === 'done' && state.game?.view?.winners.includes(state.you)) void play('right');
    else if (w && w.who === state.you && g.who !== state.you) void play('wrong');
  }, [g?.who, g?.phase]); // eslint-disable-line react-hooks/exhaustive-deps
  if (ended) return <main className="page mid"><h1 className="s big">{OVER[ended][0]}</h1><p>{OVER[ended][1]}</p><div className="bar">{ended !== 'gone' && <button className="b red" onClick={again}>Join Again</button>}<Link className="b line" href="/">Home</Link></div></main>;
  if (!state || !mine) return <main className="page mid"><h1 className="s big">Finding Your Seat</h1></main>;
  const lost = !live && <p className="lost" role="status">Reconnecting</p>;
  const crowd = <ul className="crowd">{state.players.map(p => <li key={p.id} className={(p.id === state.you ? 'me' : '') + (g?.who === p.id ? ' up' : '') + (g?.out.includes(p.id) && g.phase === 'open' ? ' iced' : '')}><Avatar player={p} status={statusOf(p, now)} /><b>{p.name}</b>
    <small>{g ? g.scores[p.id] : statusOf(p, now) !== 'here' ? STATUS[statusOf(p, now)] : p.ready ? 'Ready' : 'Not ready'}</small></li>)}</ul>;

  if (state.phase === 'lobby') return <main className="seatl">{lost}<p className="g">Game {state.code}</p><h1 className="s">{state.title}</h1>
    <div className={'mug' + (mine.ready ? ' ok' : '')}><Avatar player={mine} status={statusOf(mine, now)} /><p className="s">{mine.name}</p></div>
    <button className={'b big-b ' + (mine.ready ? 'gold' : 'red')} aria-pressed={mine.ready} onClick={() => { void wake().then(() => { if (!mine.ready) void play(me.sound, me.pitch, me.recording); }); send({ t: 'ready', on: !mine.ready }); }}>{mine.ready ? 'You\u2019re Ready' : 'I\u2019m Ready'}</button>
    <p>{mine.ready ? 'The host starts the quiz once everyone is ready.' : 'Volume up, silent mode off.'}</p>{crowd}
    <div className="bar mid"><button className="b line" onClick={change}>Change My Look</button><button className="b line" onClick={() => send({ t: 'leave' })}>Leave</button></div></main>;
  if (g?.phase === 'over') return <><Results scores={g.scores} players={state.players}><p>Thanks for playing!</p><Link className="b gold" href="/">Home</Link></Results>{lost}</>;
  return <Phone key={g?.k} live={live} state={state} left={left} send={send} crowd={crowd} lost={lost} />;
}

/** One question on a player's own screen. */
function Phone({ live, state, left, send, crowd, lost }: { live: boolean; state: RoomState; left: number; send: (m: Record<string, unknown>) => boolean; crowd: React.ReactNode; lost: React.ReactNode }) {
  const { view: q, g } = state.game!, me = state.you, [buzzer] = useStored('buzzer'), [text, setText] = useState(''), [sent, setSent] = useState<number | null>(null), [asked, setAsked] = useState(false);
  const what = state.timer?.what, name = (id: string | null) => state.players.find(p => p.id === id)?.name ?? '';
  useEffect(() => { if (g.who !== me) { setAsked(false); setText(''); } }, [g.who, me]);
  // Shown straight away on this phone; if somebody else was quicker the next update puts it right.
  useEffect(() => { if (asked) { const t = setTimeout(() => setAsked(false), 1500); return () => clearTimeout(t); } }, [asked]);
  const pos = useMemo(() => [...state.players].sort((a, b) => g.scores[b.id] - g.scores[a.id]).findIndex(p => g.scores[p.id] === g.scores[me]) + 1, [state.players, g.scores, me]);
  if (!q) return null;
  if (g.phase === 'intro') return <main className="intro" style={{ background: q.colour }}>{lost}<div className="disc gold"><div className="s n1">{g.k + 1}</div><div className="n2">of {q.total}</div></div><h1 className="s">{q.category}</h1><p>Get your finger ready.</p></main>;
  const done = g.phase === 'done', mine = g.who === me, out = g.out.includes(me), closest = q.type === 'closest', order = q.type === 'order', typed = q.type === 'open' || q.type === 'clues', won = q.winners.includes(me);
  const opts = order && q.order ? q.order : q.options, num = /^\s*-?[\d,.\s]+$/.test(text) && Number.isFinite(toNumber(text)) ? toNumber(text) : null, guessed = me in g.guesses;
  const say = done ? (won ? `You got it! +${q.points}` : q.winners.length ? `${q.winners.map(name).join(' and ')} got it` : 'Nobody got it')
    : mine ? (g.picked || g.said ? (g.said && what !== 'judge' ? 'The host is deciding' : 'Let\u2019s see') : lastOne(g) ? 'Only you left' : 'Your turn') : out ? 'You\u2019re frozen out' : g.who ? `${name(g.who)} is answering` : g.paused || state.held ? 'Paused' : closest ? (guessed ? 'Your guess is in' : 'Have a guess') : 'Buzz if you know it';
  const clock = what === 'late' || what === 'clock' || what === 'next' ? left : null;
  return <main className={'ph1' + (mine && !done ? ' mine' : out && !done ? ' outd' : won ? ' won' : '')} style={{ background: q.colour }}>{lost}
    <div className="phh"><span>{q.category}, {g.k + 1} of {q.total}</span><span>{q.points} points</span></div>
    <div className="phq">{q.clues ? <><p className="qk">{TYPES[q.type]}</p><ol className="clues s">{q.clues.map((c, i) => <li key={i}>{c}</li>)}</ol></> : <><p className="qk">{TYPES[q.type]}</p><h1 className="s">{q.text}</h1></>}
      {q.right !== null && !opts.length && <p className="s ans">{q.right}</p>}</div>
    {opts.length > 0 && <div className="pho">{opts.map((o, i) => {
      const seq = g.sequence.indexOf(o), chosen = g.picked === o || (order && seq >= 0), right = done && (order || o === q.right), bad = g.bad.includes(o);
      return <button key={o} className={'opt' + (right ? ' right' : chosen ? ' chosen' : '') + (bad ? ' bad' : done && !right ? ' dim' : '')} disabled={!mine || done || bad || !!g.picked} aria-pressed={chosen} onClick={() => send({ t: 'pick', option: o, k: g.k })}>{order && <span className="num">{done ? i + 1 : seq >= 0 ? seq + 1 : ''}</span>}<span>{o}</span></button>;
    })}</div>}
    <div className="phs" role="status"><span className="g">{say}</span>{clock !== null && <b className={'s' + (clock <= 3 && what !== 'next' ? ' soon' : '')}>{clock}</b>}</div>
    <div className="pha">
      {closest && !done ? <form onSubmit={e => { e.preventDefault(); if (num !== null && send({ t: 'guess', value: num, k: g.k })) { setSent(num); setText(''); (document.activeElement as HTMLElement | null)?.blur(); } }}><input className="f guess" inputMode="decimal" autoComplete="off" aria-label="Your guess" placeholder={sent !== null ? `You said ${sent}` : 'A number'} maxLength={15} value={text} onChange={e => setText(e.target.value)} /><button className="b gold" disabled={num === null}>{guessed ? 'Change My Guess' : 'Lock It In'}</button></form>
        : mine && typed && !done ? (g.said ? <p className="s ans">{g.said}</p> : <form onSubmit={e => { e.preventDefault(); if (text.trim()) send({ t: 'said', text, k: g.k }); }}><input className="f guess" autoFocus autoComplete="off" autoCorrect="off" aria-label="Your answer" placeholder="Your answer" maxLength={60} value={text} onChange={e => setText(e.target.value)} /><button className="b gold" disabled={!text.trim()}>Answer</button></form>)
          : mine && !done ? <p className="s nudge">{order ? 'Tap them in order' : 'Tap your answer'}</p>
            : done ? <div className={'disc ' + (won ? 'gold' : 'black')}><div className="s n1">{pos}<sup>{pos === 1 ? 'st' : pos === 2 ? 'nd' : pos === 3 ? 'rd' : 'th'}</sup></div><div className="n2">{g.scores[me]} points</div></div>
              : <BuzzButton me={buzzer} off={out || !!g.who || g.shown || asked || !!state.held || !live} pressed={() => { setAsked(true); send({ t: 'buzz', k: g.k }); }} over={out ? <span className="cool cold-out" aria-hidden="true"><b className="s">Frozen Out</b><span>Back in for the next question</span></span> : undefined} />}
      {mine && !done && lastOne(g) && !g.picked && !g.said && <button className="b line pass" onClick={() => send({ t: 'pass', k: g.k })}>Pass</button>}
    </div>{crowd}</main>;
}

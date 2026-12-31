'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { lastOne, standings, type Action } from '../lib/game.ts';
import { TYPES, toNumber } from '../lib/quiz.ts';
import type { Shown, View } from '../lib/look.ts';
import { useStored } from '../lib/store.ts';
import { useFit } from '../lib/hooks.ts';
import { play as sound, wake } from '../lib/sounds.ts';
import { statusOf, useNow } from './Face.tsx';
import { MusicSettings, useMusic } from './Music.tsx';
import { Avatar, Confetti, Modal, widest } from './ui.tsx';

export const TICKS = 5;
export type Seated = { id: string; name: string; colour: string; photo?: string | null; avatar?: number; since?: number | null; left?: boolean };

/** Sounds follow what changed on screen, so undo and refresh stay silent. */
export function useGameSounds(g: Shown | null, left: number, ticking: boolean, thinking: number | null, quiet: boolean) {
  const before = useRef({ g, left, thinking });
  useEffect(() => {
    const was = before.current;
    before.current = { g, left, thinking };
    if (quiet || !g || !was.g || was.g.k !== g.k || (g.steps < was.g.steps && g.phase !== 'done')) return;
    if (g.phase === 'done' && was.g.phase === 'open') void sound(g.winner ? 'right' : 'wrong');
    else if (g.out.length > was.g.out.length) void sound('wrong');
    else if (ticking && left < was.left && left > 0 && left <= TICKS) void sound('tick');
    else if (thinking !== null && was.thinking !== null && thinking < was.thinking && thinking > 0 && thinking <= 3) void sound('tick');
  }, [g, left, ticking, thinking, quiet]);
}

/** The big screen, for games in one room and games online. It only draws: whoever uses it keeps the game and the clocks. */
export function Board({ q, g, players, act, left, ticking, thinking, nextIn, menu, setMenu, paused, setPaused, menuEnd, menuTop, online = false, ahead = 0 }: {
  q: View | null; g: Shown; players: Seated[]; act: (a: Action) => void; left: number; ticking: boolean; thinking: number | null; nextIn: number | null;
  menu: boolean; setMenu: (on: boolean) => void; /** Every clock is stopped, including the one that moves on. */ paused: boolean; setPaused: (on: boolean) => void; menuEnd: ReactNode; menuTop?: ReactNode; online?: boolean; ahead?: number;
}) {
  const [quiet, setQuiet] = useStored('quiet'), [guesser, setGuesser] = useState<Seated | null>(null), now = useNow() + ahead;
  const name = (id: string | null) => players.find(p => p.id === id)?.name ?? '';
  const main = useFit<HTMLDivElement>([g]), side = useFit<HTMLDivElement>([g]);
  // Quieter while somebody answers, and silent while paused. The menu keeps it playing, to choose by ear.
  useMusic(q?.category ?? null, paused && !menu, !!g.who && g.phase === 'open');
  if (!q) return null;
  const { colour } = q;
  if (g.phase === 'intro') return <main className="intro" style={{ background: colour }} onClick={() => { void wake(); act({ do: 'go' }); }}>
    <div className="disc gold"><div className="s n1">{g.k + 1}</div><div className="n2">of {q.total}</div></div><h1 className="s">{q.category}</h1><p>{q.inCategory} {q.inCategory === 1 ? 'question' : 'questions'}. Buzzers ready.</p></main>;

  const opts = q.options, done = g.phase === 'done', live = !!g.who, order = q.type === 'order', closest = q.type === 'closest', aloud = !opts.length;
  const shownOpts = order && q.order ? q.order : opts, active = players.find(p => p.id === (g.winner ?? g.who));
  const guessed = Object.keys(g.guesses).length;
  const { clues } = q, judge = aloud && live && (!online || !!g.said || !!g.shown);
  const ctl: [string, Action] = done ? [g.k + 1 >= q.total ? 'See the Scores' : 'Next Question', { do: 'next' }] : lastOne(g) ? ['Pass', { do: 'pass' }] : live ? ['Undo Buzz', { do: 'unbuzz' }] : [closest ? 'Skip' : 'Everyone Passes', { do: 'pass' }];

  return <main className="q" style={{ background: colour }}>
    <div className="qm" ref={main}>
      <div className="qh"><span className="g">{q.category}<span className="qn">, {g.k + 1} of {q.total}</span></span>
        <button className={'b hold ' + (paused ? 'gold' : 'line')} aria-label={paused ? 'Resume the quiz' : 'Pause the quiz'} onClick={() => setPaused(!paused)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={paused ? 'M7 4l13 8-13 8z' : 'M6 4h4v16H6zM14 4h4v16h-4z'} /></svg>{paused && <span>Resume</span>}</button>
        <button className="b line" onClick={() => setMenu(true)}>Menu</button><button className={'b ' + (done ? 'red' : 'line')} disabled={!!g.picked} onClick={() => { void wake(); act(ctl[1]); }}>{ctl[0]}</button><span className="b gold pts">{q.points} points</span></div>
      <div className="qb">
        {clues ? <><h1 className="qk">{done ? 'The answer' : 'Who or what am I?'}</h1><ol className="clues s">{clues.map((c, i) => <li key={i}>{c}</li>)}</ol></>
          : <><p className="qk">{TYPES[q.type]}</p><h1 className="s qt">{q.text}</h1></>}
        <div className="qa"><div className="opts" data-n={shownOpts.length}>
          {shownOpts.map((o, i) => {
            const seq = g.sequence.indexOf(o), chosen = g.picked === o || (order && seq >= 0), right = done && (order || o === q.right), bad = g.bad.includes(o);
            return <button key={o} className={'opt' + (right ? ' right' : chosen ? ' chosen' : '') + (bad ? ' bad' : done && !right ? ' dim' : '')} disabled={done || !live || bad || (!!g.picked)} aria-pressed={chosen} onClick={() => act({ do: 'pick', option: o })}>
              {order && <span className="num">{done ? i + 1 : seq >= 0 ? seq + 1 : ''}</span>}<span>{o}</span></button>;
          })}
          {aloud && !g.shown && !live && <p className="say">{closest ? (online ? 'Put your guess in on your phone.' : 'Tap each player and put in their guess. Then show the answer.') : online ? 'Buzz, then type your answer.' : 'Buzz, then say your answer out loud.'}</p>}
          {aloud && g.shown && <div className="s ans">{q.right}</div>}
          {g.said && <div className="s ans said">{g.said}</div>}
          {judge && <div className="jd"><button className="gold" onClick={() => act({ do: 'say', right: true })}>Right</button><button className="red" onClick={() => act({ do: 'say', right: false })}>Wrong</button></div>}
          {!done && (clues || (aloud && (live || closest))) && <div className="bar more">{clues && (!live || lastOne(g)) && q.moreClues && <button className="b wht" onClick={() => act({ do: 'clue' })}>Next Clue</button>}
            {!g.shown && (live || closest) && <button className={'b ' + (closest ? 'wht' : 'line')} disabled={closest && !guessed} onClick={() => act({ do: 'show' })}>Show Answer</button>}</div>}
        </div>
          {g.winner ? <div key="won" className="disc gold"><div className="s n1">+{q.points}</div><div className="n2">{closest && guessed ? `${q.winners.map(name).join(' and ')} ${guessed > 1 ? 'closest' : 'got it'}!` : `${name(g.winner)} got it!`}</div>{paused ? <div className="n2 nxt">Paused</div> : nextIn !== null && <div className="n2 nxt">Next in {nextIn}</div>}</div>
            : done ? <div key="lost" className="disc black"><div className="s n3">{q.seconds && !g.left ? <>Time&rsquo;s<br />up</> : <>Nobody<br />got it</>}</div></div>
              : active ? <div key={active.id} className={'disc red' + (thinking !== null ? ' clock' : '')}><Avatar player={active} /><div className="s n4" style={widest(active.name)}>{active.name}</div>{thinking !== null ? <div className={'s think' + (thinking <= 3 ? ' soon' : '')}>{thinking}</div> : <div className="n2">{g.picked && !order ? `says ${g.picked}` : paused ? 'Paused' : order && g.sequence.length ? 'Tap the order' : 'What is it?'}</div>}</div>
                : <button key={'idle' + g.out.length} className={'disc wht' + (ticking && left <= TICKS ? ' hurry' : '')} aria-label={paused || g.paused ? 'Carry on the countdown' : 'Pause the countdown'} disabled={!paused && (!q.seconds || g.shown)} onClick={() => { if (paused) setPaused(false); else act({ do: 'pause' }); }}>
                  <div className="s n1">{q.seconds ? left : '?'}</div><div className="n2">{paused || g.paused ? 'Paused' : closest ? (left || !q.seconds ? 'Have a guess' : 'Time\u2019s up') : g.out.length ? 'Still open' : 'Buzz to answer'}</div></button>}
        </div></div>
    </div>
    <div className="sl" ref={side} data-n={players.length}><h2 className="s">{done ? 'Scores' : online ? 'Players' : closest ? 'Tap to Add a Guess' : 'Tap Who Buzzed'}</h2><div className="seats">{players.map(p => {
      const frozen = g.out.includes(p.id), on = closest ? q.winners.includes(p.id) : active?.id === p.id, guess = g.guesses[p.id];
      return <button key={p.id} className={'seat' + (frozen ? ' ice' : on ? ' on' : '')} disabled={done || frozen || !!g.picked} onClick={() => { void wake(); if (closest) setGuesser(p); else act({ do: 'buzz', id: p.id }); }}>
        <Avatar player={p} frozen={frozen} status={online ? statusOf({ since: p.since ?? null, left: p.left }, now) : undefined} /><span className="nm"><b style={widest(p.name)}>{p.name}</b><small>{guess === null ? 'Guess is in' : guess !== undefined ? `Guessed ${guess}` : frozen ? 'Frozen out' : on && !done ? 'Answering' : ''}</small></span><span className="n s">{g.scores[p.id]}</span></button>;
    })}</div></div>
    {g.winner && <Confetti key={g.k} />}
    {guesser && closest && !done && <Guess key={guesser.id} player={guesser} was={g.guesses[guesser.id] ?? undefined} close={() => setGuesser(null)} save={value => { act({ do: 'guess', id: guesser.id, value }); setGuesser(null); }} />}
    {menu && <Modal title="Menu" close={() => setMenu(false)}>
      {menuTop}
      <div className="bar"><button className="b soft" disabled={!g.steps} onClick={() => act({ do: 'undo' })}>Undo Last Tap</button><button className="b soft" aria-pressed={!quiet} onClick={() => setQuiet(!quiet)}>{quiet ? 'Sounds Are Off' : 'Sounds Are On'}</button>
        {typeof document !== 'undefined' && document.fullscreenEnabled && <button className="b soft" onClick={() => { void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()); setMenu(false); }}>Full Screen</button>}</div>
      <MusicSettings category={q.category} />
      <h3>Fix the scores</h3>{players.map(p => <div key={p.id} className="step"><span className="g">{p.name}</span><button aria-label={`Take 5 from ${p.name}`} onClick={() => act({ do: 'score', id: p.id, by: -5 })}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14" /></svg></button><output className="s">{g.scores[p.id]}</output><button aria-label={`Give 5 to ${p.name}`} onClick={() => act({ do: 'score', id: p.id, by: 5 })}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M12 5v14" /></svg></button></div>)}
      <div className="bar end">{menuEnd}</div></Modal>}
  </main>;
}

function Guess({ player, was, save, close }: { player: Seated; was?: number; save: (n: number) => void; close: () => void }) {
  const [text, setText] = useState(was === undefined ? '' : String(was)), ok = /^\s*-?[\d,.\s]+$/.test(text) && Number.isFinite(toNumber(text));
  return <Modal title={`${player.name}\u2019s Guess`} close={close}><form className="form" onSubmit={e => { e.preventDefault(); if (ok) save(toNumber(text)); }}>
    <input className="f guess" data-focus aria-label={`${player.name}\u2019s guess`} inputMode="decimal" autoComplete="off" placeholder="A number" maxLength={15} value={text} onChange={e => setText(e.target.value)} /><button className="b red" disabled={!ok}>Save Guess</button></form></Modal>;
}

export function Results({ scores, players, children }: { scores: Record<string, number>; players: Seated[]; children: ReactNode }) {
  const table = standings(scores), winners = table.filter(t => t.place === 1), who = (id: string) => players.find(p => p.id === id)!;
  const names = winners.map(w => who(w.id).name), [quiet] = useStored('quiet'), box = useFit<HTMLDivElement>([scores]);
  useEffect(() => { if (!quiet) void sound('Fanfare'); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <main className="res" ref={box}><Confetti />
    <h1 className="s">{names.length === 1 ? `${names[0]} Wins!` : `${names.slice(0, -1).join(', ')} and ${names.at(-1)} Draw!`}</h1>
    <ol className="podium" data-n={table.length}>{table.map((t, i) => <li key={t.id} className={'p' + t.place} style={{ animationDelay: `${(table.length - 1 - i) * .25}s` }}><span className="place s">{t.place}</span><Avatar player={who(t.id)} /><span className="g">{who(t.id).name}</span><span className="s">{t.score}</span></li>)}</ol>
    <div className="bar mid">{children}</div></main>;
}

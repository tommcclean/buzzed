'use client';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { answering, lastOne, nearest, play, standings, type Action, type Game } from '../lib/game.ts';
import { TYPES, lines, options, rightAnswer, running, toNumber } from '../lib/quiz.ts';
import { useStored, write, type Player, type SavedGame } from '../lib/store.ts';
import { useCountdown, useFit, useWakeLock } from '../lib/hooks.ts';
import { play as sound, wake } from '../lib/sounds.ts';
import { Avatar, Confetti, Modal, widest } from './ui.tsx';

const TICKS = 5;

export function QuizScreen({ saved, again }: { saved: SavedGame; again: () => void }) {
  const { quiz } = saved, questions = useMemo(() => running(quiz), [quiz]);
  const [g, setGame] = useState<Game>(saved.game), [menu, setMenu] = useState(false), [quiet, setQuiet] = useStored('quiet'), [known] = useStored('players'), [wait] = useStored('wait'), [limit] = useStored('answer'), [penalty] = useStored('penalty'), [guesser, setGuesser] = useState<Player | null>(null);
  const players: Player[] = saved.players.map(p => ({ ...p, photo: known.find(k => k.id === p.id)?.photo }));
  const act = useCallback((a: Action) => setGame(now => play(now, a, questions, { penalty })), [questions, penalty]);
  const q = questions[g.k], name = (id: string | null) => players.find(p => p.id === id)?.name ?? '';
  useWakeLock(true);

  useEffect(() => { write('game', { ...saved, game: g }); }, [g, saved]);
  useEffect(() => { if (g.phase === 'intro' && !menu) { const t = setTimeout(() => act({ do: 'go' }), 2600); return () => clearTimeout(t); } }, [g.phase, g.k, menu, act]);
  useEffect(() => { if (g.picked) { const t = setTimeout(() => act({ do: 'judge' }), 1200); return () => clearTimeout(t); } }, [g.picked, act]);
  const ticking = g.phase === 'open' && !g.who && !g.paused && !g.shown && !menu && !!q?.seconds;
  useEffect(() => { if (ticking) { const t = setInterval(() => act({ do: 'tick' }), 1000); return () => clearInterval(t); } }, [ticking, act]);

  // After a right answer the quiz moves itself on, except to the final scores, which the host reveals. Opening the menu stops it.
  const moving = g.phase === 'done' && !!g.winner && wait > 0 && g.k + 1 < questions.length && !menu;
  const secs = useCountdown(moving, wait, g.k, () => act({ do: 'next' }));
  const timed = answering(g) && limit > 0 && !menu;
  const thinking = useCountdown(timed, limit, g.who + ' ' + g.clue, () => act({ do: 'late' }), n => { if (!quiet && n <= 3) void sound('tick'); });

  // Sounds follow what changed on screen, so undo and refresh stay silent.
  const before = useRef(g);
  useEffect(() => {
    const was = before.current;
    before.current = g;
    if (quiet || was.k !== g.k || g.past.length < was.past.length && g.phase !== 'done') return;
    if (g.phase === 'done' && was.phase === 'open') void sound(g.winner ? 'right' : 'wrong');
    else if (g.out.length > was.out.length) void sound('wrong');
    else if (ticking && g.left < was.left && g.left > 0 && g.left <= TICKS) void sound('tick');
  }, [g, quiet, ticking]);

  const main = useFit<HTMLDivElement>([g]), side = useFit<HTMLDivElement>([g]);
  if (g.phase === 'over' || !q) return <Results g={g} players={players} again={again} />;

  const colour = quiz.categories.find(c => c.name === q.category)?.colour ?? '#0f3d2e';
  if (g.phase === 'intro') return <main className="intro" style={{ background: colour }} onClick={() => { void wake(); act({ do: 'go' }); }}>
    <div className="disc gold"><div className="s n1">{g.k + 1}</div><div className="n2">of {questions.length}</div></div><h1 className="s">{q.category}</h1><p>{questions.filter(x => x.category === q.category).length} questions. Buzzers ready.</p></main>;

  const opts = options(q), done = g.phase === 'done', live = !!g.who, order = q.type === 'order', closest = q.type === 'closest', aloud = !opts.length;
  const shownOpts = order && done ? lines(q.answer) : opts, active = players.find(p => p.id === (g.winner ?? g.who));
  const guessed = Object.keys(g.guesses ?? {}).length;
  const clues = q.type === 'clues' ? lines(q.text) : null;
  const ctl: [string, Action] = done ? [g.k + 1 >= questions.length ? 'See the Scores' : 'Next Question', { do: 'next' }] : lastOne(g) ? ['Pass', { do: 'pass' }] : live ? ['Undo Buzz', { do: 'unbuzz' }] : [closest ? 'Skip' : 'Everyone Passes', { do: 'pass' }];

  return <main className="q" style={{ background: colour }}>
    <div className="qm" ref={main}>
      <div className="qh"><span className="g">{q.category}<span className="qn">, {g.k + 1} of {questions.length}</span></span>
        <button className="b line" onClick={() => setMenu(true)}>Menu</button><button className={'b ' + (done ? 'red' : 'line')} disabled={!!g.picked} onClick={() => { void wake(); act(ctl[1]); }}>{ctl[0]}</button><span className="b gold pts">{q.points} points</span></div>
      <div className="qb">
        {clues ? <><h1 className="qk">{done ? 'The answer' : 'Who or what am I?'}</h1><ol className="clues s">{clues.slice(0, done ? undefined : g.clue).map((c, i) => <li key={i}>{c}</li>)}</ol></>
          : <><p className="qk">{TYPES[q.type]}</p><h1 className="s qt">{q.text}</h1></>}
        <div className="qa"><div className="opts" data-n={shownOpts.length}>
          {shownOpts.map((o, i) => {
            const seq = g.sequence.indexOf(o), chosen = g.picked === o || (order && seq >= 0), right = done && (order || o === rightAnswer(q)), bad = g.bad.includes(o);
            return <button key={o} className={'opt' + (right ? ' right' : chosen ? ' chosen' : '') + (bad ? ' bad' : done && !right ? ' dim' : '')} disabled={done || !live || bad || (!!g.picked)} aria-pressed={chosen} onClick={() => act({ do: 'pick', option: o })}>
              {order && <span className="num">{done ? i + 1 : seq >= 0 ? seq + 1 : ''}</span>}<span>{o}</span></button>;
          })}
          {aloud && !g.shown && !live && <p className="say">{closest ? 'Tap each player and put in their guess. Then show the answer.' : 'Buzz, then say your answer out loud.'}</p>}
          {aloud && g.shown && <div className="s ans">{rightAnswer(q)}</div>}
          {aloud && live && <div className="jd"><button className="gold" onClick={() => act({ do: 'say', right: true })}>Right</button><button className="red" onClick={() => act({ do: 'say', right: false })}>Wrong</button></div>}
          {!done && (clues || (aloud && (live || closest))) && <div className="bar more">{clues && (!live || lastOne(g)) && g.clue < clues.length && <button className="b wht" onClick={() => act({ do: 'clue' })}>Next Clue</button>}
            {!g.shown && (live || closest) && <button className={'b ' + (closest ? 'wht' : 'line')} disabled={closest && !guessed} onClick={() => act({ do: 'show' })}>Show Answer</button>}</div>}
        </div>
          {g.winner ? <div key="won" className="disc gold"><div className="s n1">+{q.points}</div><div className="n2">{closest && guessed ? `${nearest(g, q).map(name).join(' and ')} ${guessed > 1 ? 'closest' : 'got it'}!` : `${name(g.winner)} got it!`}</div>{moving && <div className="n2 nxt">Next in {secs}</div>}</div>
            : done ? <div key="lost" className="disc black"><div className="s n3">{q.seconds && !g.left ? <>Time&rsquo;s<br />up</> : <>Nobody<br />got it</>}</div></div>
              : active ? <div key={active.id} className={'disc red' + (timed ? ' clock' : '')}><Avatar player={active} /><div className="s n4" style={widest(active.name)}>{active.name}</div>{timed ? <div className={'s think' + (thinking <= 3 ? ' soon' : '')}>{thinking}</div> : <div className="n2">{g.picked && !order ? `says ${g.picked}` : order && g.sequence.length ? 'Tap the order' : 'What is it?'}</div>}</div>
                : <button key={'idle' + g.out.length} className={'disc wht' + (ticking && g.left <= TICKS ? ' hurry' : '')} aria-label={g.paused ? 'Carry on the countdown' : 'Pause the countdown'} disabled={!q.seconds || g.shown} onClick={() => act({ do: 'pause' })}>
                  <div className="s n1">{q.seconds ? g.left : '?'}</div><div className="n2">{g.paused ? 'Paused' : closest ? (g.left || !q.seconds ? 'Have a guess' : 'Time\u2019s up') : g.out.length ? 'Still open' : 'Buzz to answer'}</div></button>}
        </div></div>
    </div>
    <div className="sl" ref={side} data-n={players.length}><h2 className="s">{done ? 'Scores' : closest ? 'Tap to Add a Guess' : 'Tap Who Buzzed'}</h2><div className="seats">{players.map(p => {
      const frozen = g.out.includes(p.id), on = closest ? done && nearest(g, q).includes(p.id) : active?.id === p.id, guess = g.guesses?.[p.id];
      return <button key={p.id} className={'seat' + (frozen ? ' ice' : on ? ' on' : '')} disabled={done || frozen || !!g.picked} onClick={() => { void wake(); if (closest) setGuesser(p); else act({ do: 'buzz', id: p.id }); }}>
        <Avatar player={p} frozen={frozen} /><span className="nm"><b style={widest(p.name)}>{p.name}</b><small>{guess !== undefined ? `Guessed ${guess}` : frozen ? 'Frozen out' : on && !done ? 'Answering' : ''}</small></span><span className="n s">{g.scores[p.id]}</span></button>;
    })}</div></div>
    {g.winner && <Confetti key={g.k} />}
    {guesser && closest && !done && <Guess key={guesser.id} player={guesser} was={g.guesses?.[guesser.id]} close={() => setGuesser(null)} save={value => { act({ do: 'guess', id: guesser.id, value }); setGuesser(null); }} />}
    {menu && <Modal title="Menu" close={() => setMenu(false)}>
      <div className="bar"><button className="b soft" disabled={!g.past.length} onClick={() => act({ do: 'undo' })}>Undo Last Tap</button><button className="b soft" aria-pressed={!quiet} onClick={() => setQuiet(!quiet)}>{quiet ? 'Sounds Are Off' : 'Sounds Are On'}</button>
        {typeof document !== 'undefined' && document.fullscreenEnabled && <button className="b soft" onClick={() => { void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()); setMenu(false); }}>Full Screen</button>}</div>
      <h3>Fix the scores</h3>{players.map(p => <div key={p.id} className="step"><span className="g">{p.name}</span><button aria-label={`Take 5 from ${p.name}`} onClick={() => act({ do: 'score', id: p.id, by: -5 })}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14" /></svg></button><output className="s">{g.scores[p.id]}</output><button aria-label={`Give 5 to ${p.name}`} onClick={() => act({ do: 'score', id: p.id, by: 5 })}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M12 5v14" /></svg></button></div>)}
      <div className="bar end"><Link className="b line dk" href="/quizzes/">Leave, Carry On Later</Link></div></Modal>}
  </main>;
}

function Guess({ player, was, save, close }: { player: Player; was?: number; save: (n: number) => void; close: () => void }) {
  const [text, setText] = useState(was === undefined ? '' : String(was)), ok = /^\s*-?[\d,.\s]+$/.test(text) && Number.isFinite(toNumber(text));
  return <Modal title={`${player.name}\u2019s Guess`} close={close}><form className="form" onSubmit={e => { e.preventDefault(); if (ok) save(toNumber(text)); }}>
    <input className="f guess" data-focus aria-label={`${player.name}\u2019s guess`} inputMode="decimal" autoComplete="off" placeholder="A number" maxLength={15} value={text} onChange={e => setText(e.target.value)} /><button className="b red" disabled={!ok}>Save Guess</button></form></Modal>;
}

function Results({ g, players, again }: { g: Game; players: Player[]; again: () => void }) {
  const table = standings(g.scores), winners = table.filter(t => t.place === 1), who = (id: string) => players.find(p => p.id === id)!;
  const names = winners.map(w => who(w.id).name), [quiet] = useStored('quiet'), box = useFit<HTMLDivElement>([g]);
  useEffect(() => { if (!quiet) void sound('Fanfare'); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <main className="res" ref={box}><Confetti />
    <h1 className="s">{names.length === 1 ? `${names[0]} Wins!` : `${names.slice(0, -1).join(', ')} and ${names.at(-1)} Draw!`}</h1>
    <ol className="podium" data-n={table.length}>{table.map((t, i) => <li key={t.id} className={'p' + t.place} style={{ animationDelay: `${(table.length - 1 - i) * .25}s` }}><span className="place s">{t.place}</span><Avatar player={who(t.id)} /><span className="g">{who(t.id).name}</span><span className="s">{t.score}</span></li>)}</ol>
    <div className="bar mid"><button className="b gold" onClick={again}>Play Again</button><Link className="b line" href="/quizzes/">Pick Another Quiz</Link></div></main>;
}

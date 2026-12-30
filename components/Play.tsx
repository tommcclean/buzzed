'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { loadQuiz, read, useQuery, useStored, write, type Player, type SavedGame } from '../lib/store.ts';
import { newId, running, type Quiz } from '../lib/quiz.ts';
import { start } from '../lib/game.ts';
import { shrinkPhoto } from '../lib/hooks.ts';
import { wake } from '../lib/sounds.ts';
import { Avatar, Modal, Toast, widest } from './ui.tsx';
import { QuizScreen } from './QuizScreen.tsx';

const LIMITS = [3, 5, 7, 10, 0];
const WAITS = [3, 5, 10, 15, 0];
const COLOURS = ['#f2b632', '#d6303a', '#1d5fa8', '#8a4a22', '#2a7358', '#6a3d9a', '#b03a70', '#0d6b7a', '#5b6320', '#4a4f55'];
const MOST = 10, FEWEST = 2;

export default function Play() {
  const id = useQuery('quiz'), resume = useQuery('resume');
  const [quiz, setQuiz] = useState<Quiz | null | undefined>(undefined), [game, setGame] = useState<SavedGame | null>(null);
  useEffect(() => {
    let gone = false;
    const saved = resume ? read('game') : null;
    if (saved) { setGame(saved); setQuiz(saved.quiz); return; }
    if (id) loadQuiz(id).catch(() => null).then(q => { if (!gone) setQuiz(q); }); else setQuiz(null);
    return () => { gone = true; };
  }, [id, resume]);

  if (quiz === undefined) return <main className="pl" />;
  if (!quiz || !running(quiz).length) return <main className="page mid"><h1 className="s big">{quiz ? 'Not Ready Yet' : 'No Quiz Here'}</h1><p>{quiz ? 'This quiz needs at least one finished question.' : 'It may have been deleted, or made in another browser.'}</p><Link className="b red" href={quiz ? `/edit/?quiz=${quiz.id}` : '/quizzes/'}>{quiz ? 'Finish It' : 'Pick a Quiz'}</Link></main>;
  if (game) return <QuizScreen key={JSON.stringify(game.players.map(p => p.id)) + game.quiz.id} saved={game} again={() => { write('game', null); setGame(null); }} />;
  return <Players quiz={quiz} begin={players => {
    void wake();
    const next = { quiz, players: players.map(({ photo: _, ...p }) => p), game: start(running(quiz), players.map(p => p.id)) };
    write('game', next); setGame(next);
  }} />;
}

function Players({ quiz, begin }: { quiz: Quiz; begin: (players: Player[]) => void }) {
  const [players, setPlayers] = useStored('players'), [name, setName] = useState(''), [wait, setWait] = useStored('wait'), [limit, setLimit] = useStored('answer'), [penalty, setPenalty] = useStored('penalty'), [open, setOpen] = useState(false), [note, setNote] = useState<{ message: string; undo?: () => void } | null>(null);
  const on = players.filter(p => p.playing);
  const change = (id: string, over: Partial<Player>) => setPlayers(players.map(p => (p.id === id ? { ...p, ...over } : p)));
  const add = () => {
    const clean = name.trim();
    if (!clean || players.length >= MOST) return;
    const colour = COLOURS.find(c => !players.some(p => p.colour === c)) ?? COLOURS[0];
    if (setPlayers([...players, { id: newId(), name: clean, colour, playing: true }])) setName('');
  };
  const photo = async (p: Player, file?: File) => {
    if (!file) return;
    try { change(p.id, { photo: await shrinkPhoto(file) }); } catch { setNote({ message: 'That photo couldn\u2019t be opened. Try a different one.' }); }
  };
  return <main className="pl">
    <div className="bar plh"><Link className="b line" href="/quizzes/">Back</Link><h1 className="s g">Who&rsquo;s Playing?</h1><button className="b red" disabled={on.length < FEWEST} onClick={() => begin(on)}>Start Quiz</button></div>
    {players.length ? <div className="blocks" data-n={players.length}>{players.map((p, i) => <section key={p.id} className={'blk' + (p.playing ? '' : ' off')} style={{ background: p.colour, color: p.colour === '#f2b632' ? '#0b2a20' : '#fff' }}>
      <label className="ph" style={{ animationDelay: `${i * .3}s` }}><Avatar player={p} /><input type="file" accept="image/*" className="sr" aria-label={`Photo for ${p.name}`} onChange={e => { void photo(p, e.target.files?.[0]); e.target.value = ''; }} /><span className="cam">{p.photo ? 'Change' : 'Add Photo'}</span></label>
      <div className="who"><div className="s" style={widest(p.name)}>{p.name}</div><div className="bar tight"><button className="b out" aria-pressed={p.playing} onClick={() => change(p.id, { playing: !p.playing })}>{p.playing ? 'Playing' : 'Sitting Out'}</button>
        <button className="b out x" aria-label={`Remove ${p.name}`} onClick={() => { setNote({ message: `${p.name} removed`, undo: () => setPlayers(players) }); setPlayers(players.filter(x => x.id !== p.id)); }}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg></button></div></div>
    </section>)}</div> : <div className="blocks none"><p className="s">Add everyone who&rsquo;s playing</p></div>}
    <form className="bar plf" onSubmit={e => { e.preventDefault(); add(); }}><input className="f g" aria-label="Add a player" placeholder={players.length >= MOST ? `${MOST} players is the most` : 'Add a player'} value={name} maxLength={16} disabled={players.length >= MOST} autoComplete="off" onChange={e => setName(e.target.value)} /><button className="b gold" disabled={!name.trim()}>Add</button>
      <button type="button" className="b line set" onClick={() => setOpen(true)}>Quiz Settings</button><span className="pln">{on.length < FEWEST ? <strong>You need at least two players. </strong> : null}{quiz.title}, {running(quiz).length} questions. Photos never leave this browser.</span></form>
    {open && <Modal title="Quiz Settings" close={() => setOpen(false)}>
      <div className="form"><label htmlFor="lim">Time to answer after buzzing</label><select id="lim" className="f" value={limit} onChange={e => setLimit(Number(e.target.value))}>{LIMITS.map(s => <option key={s} value={s}>{s ? `${s} seconds, then frozen out` : 'No limit'}</option>)}</select>
        <label htmlFor="nxt">After a right answer</label><select id="nxt" className="f" value={wait} onChange={e => setWait(Number(e.target.value))}>{WAITS.map(s => <option key={s} value={s}>{s ? `Next question in ${s} seconds` : 'Wait for my tap'}</option>)}</select>
        <label htmlFor="pen">A wrong answer</label><select id="pen" className="f" value={penalty ? 'half' : ''} onChange={e => setPenalty(!!e.target.value)}><option value="">Costs nothing</option><option value="half">Loses half the points</option></select></div>
      <div className="bar end"><button className="b red" onClick={() => setOpen(false)}>Done</button></div></Modal>}
    {note && <Toast message={note.message} undo={note.undo} done={() => setNote(null)} />}
  </main>;
}

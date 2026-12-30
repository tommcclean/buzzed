'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { loadQuiz, read, useQuery, useStored, write, type Player, type SavedGame } from '../lib/store.ts';
import { newId, running, type Quiz } from '../lib/quiz.ts';
import { start } from '../lib/game.ts';
import { shrinkPhoto } from '../lib/hooks.ts';
import { wake } from '../lib/sounds.ts';
import { QuizSettings, useSettings } from './Settings.tsx';
import { Host } from './Host.tsx';
import { Bell } from './Bell.tsx';
import { Invite } from './Invite.tsx';
import { api, useServer } from '../lib/online.ts';
import { Avatar, Toast, widest } from './ui.tsx';
import { QuizScreen } from './QuizScreen.tsx';

const COLOURS = ['#f2b632', '#d6303a', '#1d5fa8', '#8a4a22', '#2a7358', '#6a3d9a', '#b03a70', '#0d6b7a', '#5b6320', '#4a4f55'];
const MOST = 10, FEWEST = 2;

export default function Play() {
  const id = useQuery('quiz'), resume = useQuery('resume'), room = useQuery('room'), [step, setStep] = useState<'how' | 'invite' | 'who'>('how');
  const [quiz, setQuiz] = useState<Quiz | null | undefined>(undefined), [game, setGame] = useState<SavedGame | null>(null);
  useEffect(() => {
    let gone = false;
    const saved = resume ? read('game') : null;
    if (saved) { setGame(saved); setQuiz(saved.quiz); return; }
    if (id) loadQuiz(id).catch(() => null).then(q => { if (!gone) setQuiz(q); }); else setQuiz(null);
    return () => { gone = true; };
  }, [id, resume]);

  if (room) return <Host code={room} />;
  if (quiz === undefined) return <main className="pl" />;
  if (!quiz || !running(quiz).length) return <main className="page mid"><h1 className="s big">{quiz ? 'Not Ready Yet' : 'No Quiz Here'}</h1><p>{quiz ? 'This quiz needs at least one finished question.' : 'It may have been deleted, or made in another browser.'}</p><Link className="b red" href={quiz ? `/edit/?quiz=${quiz.id}` : '/quizzes/'}>{quiz ? 'Finish It' : 'Pick a Quiz'}</Link></main>;
  if (game) return <QuizScreen key={JSON.stringify(game.players.map(p => p.id)) + game.quiz.id} saved={game} again={() => { write('game', null); setGame(null); }} />;
  if (step === 'how') return <How quiz={quiz} here={() => setStep('invite')} />;
  if (step === 'invite') return <main className="lob solo"><div className="bar lobh"><h1 className="s g">{quiz.title}</h1><button className="b line" onClick={() => setStep('how')}>Back</button></div><Invite /><button className="b red start" onClick={() => setStep('who')}>Next: Who&rsquo;s Playing?</button></main>;
  return <Players quiz={quiz} back={() => setStep('invite')} begin={players => {
    void wake();
    const next = { quiz, players: players.map(({ photo: _, ...p }) => p), game: start(running(quiz), players.map(p => p.id)) };
    write('game', next); setGame(next);
  }} />;
}

/** Together in one room, or online. */
function How({ quiz, here }: { quiz: Quiz; here: () => void }) {
  const server = useServer(), router = useRouter(), { value: settings } = useSettings(), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const online = async () => {
    setBusy(true); setError('');
    try { const { code } = await api<{ code: string }>('rooms', 'POST', { quiz, settings }); void wake(); write('room', { code, title: quiz.title }); router.replace(`/play/?room=${code}`); } catch (e) { setError((e as Error).message); setBusy(false); }
  };
  return <main className="how"><div className="bar lobh"><h1 className="s g">How Are You Playing?</h1><Link className="b line" href="/quizzes/">Back</Link></div>
    <div className="ways"><button className="way room" onClick={here}><span className="pic" aria-hidden="true"><Bell hits={0} /></span><span className="s">In One Room</span><span>Phones are just buzzers. Shout your answer, and the host taps who was first.</span><em>Works offline</em></button>
      <button className="way net" disabled={!server || busy} onClick={() => void online()}><span className="pic" aria-hidden="true">{[4, 1, 7].map(n => <Avatar key={n} player={{ name: '', avatar: n }} status="here" />)}</span><span className="s">{busy ? 'Opening the Room' : 'Online'}</span><span>Share a code. Everyone sees the questions, buzzes and answers on their own screen.</span><em>{server === null ? 'Not available right now' : 'Play from anywhere'}</em></button></div>
    {error && <p className="fixme" role="alert">{error}</p>}</main>;
}

function Players({ quiz, begin, back }: { quiz: Quiz; back: () => void; begin: (players: Player[]) => void }) {
  const [players, setPlayers] = useStored('players'), [name, setName] = useState(''), [open, setOpen] = useState(false), [note, setNote] = useState<{ message: string; undo?: () => void } | null>(null);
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
    <div className="bar plh"><button className="b line" onClick={back}>Back</button><h1 className="s g">Who&rsquo;s Playing?</h1><button className="b red" disabled={on.length < FEWEST} onClick={() => begin(on)}>Start Quiz</button></div>
    {players.length ? <div className="blocks" data-n={players.length}>{players.map((p, i) => <section key={p.id} className={'blk' + (p.playing ? '' : ' off')} style={{ background: p.colour, color: p.colour === '#f2b632' ? '#0b2a20' : '#fff' }}>
      <label className="ph" style={{ animationDelay: `${i * .3}s` }}><Avatar player={p} /><input type="file" accept="image/*" className="sr" aria-label={`Photo for ${p.name}`} onChange={e => { void photo(p, e.target.files?.[0]); e.target.value = ''; }} /><span className="cam">{p.photo ? 'Change' : 'Add Photo'}</span></label>
      <div className="who"><div className="s" style={widest(p.name)}>{p.name}</div><div className="bar tight"><button className="b out" aria-pressed={p.playing} onClick={() => change(p.id, { playing: !p.playing })}>{p.playing ? 'Playing' : 'Sitting Out'}</button>
        <button className="b out x" aria-label={`Remove ${p.name}`} onClick={() => { setNote({ message: `${p.name} removed`, undo: () => setPlayers(players) }); setPlayers(players.filter(x => x.id !== p.id)); }}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg></button></div></div>
    </section>)}</div> : <div className="blocks none"><p className="s">Add everyone who&rsquo;s playing</p></div>}
    <form className="bar plf" onSubmit={e => { e.preventDefault(); add(); }}><input className="f g" aria-label="Add a player" placeholder={players.length >= MOST ? `${MOST} players is the most` : 'Add a player'} value={name} maxLength={16} disabled={players.length >= MOST} autoComplete="off" onChange={e => setName(e.target.value)} /><button className="b gold" disabled={!name.trim()}>Add</button>
      <button type="button" className="b line set" onClick={() => setOpen(true)}>Quiz Settings</button><span className="pln">{on.length < FEWEST ? <strong>You need at least two players. </strong> : null}{quiz.title}, {running(quiz).length} questions. Photos never leave this browser.</span></form>
    {open && <QuizSettings close={() => setOpen(false)} />}
    {note && <Toast message={note.message} undo={note.undo} done={() => setNote(null)} />}
  </main>;
}

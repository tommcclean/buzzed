'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { SAMPLES, THEMES } from '../lib/samples.ts';
import { loadQuiz, saveQuiz, useReady, useStored } from '../lib/store.ts';
import { newId, problem, running, type Quiz } from '../lib/quiz.ts';
import { quizToCsv } from '../lib/csv.ts';
import { download, fileName } from '../lib/hooks.ts';
import { Modal, Toast } from './ui.tsx';

const HELP = [
  ['Phones are not connected.', 'Buzzers play out loud from each phone, and the host decides who was first.'],
  ['Running a question.', 'Tap whoever buzzed, then tap the answer they gave. If a question has no choices, tap Right or Wrong yourself.'],
  ['Time to answer.', 'Once you tap a player they have 10 seconds to answer, or they are frozen out. Shorten that in Quiz Settings, where you pick the players.'],
  ['Moving on.', 'After a right answer the next question starts by itself in 5 seconds. Change that, or turn it off, in Quiz Settings.'],
  ['Wrong answers freeze you out.', 'Everyone else can still buzz. If only one player is left, it is their turn straight away. Quiz Settings can also take off half the points.'],
  ['No hammering the buzzer.', 'Each phone can buzz 3 times in 5 seconds. After that it shows a short countdown.'],
  ['Closest Number.', 'Tap each player and put in their guess. Show the answer and the nearest wins. If two are level, both score.'],
  ['Putting it on a TV.', 'Turn your iPhone or iPad sideways, then mirror it with AirPlay. On a computer, share this window. Turn on Do Not Disturb first.'],
  ['Everything stays in this browser.', 'Quizzes, photos, scores and recorded buzzers are never uploaded. Export a quiz to keep it safe or move it to another device.'],
  ['Hear nothing?', 'Turn the volume up and silent mode off, and try your buzzer before you start.'],
  ['No picture rounds.', 'Questions are text only.'],
  ['Works offline.', 'Open it once, then add it to your home screen.'],
];
const count = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;

export default function Library() {
  const [quizzes, setQuizzes] = useStored('quizzes'), [saved, setSaved] = useStored('game'), ready = useReady(), router = useRouter();
  const [sample, setSample] = useState<(typeof SAMPLES)[number] | null>(null);
  const [theme, setTheme] = useState<(typeof THEMES)[number] | null>(null);
  const [gone, setGone] = useState<Quiz[] | null>(null);

  const add = () => {
    const quiz: Quiz = { id: newId(), title: 'My Quiz', categories: [{ name: 'Round One', colour: '#0f3d2e' }], questions: [] };
    if (saveQuiz(quiz)) router.push(`/edit/?quiz=${quiz.id}`);
  };
  const copy = async (slug: string) => {
    const quiz = await loadQuiz(slug).catch(() => null);
    if (quiz && saveQuiz({ ...quiz, id: newId() })) router.push(`/edit/?quiz=${JSON.parse(localStorage.getItem('buzzed.quizzes')!)[0].id}`);
  };
  const remove = (id: string) => { const before = quizzes; if (setQuizzes(quizzes.filter(q => q.id !== id))) setGone(before); };

  return <main className="page">
    <div className="bar top"><h1 className="s g big">Pick a Quiz</h1><Link className="b line" href="/">Home</Link><button className="b red" onClick={add}>New Quiz</button><Link className="b line" href="/import/">Import CSV</Link></div>
    {ready && saved && saved.game.phase !== 'over' && <div className="panel bar resume"><div className="g"><strong>{saved.quiz.title}</strong><br />You&rsquo;re part way through this one</div>
      <button className="b line" onClick={() => setSaved(null)}>Discard</button><Link className="b gold" href="/play/?resume=1">Carry On</Link></div>}
    <div className="lib"><div>
      {theme ? <div className="bar tight hd"><h2 className="h g">{theme.title}</h2><button className="b line" onClick={() => setTheme(null)}>All Themes</button></div> : <h2 className="h">Pick a theme</h2>}
      {theme ? <div className="tiles" key={theme.id}>{SAMPLES.filter(s => s.theme === theme.id).map((s, i) => <button key={s.slug} className="tile" onClick={() => setSample(s)} style={{ background: theme.bg, color: theme.ink, animationDelay: `${i * .07}s` }}><span className="s">{s.title}</span><span>{s.blurb}</span></button>)}</div>
        : <div className="tiles">{THEMES.map((t, i) => <button key={t.id} className="tile" onClick={() => setTheme(t)} style={{ background: t.bg, color: t.ink, animationDelay: `${i * .05}s` }}><span className="s">{t.title}</span><span>{t.blurb}</span><span className="num-of">{count(SAMPLES.filter(s => s.theme === t.id).length, 'quiz', 'quizzes')}</span></button>)}
          <button className="tile dashed" onClick={() => setSample(SAMPLES[Math.floor(Math.random() * SAMPLES.length)])} style={{ animationDelay: '.55s' }}><span className="s">Surprise Me</span><span>Pick one at random</span></button></div>}
      <h2 className="h">Your quizzes</h2>
      {ready && !quizzes.length && <div className="panel empty"><p>Quizzes you make or import show up here.</p><div className="bar"><button className="b red" onClick={add}>New Quiz</button><Link className="b line" href="/import/">Import CSV</Link></div></div>}
      <div className="stack">{ready && quizzes.map(q => {
        const n = running(q).length, fix = q.questions.filter(problem).length;
        return <div key={q.id} className="panel bar"><div className="g"><strong>{q.title}</strong><br />{count(q.questions.length, 'question')} in {count(q.categories.length, 'category', 'categories')}{fix > 0 && `, ${fix} to finish`}</div>
          <button className="b line" onClick={() => remove(q.id)}>Delete</button><button className="b line" onClick={() => download(fileName(q.title), quizToCsv(q))}>Export</button><Link className="b line" href={`/edit/?quiz=${q.id}`}>Edit</Link>
          {n > 0 && <Link className="b red" href={`/play/?quiz=${q.id}`}>Play</Link>}</div>;
      })}</div>
    </div>
      <section className="help"><h2 className="s">How It Works</h2>{HELP.map(([a, b]) => <p key={a}><strong>{a}</strong> {b}</p>)}</section></div>
    {sample && <Modal title={sample.title} close={() => setSample(null)}><p>{sample.blurb}. Play it as it is, or make your own copy and change anything.</p>
      <div className="bar end"><button className="b soft" onClick={() => copy(sample.slug)}>Edit a Copy</button><Link className="b red" href={`/play/?quiz=${sample.slug}`}>Play</Link></div></Modal>}
    {gone && <Toast message="Quiz deleted" undo={() => setQuizzes(gone)} done={() => setGone(null)} />}
  </main>;
}

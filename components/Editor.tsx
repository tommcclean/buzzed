'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { COLOURS, TYPES, blankQuestion, lines, newId, nextColour, problem, running, type Category, type Question, type Quiz } from '../lib/quiz.ts';
import { quizToCsv } from '../lib/csv.ts';
import { saveQuiz, useQuery, useReady, useStored } from '../lib/store.ts';
import { download, fileName } from '../lib/hooks.ts';
import { QuestionForm } from './QuestionForm.tsx';
import { Modal, Toast } from './ui.tsx';

export default function Editor() {
  const id = useQuery('quiz'), [quizzes] = useStored('quizzes'), ready = useReady();
  const quiz = quizzes.find(q => q.id === id);
  if (!ready) return <main className="page" />;
  if (!quiz) return <main className="page mid"><h1 className="s big">No Quiz Here</h1><p>It may have been deleted, or made in another browser.</p><Link className="b red" href="/quizzes/">Pick a Quiz</Link></main>;
  return <Edit key={quiz.id} quiz={quiz} />;
}

function Edit({ quiz }: { quiz: Quiz }) {
  const ai = useQuery('ai');
  const [tab, setTab] = useState(quiz.categories[0]?.name ?? ''), [pick, setPick] = useState<string | null>(null), [settings, setSettings] = useState<Category | null>(null);
  const [undo, setUndo] = useState<{ quiz: Quiz; message: string } | null>(null), form = useRef<HTMLDivElement>(null);
  const category = quiz.categories.find(c => c.name === tab) ?? quiz.categories[0];
  const mine = quiz.questions.filter(q => q.category === category?.name), current = mine.find(q => q.id === pick) ?? mine[0];
  const at = mine.findIndex(q => q.id === current?.id);

  const set = (questions: Question[]) => saveQuiz({ ...quiz, questions });
  const open = (q: Question) => { setPick(q.id); requestAnimationFrame(() => { if (matchMedia('(max-width: 1000px)').matches) form.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }); };
  const insert = (q: Question, after?: Question) => {
    const i = after ? quiz.questions.indexOf(after) + 1 : quiz.questions.length;
    if (set([...quiz.questions.slice(0, i), q, ...quiz.questions.slice(i)])) open(q);
  };
  const move = (by: number) => {
    const a = quiz.questions.indexOf(current), b = quiz.questions.indexOf(mine[at + by]), next = [...quiz.questions];
    [next[a], next[b]] = [next[b], next[a]];
    set(next);
  };
  const addCategory = () => {
    let n = quiz.categories.length + 1;
    while (quiz.categories.some(c => c.name === `Round ${n}`)) n++;
    const c = { name: `Round ${n}`, colour: nextColour(quiz.categories) };
    if (saveQuiz({ ...quiz, categories: [...quiz.categories, c] })) { setTab(c.name); setSettings(c); }
  };
  const ready = running(quiz).length;

  return <main className="edit" style={{ background: category?.colour }}><div className="page clear">
    <div className="bar top"><input className="title s g" aria-label="Quiz name" value={quiz.title} onChange={e => saveQuiz({ ...quiz, title: e.target.value })} />
      <Link className="b line" href="/quizzes/">Back</Link><button className="b line" onClick={() => download(fileName(quiz.title), quizToCsv(quiz))}>Export CSV</button>{ready > 0 && <Link className="b red" href={`/play/?quiz=${quiz.id}`}>Play</Link>}</div>
    {ai && <p className="aihint">Here&rsquo;s your quiz. Tap a question to change it, and check the answers: AI gets some wrong.</p>}
    <div className="tabs">{quiz.categories.map(c => <button key={c.name} aria-pressed={c === category} onClick={() => { setTab(c.name); setPick(null); }} style={{ background: c.colour }}>{c.name} <span>{quiz.questions.filter(q => q.category === c.name).length}</span></button>)}
      <button className="dash" onClick={addCategory}>Add Category</button>{category && <button className="dash" onClick={() => setSettings(category)}>Edit {category.name}</button>}</div>
    {category && <div className="ed"><div className="cards">
      {mine.map(q => <button key={q.id} className="card" aria-pressed={q === current} onClick={() => open(q)}><span className="meta">{TYPES[q.type]}, {q.points} points, {q.seconds ? `${q.seconds}s` : 'no countdown'}</span><span>{lines(q.text).join(', ') || 'New question'}</span>
        {problem(q) ? <span className="fixme">{problem(q)}</span> : <span className="meta end">{lines(q.answer).join(', ')}</span>}</button>)}
      <button className="card dash" onClick={() => insert(blankQuestion(category.name))}>Add Question</button></div>
      <div className="card-w form" ref={form}>{current ? <><h2 className="s">Question {at + 1}</h2><QuestionForm key={current.id} q={current} set={q => set(quiz.questions.map(x => (x.id === q.id ? q : x)))} />
        <div className="bar"><button className="b soft" disabled={at === 0} onClick={() => move(-1)}>Move Up</button><button className="b soft" disabled={at === mine.length - 1} onClick={() => move(1)}>Move Down</button>
          <button className="b soft" onClick={() => insert({ ...current, id: newId() }, current)}>Duplicate</button>
          <button className="b soft del" onClick={() => { setUndo({ quiz, message: 'Question deleted' }); set(quiz.questions.filter(q => q !== current)); setPick(mine[at + 1]?.id ?? mine[at - 1]?.id ?? null); }}>Delete</button></div></>
        : <><h2 className="s">Nothing Here Yet</h2><p>Add the first question to {category.name}.</p><div className="bar"><button className="b red" onClick={() => insert(blankQuestion(category.name))}>Add Question</button></div></>}</div></div>}
    {settings && <CategorySettings quiz={quiz} category={settings} close={() => setSettings(null)} renamed={setTab} removed={() => { setUndo({ quiz, message: `${settings.name} deleted` }); setSettings(null); }} />}
    {undo && <Toast message={undo.message} undo={() => saveQuiz({ ...undo.quiz })} done={() => setUndo(null)} />}
  </div></main>;
}

function CategorySettings({ quiz, category, close, renamed, removed }: { quiz: Quiz; category: Category; close: () => void; renamed: (n: string) => void; removed: () => void }) {
  const [name, setName] = useState(category.name), [colour, setColour] = useState(category.colour), first = useRef<HTMLInputElement>(null);
  useEffect(() => first.current?.select(), []);
  const clean = name.trim(), taken = quiz.categories.some(c => c.name !== category.name && c.name.toLowerCase() === clean.toLowerCase());
  const i = quiz.categories.findIndex(c => c.name === category.name);
  const shift = (by: number) => { const next = [...quiz.categories]; [next[i], next[i + by]] = [next[i + by], next[i]]; saveQuiz({ ...quiz, categories: next }); };
  const save = () => {
    if (!clean || taken) return;
    if (saveQuiz({ ...quiz, categories: quiz.categories.map(c => (c.name === category.name ? { name: clean, colour } : c)), questions: quiz.questions.map(q => (q.category === category.name ? { ...q, category: clean } : q)) })) { renamed(clean); close(); }
  };
  return <Modal title="Edit Category" close={close}><form className="form" onSubmit={e => { e.preventDefault(); save(); }}>
    <label htmlFor="cn">Name</label><input ref={first} id="cn" className="f" value={name} maxLength={40} onChange={e => setName(e.target.value)} />{taken && <p className="fixme">Another category has that name.</p>}
    <span className="lab">Background colour</span><div className="swatches">{COLOURS.map((c, n) => <button type="button" key={c} aria-label={`Colour ${n + 1}`} aria-pressed={c === colour} style={{ background: c }} onClick={() => setColour(c)} />)}</div>
    <div className="bar"><button type="button" className="b soft" disabled={i <= 0} onClick={() => shift(-1)}>Play Earlier</button><button type="button" className="b soft" disabled={i >= quiz.categories.length - 1} onClick={() => shift(1)}>Play Later</button></div>
    <div className="bar end">{quiz.categories.length > 1 && <button type="button" className="b soft del" onClick={() => { saveQuiz({ ...quiz, categories: quiz.categories.filter(c => c.name !== category.name), questions: quiz.questions.filter(q => q.category !== category.name) }); removed(); }}>Delete</button>}<button className="b red" disabled={!clean || taken}>Save</button></div>
  </form></Modal>;
}

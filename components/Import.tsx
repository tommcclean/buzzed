'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { SAMPLE, aiPrompt, quizFromCsv, unwrap, type Imported } from '../lib/csv.ts';
import { TYPES, lines, problem, rightAnswer, type Question } from '../lib/quiz.ts';
import { download } from '../lib/hooks.ts';
import { saveQuiz } from '../lib/store.ts';
import { QuestionForm } from './QuestionForm.tsx';
import { Modal } from './ui.tsx';

const titled = (file: string) => file.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim().replace(/\b[a-z]/g, c => c.toUpperCase()) || 'My Quiz';

export default function Import() {
  const router = useRouter();
  const [got, setGot] = useState<Imported | null>(null), [error, setError] = useState(''), [pasted, setPasted] = useState(''), [over, setOver] = useState(false);
  const [editing, setEditing] = useState<Question | null>(null), [all, setAll] = useState(false);
  const [themes, setThemes] = useState(''), [count, setCount] = useState(20), [copied, setCopied] = useState<'' | 'yes' | 'no'>('');

  const take = (text: string, title: string) => {
    const r = quizFromCsv(unwrap(text), title);
    setError(r.error ?? ''); setGot(r.error ? null : r); setAll(false);
    if (!r.error) requestAnimationFrame(() => document.getElementById('check')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };
  const file = async (f?: File) => {
    if (!f) return;
    if (/\.(xlsx?|numbers)$/i.test(f.name)) return setError('That\u2019s a spreadsheet. Export it as CSV first, then choose the CSV.');
    take(await f.text(), titled(f.name));
  };
  const save = () => { if (got && saveQuiz(got.quiz)) router.push(`/edit/?quiz=${got.quiz.id}`); };
  const change = (q: Question) => { setEditing(q); setGot(g => g && { ...g, quiz: { ...g.quiz, questions: g.quiz.questions.map(x => (x.id === q.id ? q : x)) } }); };
  const copy = () => navigator.clipboard.writeText(aiPrompt(themes, count)).then(() => setCopied('yes'), () => setCopied('no'));

  const broken = got?.quiz.questions.filter(problem) ?? [], fine = got?.quiz.questions.filter(q => !problem(q)) ?? [], n = got?.quiz.questions.length ?? 0;
  return <main className="page">
    <div className="bar top"><h1 className="s g big">Import a CSV</h1><Link className="b line" href="/quizzes/">Back</Link></div>
    <div className="imp"><div className="stack">
      <label className={'drop' + (over ? ' over' : '')} onDragOver={e => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={e => { e.preventDefault(); setOver(false); void file(e.dataTransfer.files[0]); }}>
        <span>Drop your CSV here</span><span className="b red">Choose File</span>
        <input type="file" accept=".csv,text/csv,text/plain,.txt,.tsv" onChange={e => { void file(e.target.files?.[0]); e.target.value = ''; }} /></label>
      {error && <p className="fixme" role="alert">{error}</p>}
      <div className="card-w"><h2 className="s">Or paste it</h2><label htmlFor="paste" className="sr">CSV text</label><textarea id="paste" className="f" rows={3} value={pasted} onChange={e => setPasted(e.target.value)} placeholder="category,type,question,answer,wrong answers,points,seconds" />
        <div className="bar"><button className="b red" disabled={!pasted.trim()} onClick={() => take(pasted, 'My Quiz')}>Read It</button></div></div>
      <div className="card-w"><h2 className="s">New to this?</h2><p>Download the sample file and fill it in. It has one of every question type.</p><div className="bar"><button className="b red" onClick={() => download('buzzed-sample.csv', SAMPLE)}>Download Sample CSV</button></div></div>
      <div className="card-w ai"><h2 className="s">Let an AI write it</h2><p>Copy the prompt into any AI, then paste back what it gives you. Check its answers: AI gets some wrong.</p>
        <label htmlFor="themes">Categories</label><input id="themes" className="f" value={themes} onChange={e => { setThemes(e.target.value); setCopied(''); }} placeholder="90s music, Food, Football" />
        <label htmlFor="count">How many questions</label><select id="count" className="f" value={count} onChange={e => { setCount(Number(e.target.value)); setCopied(''); }}>{[10, 20, 30, 40, 60].map(x => <option key={x}>{x}</option>)}</select>
        <div className="bar"><button className="b dark" onClick={copy}>{copied === 'yes' ? 'Copied' : 'Copy AI Prompt'}</button></div>
        {copied === 'no' && <textarea className="f" readOnly rows={6} aria-label="Prompt to copy" value={aiPrompt(themes, count)} onFocus={e => e.target.select()} />}</div>
    </div>
      <section id="check" className="panel check"><h2 className="s">Check your questions</h2>
        {!got ? <p className="muted">Your questions show up here once you&rsquo;ve chosen a file, so you can check and fix them before they&rsquo;re added.</p> : <>
          <label htmlFor="title">Quiz name</label><input id="title" className="f" value={got.quiz.title} onChange={e => setGot({ ...got, quiz: { ...got.quiz, title: e.target.value } })} />
          <p>{n} {n === 1 ? 'question' : 'questions'} in {got.quiz.categories.length} {got.quiz.categories.length === 1 ? 'category' : 'categories'}. {broken.length ? `${broken.length} ${broken.length === 1 ? 'needs' : 'need'} a look, or ${broken.length === 1 ? 'it' : 'they'} will be skipped when you play.` : 'All ready to play.'}</p>
          {broken.map(q => <div key={q.id} className="warn"><div className="g"><strong>Row {got.rows[q.id]}: {problem(q)!.replace(/^It/, 'it')}</strong><br />{lines(q.text).join(', ') || 'No question'}</div><button className="b red" onClick={() => setEditing(q)}>Fix</button></div>)}
          {fine.slice(0, all ? undefined : 6).map(q => <div key={q.id} className="row"><div className="g"><strong>{lines(q.text).join(', ')}</strong><br /><span className="muted">{q.category}, {TYPES[q.type]}, {rightAnswer(q)}, {q.points} points</span></div><button className="b line" onClick={() => setEditing(q)}>Edit</button></div>)}
          {!all && fine.length > 6 && <div className="row"><span className="g muted">And {fine.length - 6} more</span><button className="b line" onClick={() => setAll(true)}>Show All</button></div>}
          <div className="bar end"><button className="b red" onClick={save}>Import {n} {n === 1 ? 'Question' : 'Questions'}</button></div></>}
      </section></div>
    {editing && <Modal title="Edit Question" close={() => setEditing(null)}><div className="form"><QuestionForm q={editing} set={change} /></div></Modal>}
  </main>;
}

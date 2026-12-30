'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api } from '../lib/online.ts';
import { newId, type Quiz } from '../lib/quiz.ts';
import { saveQuiz } from '../lib/store.ts';
import { Modal } from './ui.tsx';

const IDEAS = ['90s music and films', 'Premier League history', 'Dogs, for kids', 'Harry Potter', 'British seaside'];
export function AiQuiz({ close }: { close: () => void }) {
  const [about, setAbout] = useState(''), [count, setCount] = useState(15), [busy, setBusy] = useState(false), [error, setError] = useState(''), router = useRouter();
  const go = async () => {
    setBusy(true); setError('');
    try {
      const { quiz } = await api<{ quiz: Quiz }>('ai', 'POST', { about, count }), id = newId();
      if (saveQuiz({ ...quiz, id })) router.push(`/edit/?quiz=${id}&ai=1`);
    } catch (e) { setError((e as Error).message); setBusy(false); }
  };
  return <Modal title="Write Me a Quiz" close={close}><form className="form" onSubmit={e => { e.preventDefault(); if (!busy && about.trim().length > 2) void go(); }}>
    <label htmlFor="abt">What should it be about?</label><textarea id="abt" className="f" data-focus rows={2} maxLength={300} value={about} onChange={e => setAbout(e.target.value)} placeholder="90s music, football and food, not too hard" />
    <div className="chips">{IDEAS.map(i => <button type="button" key={i} className="b pick" onClick={() => setAbout(i)}>{i}</button>)}</div>
    <label htmlFor="cnt">How many questions?</label><select id="cnt" className="f" value={count} onChange={e => setCount(Number(e.target.value))}>{[10, 15, 20, 30].map(n => <option key={n} value={n}>{n}</option>)}</select>
    {error && <p className="fixme" role="alert">{error}</p>}
    <p className="hint">You can change, add and delete questions afterwards. AI gets some facts wrong, so check the answers. Up to 10 a day.</p>
    <button className={'b red' + (busy ? ' busy' : '')} disabled={busy || about.trim().length < 3}>{busy ? 'Writing Your Quiz' : 'Write It'}</button></form></Modal>;
}

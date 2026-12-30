'use client';
import { useId } from 'react';
import { TYPES, hasOptions, lines, problem, type Question, type QuestionType } from '../lib/quiz.ts';

const HINTS: Partial<Record<QuestionType, string>> = {
  open: 'In one room, players say it and you decide, so you need to know the answer. Online, they type it.',
  closest: 'Everyone guesses, and the nearest wins.',
  order: 'In one room, players say the order and you tap it in. Online, they tap it themselves.',
  clues: 'Show the clues one at a time. In one room, you decide who is right. Online, they type it.',
};

function Stepper({ label, value, by, max, set, unit = '' }: { label: string; value: number; by: number; max: number; set: (n: number) => void; unit?: string }) {
  return <div className="step"><span className="g">{label}</span><button type="button" aria-label={`Less: ${label}`} onClick={() => set(Math.max(0, value - by))}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14" /></svg></button>
    <output className="s">{label === 'Countdown' && !value ? 'Off' : value + unit}</output><button type="button" aria-label={`More: ${label}`} onClick={() => set(Math.min(max, value + by))}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M12 5v14" /></svg></button></div>;
}

export function QuestionForm({ q, set }: { q: Question; set: (q: Question) => void }) {
  const id = useId(), put = (over: Partial<Question>) => set({ ...q, ...over }), why = problem(q);
  const changeType = (type: QuestionType) => put({
    type,
    answer: type === 'truefalse' ? (/^false$/i.test(q.answer) ? 'False' : 'True') : q.type === 'truefalse' ? '' : type === 'order' ? q.answer : lines(q.answer)[0] ?? '',
  });
  return <>
    <label htmlFor={id + 't'}>Type</label>
    <select id={id + 't'} className="f" value={q.type} onChange={e => changeType(e.target.value as QuestionType)}>{Object.entries(TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
    {HINTS[q.type] && <p className="hint">{HINTS[q.type]}</p>}
    <label htmlFor={id + 'q'}>{q.type === 'clues' ? 'Clues, one per line, hardest first' : q.type === 'truefalse' ? 'Statement' : q.type === 'order' ? 'Which order?' : 'Question'}</label>
    <textarea id={id + 'q'} className="f" rows={3} value={q.text} onChange={e => put({ text: e.target.value })} placeholder={q.type === 'order' ? 'Oldest first' : undefined} />
    {q.type === 'truefalse' ? <><span className="lab" id={id + 'l'}>Right answer</span><div className="two" role="group" aria-labelledby={id + 'l'}>{['True', 'False'].map(x => <button type="button" key={x} className="b pick" aria-pressed={q.answer.toLowerCase() === x.toLowerCase()} onClick={() => put({ answer: x })}>{x}</button>)}</div></>
      : <><label htmlFor={id + 'a'}>{q.type === 'order' ? 'Right order, one per line' : 'Right answer'}</label>
        {q.type === 'order' ? <textarea id={id + 'a'} className="f" rows={4} value={q.answer} onChange={e => put({ answer: e.target.value })} />
          : <input id={id + 'a'} className="f" inputMode={q.type === 'closest' ? 'decimal' : undefined} value={q.answer} onChange={e => put({ answer: e.target.value })} />}</>}
    {hasOptions(q.type) && <><label htmlFor={id + 'w'}>Wrong answers, one per line</label>
      <textarea id={id + 'w'} className="f" rows={3} value={q.wrong.join('\n')} onChange={e => put({ wrong: e.target.value.split('\n') })} onBlur={() => put({ wrong: q.wrong.map(w => w.trim()).filter(Boolean) })} /></>}
    <Stepper label="Points" value={q.points} by={5} max={1000} set={points => put({ points })} />
    <Stepper label="Countdown" value={q.seconds} by={5} max={600} unit="s" set={seconds => put({ seconds })} />
    {why && (q.text || q.answer) && <p className="fixme">{why}.</p>}
  </>;
}

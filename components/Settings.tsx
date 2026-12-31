'use client';
import { PENALTIES, penaltyOf, type Penalty } from '../lib/game.ts';
import { useStored } from '../lib/store.ts';
import { MusicSettings } from './Music.tsx';
import { Modal } from './ui.tsx';

const LIMITS = [3, 5, 7, 10, 0], WAITS = [3, 5, 10, 15, 0];
export function useSettings() {
  const [answer, setAnswer] = useStored('answer'), [wait, setWait] = useStored('wait'), [penalty, setPenalty] = useStored('penalty');
  return { value: { answer, wait, penalty: penaltyOf(penalty) }, setAnswer, setWait, setPenalty };
}
export function QuizSettings({ close }: { close: () => void }) {
  const { value: { answer, wait, penalty }, setAnswer, setWait, setPenalty } = useSettings();
  return <Modal title="Quiz Settings" close={close}>
    <div className="form"><label htmlFor="lim">Time to answer after buzzing</label><select id="lim" className="f" value={answer} onChange={e => setAnswer(Number(e.target.value))}>{LIMITS.map(s => <option key={s} value={s}>{s ? `${s} seconds, then frozen out` : 'No limit'}</option>)}</select>
      <label htmlFor="nxt">After a right answer</label><select id="nxt" className="f" value={wait} onChange={e => setWait(Number(e.target.value))}>{WAITS.map(s => <option key={s} value={s}>{s ? `Next question in ${s} seconds` : 'Wait for my tap'}</option>)}</select>
      <label htmlFor="pen">A wrong answer</label><select id="pen" className="f" value={penalty} onChange={e => setPenalty(e.target.value as Penalty)}>{Object.entries(PENALTIES).map(([id, text]) => <option key={id} value={id}>{text}</option>)}</select></div>
    <MusicSettings />
    <div className="bar end"><button className="b red" onClick={close}>Done</button></div></Modal>;
}

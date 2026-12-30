'use client';
import qrcode from 'qrcode-generator';
import { useMemo } from 'react';

export function Qr({ text, label }: { text: string; label: string }) {
  const [size, path] = useMemo(() => {
    const q = qrcode(0, 'M');
    q.addData(text); q.make();
    const n = q.getModuleCount();
    let d = '';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x + 2} ${y + 2}h1v1h-1z`;
    return [n + 4, d];
  }, [text]);
  return <svg className="qr" viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} shapeRendering="crispEdges"><rect width={size} height={size} fill="#fff" /><path d={path} fill="#0b2a20" /></svg>;
}

/** What everyone needs to do, big enough to read from the sofa. */
export function Invite({ code }: { code?: string }) {
  const site = typeof location === 'undefined' ? '' : location.origin, host = site.replace(/^https?:\/\/(www\.)?/, '');
  return <section className="inv"><div className="invi">
    <Qr text={code ? `${site}/join/?code=${code}` : `${site}/buzzer/`} label={code ? `QR code to join game ${code}` : 'QR code for the buzzer'} />
    <div className="invt">
      {code ? <><p>Go to <b>{host}/join</b> and enter</p><p className="s code" aria-label={`Code ${[...code].join(' ')}`}>{code}</p></> : <p className="s code word">Get a Buzzer</p>}
      <ol>{(code
        ? ['Scan the code with your phone\u2019s camera.', 'Pick a name, a face and a noise.', 'Tap I\u2019m Ready. Then buzz and answer on your phone.']
        : ['Scan the code, or go to ' + host + '/buzzer.', 'Pick a noise. Volume up, silent mode off.', 'Buzz, then say your answer out loud.']).map(x => <li key={x}>{x}</li>)}</ol>
    </div></div></section>;
}

import { useRef, useState } from 'react';
import { Check, Clock3, Copy, Eye, FileText, Sparkles, TriangleAlert, Upload } from 'lucide-react';
import { api } from '../lib/api.js';
import { fmtDate, label, plural } from '../lib/format.js';
import { Button, Meter, Modal } from './ui.jsx';
import { useAction, useFeedback } from './feedback.jsx';

export function CopyButton({ text, children = 'Copy' }) {
  const { toast, fail } = useFeedback();
  return <Button icon={Copy} small onClick={() => navigator.clipboard.writeText(text).then(() => toast('Copied'), () => fail({ message: 'Your browser blocked copying. Select the text and copy it yourself.' }))}>{children}</Button>;
}

/** Shows a one-time link once. Staff pass it on; nothing is sent automatically. */
export function LinkDialog({ title, url, name, days = 7, onClose, children }) {
  return (
    <Modal title={title} onClose={onClose} footer={<Button kind="primary" onClick={onClose}>Done</Button>}>
      {children}
      <p className="text-ink-2">Give {name} this link to choose a password. It works once, expires in {plural(days, 'day')}, and is not shown again.</p>
      <div className="mt-4 flex flex-wrap items-center gap-3 rounded-control bg-surface-2 p-3.5 dark:bg-silver"><span className="min-w-0 flex-1 text-[14px] break-all">{url}</span><CopyButton text={url}>Copy link</CopyButton></div>
    </Modal>
  );
}

/** Says plainly whether text came from Gemini or from built-in rules. */
export const AiSource = ({ source, dark }) => <p className={`flex items-start gap-2 text-[13.5px] ${dark ? 'text-on-dark-2' : 'text-muted'}`}><Sparkles className="mt-[2px] size-4" aria-hidden />{source === 'gemini' ? 'Written by Gemini from recorded data. Check it before relying on it.' : 'Written from recorded data by built-in rules. Gemini was not used.'}</p>;

/** Labelled bars with visible values, so no legend or colour is needed to read them. */
export function BarList({ rows, max, tone = 'steel', className = 'space-y-4' }) {
  const top = max ?? Math.max(1, ...rows.map((r) => r.value));
  return <ul className={className}>{rows.map((r) => <li key={r.label}><div className="mb-1.5 flex items-baseline justify-between gap-3 text-[14.5px]"><span className="min-w-0 font-medium">{r.label}{r.note && <span className="font-normal text-muted">, {r.note}</span>}</span><b className="whitespace-nowrap tabular-nums">{r.text ?? r.value}</b></div><Meter value={r.value} max={top} tone={r.tone ?? tone} label={r.label} className="h-1.5" /></li>)}</ul>;
}

/* ---------- Private documents ---------- */
const DOCS = ['ID_PROOF', 'ADDRESS_PROOF', 'AGE_PROOF', 'PHOTO', 'LEARNER_LICENCE', 'DRIVING_LICENCE', 'OTHER'];
const PAPER = { VERIFIED: ['bg-good-soft text-good', Check, 'Verified'], PENDING: ['bg-warn-soft text-warn', Clock3, 'Being checked'], REJECTED: ['bg-bad-soft text-bad', TriangleAlert, 'Needs a new copy'] };
const MAX = 5 * 1024 * 1024;

export function Documents({ learnerId, documents, status, review, onChange }) {
  const [type, setType] = useState(status.missing[0] ?? 'ID_PROOF');
  const [reject, setReject] = useState(null);
  const [over, setOver] = useState(false);
  const input = useRef(null);
  const { fail } = useFeedback();
  const [run, busy] = useAction();
  const upload = async (file) => {
    if (!file) return;
    if (file.size > MAX) { fail({ message: `${file.name} is over 5 MB. Choose a smaller file.` }); input.current.value = ''; return; }
    const body = new FormData();
    body.append('type', type); body.append('file', file);
    if (await run(() => api.post(`/learners/${learnerId}/documents`, body), `${label(type)} uploaded`)) onChange();
    if (input.current) input.current.value = '';
  };
  const open = (d) => {
    const tab = window.open('', '_blank'); // opened now, so the pop-up blocker allows it
    run(async () => {
      try {
        const blob = await api.get(`/learners/${learnerId}/documents/${d.id}/file`, { responseType: 'blob' });
        const url = URL.createObjectURL(blob);
        if (tab) tab.location = url; else window.location.assign(url);
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      } catch (e) {
        tab?.close();
        throw e.status === 404 ? new Error('This file is missing from storage. Ask for it to be uploaded again.') : e;
      }
    });
  };
  const decide = async (d, body, done) => { if (await run(() => api.patch(`/learners/${learnerId}/documents/${d.id}`, body), done)) { setReject(null); onChange(); } };
  // One row for each paper the school needs, with its newest file. Anything else that was uploaded is listed underneath.
  const newest = [...documents].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const needed = status.items.map((i) => [i, newest.find((d) => d.type === i.type && d.status === i.status)]);
  const others = newest.filter((d) => !needed.some(([, x]) => x === d));
  const actions = (d) => (
    <span className="flex flex-wrap gap-2">
      <Button small icon={Eye} title={d.fileName} aria-label={`View ${label(d.type)}`} onClick={() => open(d)}>View</Button>
      {review && d.status === 'PENDING' && <><Button small onClick={() => setReject(d)}>Reject</Button><Button small kind="primary" icon={Check} busy={busy} onClick={() => decide(d, { status: 'VERIFIED' }, 'Document verified')}>Verify</Button></>}
    </span>
  );
  const row = (key, type, state, d) => {
    const [tone, Icon, text] = PAPER[state] ?? ['bg-silver text-ink-2', FileText, 'Not uploaded yet'];
    return (
      <li key={key} className="flex min-h-16 flex-wrap items-center gap-x-4 gap-y-2.5 border-b border-divider py-2.5">
        <span className="flex min-w-0 flex-1 basis-44 items-center gap-3"><span aria-hidden className={`grid size-9 shrink-0 place-items-center rounded-full ${tone}`}><Icon className="size-[18px]" strokeWidth={2.2} /></span><span className="min-w-0"><b className="block">{label(type)}</b><span className="block text-[13.5px] text-muted">{text}{d && `, added ${fmtDate(d.createdAt)}`}</span>{state === 'REJECTED' && d?.reviewNote && <span className="block text-[13.5px] text-bad">{d.reviewNote}</span>}</span></span>
        {d && actions(d)}{(!d || state === 'REJECTED') && <Button small icon={Upload} busy={busy} aria-label={`Upload ${label(type)}`} onClick={() => { setType(type); input.current.click(); }}>Upload</Button>}
      </li>
    );
  };
  return (
    <>
      <div className="@container">
        <ul className="grid grid-cols-1 gap-x-10 @3xl:grid-cols-2">{needed.map(([i, d]) => row(i.type, i.type, i.status, d))}</ul>
        {others.length > 0 && <><h3 className="mt-6 mb-1 text-[16px]">Other files</h3><ul className="grid grid-cols-1 gap-x-10 @3xl:grid-cols-2">{others.map((d) => row(d.id, d.type, d.status, d))}</ul></>}
      </div>
      <div onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); upload(e.dataTransfer.files[0]); }} className={`mt-5 flex flex-wrap items-end gap-3 rounded-[14px] border-2 border-dashed p-4 transition-colors duration-150 ${over ? 'border-vermilion bg-brand-wash' : 'border-line-strong bg-surface-2 dark:bg-transparent'}`}>
        <label className="min-w-[180px] flex-1"><span className="mb-1.5 block text-[14px] font-semibold">Upload a document</span><select className="field" value={type} onChange={(e) => setType(e.target.value)}>{DOCS.map((t) => <option key={t} value={t}>{label(t)}</option>)}</select></label>
        <input ref={input} type="file" aria-label="Choose a document" accept="application/pdf,image/png,image/jpeg" className="sr-only" tabIndex={-1} onChange={(e) => upload(e.target.files[0])} />
        <Button kind="dark" icon={Upload} busy={busy} className="min-h-[46px]" onClick={() => input.current.click()}>Choose file</Button>
        <p className="w-full text-[13.5px] text-muted">PDF, PNG or JPG, up to 5 MB. You can also drop a file here.</p>
      </div>
      {reject && <RejectDialog doc={reject} busy={busy} onClose={() => setReject(null)} onReject={(reviewNote) => decide(reject, { status: 'REJECTED', reviewNote }, 'Document rejected')} />}
    </>
  );
}
function RejectDialog({ doc, busy, onClose, onReject }) {
  const [note, setNote] = useState('');
  return <Modal size="sm" title={`Reject this ${label(doc.type)}?`} onClose={onClose} footer={<><Button onClick={onClose}>Go back</Button><Button kind="danger" disabled={!note.trim()} busy={busy} onClick={() => onReject(note)}>Reject document</Button></>}><label><span className="mb-1.5 block text-[14px] font-semibold">What should the learner fix?</span><textarea className="field" rows={3} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="The photo is blurred. Please upload a clearer scan." /></label></Modal>;
}

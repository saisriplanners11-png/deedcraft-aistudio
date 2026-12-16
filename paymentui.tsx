import { formatDeedAmount } from './deed-money';
import { formatDeedPartyName } from './place-names';
import React, { useEffect, useId, useRef, useState } from 'react';
import { FieldIssueHint, useFieldIssue } from './field-issues';
import { PlacementAnchor, PlacementSlot } from './template-placement-context';
import { FileUp, Trash2 } from 'lucide-react';
import { css } from './css';
import { titleCasePlaceName } from './place-names';
import { C, Button, ExtractDialog, formatMoneyInput, type ProgressStep } from './ui';
import { words } from './logic';
import {
  MODES, modeSpec, extractPayment, tdsOn, netOf, type Payment, type PayMode,
} from './payments';

const money = (v: number) => '₹' + formatDeedAmount(v.toFixed(2));

/** A bare labelled input in the register style, for records that are not form fields. */
function PInput({
  label, value, onChange, type = 'text', hint, mono, span = 1, filled, error, fieldId,
}: {
  label: string;
  fieldId?: string;
  value: string;
  onChange: (v: string) => void;
  type?: 'text' | 'number' | 'money' | 'date';
  hint?: string;
  mono?: boolean;
  span?: number;
  /** True when the value came off the uploaded instrument. */
  filled?: boolean;
  error?: string;
}) {
  const hintId = useId();
  const errorId = useId();
  const feedback = useFieldIssue(fieldId);
  const missing = !value.trim() && (feedback.issue || fieldId === 'amount');
  const message = feedback.show && missing ? 'Enter a value.' : undefined;
  return (
    <PlacementAnchor sectionId="payment-records" fieldId={fieldId || label}><label className="deed-field payment-field" data-field-issue={message ? true : undefined} data-deed-field={fieldId} style={css(`grid-column:span ${span};display:flex;flex-direction:column;gap:5px;min-width:0`)}>
      <span style={css('display:flex;align-items:baseline;gap:7px;flex-wrap:wrap')}>
        <span style={css(`font-size:9px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:${C.mutedSoft}`)}>
          {label}
        </span>
        {filled ? (
          <span style={css(`font-size:8.5px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:${C.green};border:1px solid ${C.greenLine};background:${C.greenBg};padding:1px 5px`)}>
            Instrument
          </span>
        ) : null}
      </span>
      <input placeholder={label}
        type={type === 'money' ? 'text' : type}
        inputMode={type === 'money' ? 'decimal' : undefined}
        value={type === 'money' ? formatMoneyInput(value) : value}
        onChange={e => {
          if (type !== 'money') {
            onChange(fieldId === 'bank' || fieldId === 'branch' ? titleCasePlaceName(e.target.value, true) : e.target.value);
            return;
          }
          const raw = e.target.value.replace(/,/g, '');
          if (raw === '' || /^\d*\.?\d*$/.test(raw)) onChange(raw);
        }}
        aria-label={label}
        onBlur={missing ? feedback.onBlur : undefined}
        aria-invalid={message || error ? true : undefined}
        aria-describedby={[hint ? hintId : '', message || error ? errorId : ''].filter(Boolean).join(' ') || undefined}
        style={css(
          `padding:7px 2px;border:0;border-bottom:1px solid ${C.goldLight};background:transparent;font-size:13.5px;color:${C.ink};outline:none` +
            (mono || type === 'number' || type === 'money' ? `;font-family:${C.mono}` : '')
        )}
      />
      {message && <FieldIssueHint id={errorId}>{message}</FieldIssueHint>}
      {!message && error && <span id={errorId} className="payment-field-error" role="alert">{error}</span>}
      {hint ? <span id={hintId} style={css(`font-size:10.5px;color:${C.mutedSoft}`)}>{hint}</span> : null}
    </label></PlacementAnchor>
  );
}

type PaymentPartyOption = { id: string; name: string };

function paymentPartyNames(options: PaymentPartyOption[]) {
  const names = options.map(option => formatDeedPartyName(option.name));
  if (names.length <= 1) return names[0] || '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

function PaymentPartyField({ fieldId, label, value, partyIds, options, onChange }: {
  fieldId: 'payer' | 'payee';
  label: string;
  value: string;
  partyIds?: string;
  options: PaymentPartyOption[];
  onChange: (value: string, partyIds: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const searchId = useId();
  const hintId = useId();
  const feedback = useFieldIssue(fieldId);
  const issue = feedback.show && feedback.issue && !value.trim();
  const savedOptions = (partyIds || '').split(',').flatMap(id => options.filter(option => option.id === id));
  const formattedValue = formatDeedPartyName(value);
  const legacyMatches = options.filter(option => formatDeedPartyName(option.name) === formattedValue);
  const selected = partyIds
    ? paymentPartyNames(savedOptions) === formattedValue ? savedOptions : []
    : legacyMatches.length === 1 ? legacyMatches : [];
  const typedName = query.trim();
  const searchName = formatDeedPartyName(typedName).toLocaleLowerCase('en-IN');
  const visibleOptions = options.filter(option => formatDeedPartyName(option.name).toLocaleLowerCase('en-IN').includes(searchName));
  const canKeepTypedName = !!typedName && !visibleOptions.some(option => formatDeedPartyName(option.name).toLocaleLowerCase('en-IN') === searchName);
  function closeMenu() {
    setOpen(false);
    setQuery('');
  }

  function keepTypedName() {
    if (!canKeepTypedName) return;
    onChange(typedName, '');
    closeMenu();
  }

  return <div className="payment-party-field" data-field-issue={issue ? true : undefined} data-deed-field={fieldId}>
    <PlacementAnchor sectionId="payment-records" fieldId={fieldId}>
      <fieldset className="payment-party-options" onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          if (feedback.issue && !value.trim()) feedback.onBlur();
          closeMenu();
        }
      }} onKeyDown={event => {
        if (event.key === 'Escape' && open) {
          event.preventDefault();
          event.currentTarget.querySelector('input')?.focus();
          closeMenu();
        }
      }}>
        <legend>{label}</legend>
        <div className="payment-party-dropdown deed-field">
          <input type="search" aria-label={`Search or enter ${label} names`} placeholder="Search or enter names"
            aria-invalid={!!issue || undefined} aria-describedby={issue ? hintId : undefined}
            aria-controls={open ? searchId : undefined} title={formattedValue || undefined}
            value={open ? query : formattedValue}
            onFocus={() => setOpen(true)}
            onClick={() => setOpen(true)}
            onChange={event => { setQuery(titleCasePlaceName(event.target.value, true)); setOpen(true); }}
            onKeyDown={event => {
              if ((event.key === 'ArrowDown' || event.key === 'Enter') && !open) {
                event.preventDefault();
                setOpen(true);
              } else if (event.key === 'Enter' && canKeepTypedName && !event.nativeEvent.isComposing) {
                event.preventDefault();
                keepTypedName();
              }
            }} />
          {issue && <FieldIssueHint id={hintId}>Enter a name.</FieldIssueHint>}
          {open && <div id={searchId} className="payment-party-menu">
            {visibleOptions.map(option => {
              const checked = selected.some(item => item.id === option.id);
              return <button key={option.id} type="button" aria-pressed={checked} onClick={() => {
                const ids = new Set(selected.map(item => item.id));
                if (checked) ids.delete(option.id);
                else ids.add(option.id);
                const next = options.filter(item => ids.has(item.id));
                onChange(paymentPartyNames(next), next.map(item => item.id).join(','));
                setQuery('');
              }}><span aria-hidden="true">{checked ? '✓' : ''}</span>{formatDeedPartyName(option.name)}</button>;
            })}
            {!visibleOptions.length && <small>{typedName ? 'No matching parties.' : 'No named parties entered yet.'}</small>}
            {canKeepTypedName && <button type="button" onClick={keepTypedName}>Keep “{typedName}”</button>}
          </div>}
        </div>
      </fieldset>
    </PlacementAnchor>
  </div>;
}

function Check({
  on, onToggle, label, note, tone = 'ink',
}: {
  on: boolean;
  onToggle: (v: boolean) => void;
  label: string;
  note?: string;
  tone?: 'ink' | 'gold';
}) {
  return (
    <label className="payment-option"
      style={css(
        `display:flex;align-items:flex-start;gap:8px;cursor:pointer;padding:6px 9px;` +
        (tone === 'gold'
          ? `border:1px solid ${on ? C.gold : C.goldLight};background:${C.goldBg}`
          : `border:1px solid ${on ? C.ink : 'transparent'}`)
      )}
    >
      <input type="checkbox" checked={on} onChange={e => onToggle(e.target.checked)} style={css('margin-top:2px')} />
      <span style={css('display:flex;flex-direction:column;gap:2px')}>
        <span style={css(`font-size:11px;font-weight:700;letter-spacing:.04em;color:${tone === 'gold' ? C.gold : C.ink}`)}>{label}</span>
        {note ? <span style={css(`font-size:10px;color:${C.mutedSoft}`)}>{note}</span> : null}
      </span>
    </label>
  );
}

/** The mode strip. Switching mode keeps whatever has already been typed. */
function ModeTabs({ mode, onPick }: { mode: PayMode; onPick: (m: PayMode) => void }) {
  return (
    <div className="payment-mode-tabs" role="group" aria-label="Payment method" style={css('display:flex;flex-wrap:wrap;gap:0;border:1px solid ' + C.goldLight)}>
      {MODES.map(m => {
        const on = m.key === mode;
        return (
          <button
            key={m.key}
            type="button"
            onClick={() => onPick(m.key)}
            aria-pressed={on}
            className={on ? undefined : 'hv3'}
            style={css(
              `padding:7px 13px;border:0;border-right:1px solid ${C.goldLight};cursor:pointer;` +
              `font-size:11px;font-weight:700;letter-spacing:.04em;` +
              (on ? `background:${C.ink};color:${C.ground}` : `background:transparent;color:${C.body}`)
            )}
          >
            {m.label}
          </button>
        );
      })}
    </div>
  );
}

/**
 * One payment. The instrument can be photographed and read, or typed; either
 * way the same record is edited, and the fields shown follow the mode.
 */
export function PaymentCard({
  index, payment, vendors, vendees, onPatch, onRemove, canRemove,
}: {
  index: number;
  payment: Payment;
  vendors: PaymentPartyOption[];
  vendees: PaymentPartyOption[];
  onPatch: (patch: Partial<Payment>) => boolean | void;
  onRemove: () => void;
  canRemove: boolean;
}) {
  const spec = modeSpec(payment.mode);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [names, setNames] = useState<string[]>([]);
  const [steps, setSteps] = useState<ProgressStep[]>([]);
  const [result, setResult] = useState('');
  const [error, setError] = useState('');
  const [audit, setAudit] = useState<{ found: string[]; notFound: string[]; unreadable: string } | null>(null);
  const [over, setOver] = useState(false);
  const [amountError, setAmountError] = useState('');
  const proofInput = useRef<HTMLInputElement>(null);
  const readController = useRef<AbortController | null>(null);
  useEffect(() => () => readController.current?.abort(), []);

  const amount = Number(payment.amount) || 0;

  async function onFiles(files: File[]) {
    readController.current?.abort();
    const controller = new AbortController();
    readController.current = controller;
    setBusy(true);
    setError('');
    setResult('');
    setAudit(null);
    setNames(files.map(f => f.name));
    setSteps([{ title: `Reading the ${spec.label.toLowerCase()}`, state: 'running' }]);
    setOpen(true);
    try {
      const { values: read, detectedMode, unreadable } = await extractPayment(payment.mode, files, controller.signal);
      if (controller.signal.aborted || readController.current !== controller) return;
      const values = Object.fromEntries(Object.entries(read).filter(([key, value]) => {
        const previous = payment[key as keyof Payment];
        return !previous || previous === value || payment.filled?.includes(key);
      })) as Partial<Payment>;
      const keys = Object.keys(values);
      const expected = ['amount', ...(spec.shows.ref ? ['refNo'] : []), ...(spec.shows.bank ? ['bank'] : []), ...(spec.shows.branch ? ['branch'] : []), 'date', ...(spec.shows.parties ? ['payer', 'payee'] : [])];
      const label = (key: string) => ({ amount: 'Amount', refNo: spec.refLabel, bank: spec.bankLabel || 'Bank', branch: spec.branchLabel || 'Branch', date: 'Date', payer: 'Vendee', payee: 'Vendor' } as Record<string, string>)[key] || key;
      setAudit({ found: keys.map(label), notFound: expected.filter(key => !keys.includes(key)).map(label), unreadable });
      // persist which fields were filled by this instrument so they can be
      // treated as read-only across the app
      const prevFilled = payment.filled ?? [];
      const newFilled = Array.from(new Set([...prevFilled, ...keys]));
      if (onPatch({ ...values, docName: files.map(f => f.name).join(', '), filled: newFilled }) === false) {
        throw new Error('The extracted payment would exceed the final sale consideration. Correct the amount or consideration first.');
      }
      setSteps([{ title: `Reading the ${spec.label.toLowerCase()}`, state: 'done', filled: keys.length }]);

      const bits: string[] = [];
      bits.push(keys.length ? `${keys.length} details filled` : 'nothing could be filled');
      if (detectedMode) bits.push(`this looks like a ${modeSpec(detectedMode).label} — check the mode above`);
      if (unreadable) bits.push(unreadable);
      setResult(bits.join(' · '));
      if (!keys.length && unreadable) setError(unreadable);
    } catch (e: any) {
      if (readController.current !== controller) return;
      setError(controller.signal.aborted ? 'Reading cancelled. Upload again or enter the payment details.' : e?.message || String(e));
      setSteps([{ title: `Reading the ${spec.label.toLowerCase()}`, state: 'pending' }]);
    } finally {
      if (readController.current === controller) { readController.current = null; setBusy(false); }
    }
  }

  const take = (list: FileList | null) => {
    const files = Array.from(list || []);
    if (files.length && !busy) void onFiles(files);
  };

  const set = (k: keyof Payment) => (v: string) => {
    const prevFilled = payment.filled ?? [];
    const remaining = prevFilled.filter(f => f !== k);
    const patch: any = {};
    // dynamic key assignment
    // eslint-disable-next-line @typescript-eslint/ban-ts-comment
    // @ts-ignore
    patch[k] = v;
    patch.filled = remaining;
    if (onPatch(patch) === false) setAmountError('This amount would make the payment total exceed the sale consideration. The previous value has been kept.');
    else if (k === 'amount') setAmountError('');
  };
  const setParty = (field: 'payer' | 'payee') => (name: string, ids: string) => {
    onPatch({
      [field]: name,
      [`${field}PartyIds`]: ids,
      filled: (payment.filled ?? []).filter(key => key !== field),
    });
  };

  return (
    <div className="payment-record" style={css(`background:${C.paper};border:1px solid ${C.rule};border-left:3px solid ${C.gold}`)}>
      <ExtractDialog
        open={open}
        label={`${spec.label} — payment ${index + 1}`}
        fileNames={names}
        steps={steps}
        error={error}
        result={busy ? '' : result}
        onClose={() => setOpen(false)}
        onCancel={() => { readController.current?.abort(); setBusy(false); setError('Reading cancelled. Upload again or enter the payment details.'); }}
      />

      {/* header: which payment, how it was made, and whether it is an advance */}
      <div className="payment-record-heading" style={css(`display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding:11px 14px;border-bottom:1px solid ${C.rule};background:${C.ground}`)}>
        <div className="payment-record-title"><span className="payment-number" style={css(`flex:none;width:22px;height:22px;background:${C.ink};color:${C.ground};font-family:${C.mono};font-size:11px;display:flex;align-items:center;justify-content:center`)}>
          {index + 1}
        </span><div><h3>Payment {index + 1}</h3><small>{spec.label}{payment.advance ? ' · Advance / token' : ''}</small></div></div>
        <span style={css('margin-left:auto;display:flex;align-items:center;gap:8px')}>
          <Check
            on={payment.advance}
            onToggle={v => onPatch({ advance: v })}
            label="Advance / token payment"
          />
          <button
            type="button"
            onClick={onRemove}
            disabled={!canRemove}
            title="Remove this payment"
            aria-label={`Remove payment ${index + 1}`}
            style={css(
              `padding:5px 9px;border:1px solid ${C.goldLight};background:transparent;font-size:12px;` +
              `color:${C.muted};cursor:${canRemove ? 'pointer' : 'not-allowed'};opacity:${canRemove ? '1' : '.4'}`
            )}
          >
            <Trash2 size={16} aria-hidden="true" />
          </button>
        </span>
      </div>

      <div className="payment-method-row"><span>Payment method</span><ModeTabs mode={payment.mode} onPick={m => onPatch({ mode: m, filled: [] })} /></div>
      {/* the instrument itself */}
      <div
        className={`payment-upload${over ? ' is-dragging' : ''}`} aria-busy={busy}
        onDragOver={e => { e.preventDefault(); if (!busy) setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={e => { e.preventDefault(); setOver(false); take(e.dataTransfer.files); }}
        style={css(
          `display:flex;align-items:center;gap:12px;margin:14px;padding:11px 14px;` +
          `border:1px dashed ${over || busy ? C.gold : C.goldLight};background:${over ? C.goldBg : C.ground};` +
          `cursor:${busy ? 'progress' : 'pointer'}`
        )}
      >
        <span className="payment-upload-icon"><FileUp size={22} aria-hidden="true" /></span>
        <span style={css('display:flex;flex-direction:column;gap:2px;min-width:0')}>
          <span style={css(`font-family:${C.serif};font-size:13.5px;font-weight:600;color:${busy ? C.gold : C.ink}`)}>
            {busy ? 'Reading…' : payment.docName || `Upload the ${spec.label.toLowerCase()} — its details are read and filled in below`}
          </span>
          <span style={css(`font-size:10.5px;color:${C.mutedSoft}`)}>{spec.docLabel}</span>
        </span>
        <input ref={proofInput} type="file" multiple accept={spec.accept} disabled={busy}
               onChange={e => { take(e.target.files); e.currentTarget.value = ''; }}
               style={css('display:none')} />
        <button type="button" className="payment-proof-button" disabled={busy} onClick={() => proofInput.current?.click()}>{busy ? 'Reading proof…' : 'Choose payment proof'}</button>
      </div>

      {audit && !busy ? (
        <div className="payment-audit" style={css(`margin:0 14px 14px;padding:10px 12px;border:1px solid ${C.rule};background:${C.ground};font-size:10.5px;line-height:1.55`)}>
          <b style={css(`font-size:9px;letter-spacing:.08em;text-transform:uppercase`)}>Payment extraction audit</b>
          <div style={css(`margin-top:4px;color:${C.green}`)}><b>Verified:</b> {audit.found.length ? audit.found.join(', ') : 'None'}</div>
          {audit.notFound.length ? <div style={css(`margin-top:4px;color:${C.mutedSoft}`)}><b>Not verified:</b> {audit.notFound.join(', ')}. The fields were left blank instead of guessed.</div> : null}
          {audit.unreadable ? <div style={css(`margin-top:4px;color:${C.mutedSoft}`)}><b>Reader note:</b> {audit.unreadable}</div> : null}
        </div>
      ) : null}

      {/* particulars */}
      <div className="payment-fields" style={css('padding:0 14px 14px;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px 18px')}>
        <PInput fieldId="amount" label="Amount (₹)" error={amountError} type="money" value={payment.amount} onChange={set('amount')} filled={(payment.filled ?? []).includes('amount')} />
        {spec.shows.ref ? (
          <PInput fieldId="refNo" label={spec.refLabel} value={payment.refNo} onChange={set('refNo')} hint={spec.refHint} mono filled={(payment.filled ?? []).includes('refNo')} />
        ) : null}
        {spec.shows.bank ? (
          <PInput fieldId="bank" label={spec.bankLabel || 'Bank'} value={payment.bank} onChange={set('bank')} filled={(payment.filled ?? []).includes('bank')} />
        ) : null}
        {spec.shows.branch ? (
          <PInput fieldId="branch" label={spec.branchLabel || 'Branch'} value={payment.branch} onChange={set('branch')} filled={(payment.filled ?? []).includes('branch')} />
        ) : null}
        <PInput fieldId="date" label="Date" type="date" value={payment.date} onChange={set('date')} filled={(payment.filled ?? []).includes('date')} />
        {spec.shows.parties ? (
          <>
            <PaymentPartyField fieldId="payer" label="Vendee (purchaser)" value={payment.payer} partyIds={payment.payerPartyIds} options={vendees} onChange={setParty('payer')} />
            <PaymentPartyField fieldId="payee" label="Vendor (seller)" value={payment.payee} partyIds={payment.payeePartyIds} options={vendors} onChange={setParty('payee')} />
          </>
        ) : null}
        <PlacementSlot sectionId="payment-records" />
      </div>

      {/* what this payment comes to */}
      <div className="payment-record-footer" style={css(`display:flex;align-items:center;gap:14px;flex-wrap:wrap;padding:10px 14px;border-top:1px solid ${C.ruleSoft};background:${C.paper}`)}>
        <Check
          on={payment.tds}
          onToggle={v => onPatch({ tds: v })}
          tone="gold"
          label="1% TDS (s.194-IA)"
          note="Mandatory where the consideration is ₹50 lakh or more"
        />
        <span style={css(`font-size:11px;color:${C.body};min-width:0;flex:1`)}>
          {amount ? words(amount) : 'Enter the amount to see it in words.'}
        </span>
        <span className="payment-net" style={css(`font-family:${C.mono};font-size:11.5px;color:${C.ink};white-space:nowrap`)}>
          {payment.tds ? `TDS ${money(tdsOn(payment))} · ` : ''}
          Net paid {amount ? money(netOf(payment)) : '—'}
        </span>
      </div>
    </div>
  );
}

/** The add-a-payment strip: one button per mode, so the next row starts right. */
export function AddPayment({ onAdd, remaining }: { onAdd: (m: PayMode) => void; remaining: string }) {
  return (
    <div className="add-payment" style={css(`display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:12px 14px;border:1px dashed ${C.goldLight};background:${C.ground}`)}>
      <span style={css(`font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:${C.mutedSoft}`)}>
        Add a payment
      </span>
      {MODES.map(m => (
        <Button key={m.key} kind="gold" onClick={() => onAdd(m.key)}>+ {m.label}</Button>
      ))}
      {remaining ? (
        <span style={css(`margin-left:auto;font-family:${C.mono};font-size:11.5px;color:${C.gold}`)}>{remaining}</span>
      ) : null}
    </div>
  );
}

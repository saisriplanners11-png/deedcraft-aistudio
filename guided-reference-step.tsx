import React, { useEffect, useRef, useState } from 'react';
import type { PlanDocument } from './step13-reference-plan/src/types';
import { samePlan } from './step13-reference-plan/src/draft-sync';
import { isGuidedPlan } from './guided-reference-integration';

export function GuidedReferenceStep({ draftId, scheduleId, seed, doc, selected, onChange, onUse, theme = 'light' }: {
  draftId: string; scheduleId: string; seed: PlanDocument; doc?: PlanDocument; selected: boolean;
  onChange: (doc: PlanDocument) => void; onUse: (svg: string) => void; theme?: 'light' | 'dark';
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [sessionId] = useState(() => crypto.randomUUID());
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);
  const revision = useRef(0);
  const lastSeed = useRef<PlanDocument | undefined>(undefined);
  const latest = useRef({ seed, doc, theme, onChange, onUse });
  latest.current = { seed, doc, theme, onChange, onUse };

  const send = (type: string, payload: object = {}) => frame.current?.contentWindow?.postMessage({
    type, draftId, scheduleId, sessionId, ...payload,
  }, window.location.origin);
  const sendSeed = () => {
    const { seed, doc } = latest.current;
    lastSeed.current = seed;
    send('deedcraft:guided-plan-seed', { revision: ++revision.current, seed, doc: doc || seed });
  };
  useEffect(() => {
    if (lastSeed.current && !samePlan(lastSeed.current, seed)) sendSeed();
  }, [seed]);
  useEffect(() => send('deedcraft:guided-plan-theme', { theme }), [theme]);

  useEffect(() => {
    const receive = (event: MessageEvent) => {
      const data = event.data;
      if (event.origin !== window.location.origin || event.source !== frame.current?.contentWindow
        || data?.draftId !== draftId || data?.scheduleId !== scheduleId || data?.sessionId !== sessionId) return;
      if (data.type === 'deedcraft:guided-plan-ready') {
        sendSeed();
        setReady(true);
        send('deedcraft:guided-plan-theme', { theme: latest.current.theme });
        return;
      }
      if (data.revision !== revision.current || !samePlan(lastSeed.current, latest.current.seed)) return;
      if (data.type === 'deedcraft:guided-plan-change' && isGuidedPlan(data.doc)
        && !samePlan(data.doc, latest.current.doc || latest.current.seed)) {
        latest.current.doc = data.doc;
        latest.current.onChange(data.doc);
      }
      if (data.type === 'deedcraft:guided-plan-use' && typeof data.png === 'string'
        && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(data.png)
        && Number.isFinite(data.width) && Number.isFinite(data.height) && data.width > 0 && data.height > 0
        && samePlan(data.doc, latest.current.doc || latest.current.seed)) {
        const size = 'width="' + data.width + '" height="' + data.height + '"';
        latest.current.onUse('<svg xmlns="http://www.w3.org/2000/svg" ' + size + ' viewBox="0 0 ' + data.width + ' ' + data.height + '"><image ' + size + ' href="' + data.png + '" /></svg>');
        setError('');
      }
      if (data.type === 'deedcraft:guided-plan-error') setError(String(data.error || 'Could not prepare the plan.'));
    };
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, [draftId, scheduleId, sessionId]);
  return <>
    <div className="plan-workspace-actions">
      <button className="primary" disabled={!ready} onClick={() => send('deedcraft:guided-plan-request-use', { revision: revision.current })}>Use this plan in deed</button>
      {selected && <span role="status">This generator plan is selected for this schedule.</span>}
    </div>
    {error && <p role="alert">{error}</p>}
    <iframe className="plan-workspace-frame" ref={frame} title="Property Plan"
      src={'/step13-reference-plan/index.html?' + new URLSearchParams({ draftId, scheduleId, sessionId })}
      onLoad={() => { if (!lastSeed.current) send('deedcraft:guided-plan-handshake'); }}
      style={{ display: 'block', width: '100%', minHeight: 900, height: 'calc(100vh - 170px)', border: 0, background: 'var(--dc-ground)' }} />
  </>;
}

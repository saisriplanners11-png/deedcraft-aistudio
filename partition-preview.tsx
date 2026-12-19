import { useEffect, useState } from 'react';
import type { AppState } from './logic';
import type { DeedTemplateSource } from './docx';

export function PartitionPreview({
  state,
  source,
}: {
  state: AppState;
  source: DeedTemplateSource;
}) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    let current = true;
    setText('');
    setError('');
    void Promise.all([import('./partition-template'), import('./docx')])
      .then(async ([partition, docx]) => {
        const bytes = source.kind === 'built-in' ? undefined : await docx.templateBytes(source);
        const result = state.saleFlow === 'grouped' && state.deedType === 'Sale' ? (await (await import('./sale-grouped-template')).renderGroupedSale(state)).result : await partition.renderPartitionDeed(state, bytes, true);
        return docx.docxToText(new Uint8Array(await result.blob.arrayBuffer()));
      })
      .then(
        (value) => {
          if (current) setText(value);
        },
        (failure) => {
          if (current) setError(failure.message);
        },
      );
    return () => {
      current = false;
    };
  }, [state, source]);
  return (
    <section className="panel" aria-label={state.saleFlow === 'grouped' && state.deedType === 'Sale' ? 'Experimental Sale deed preview' : 'Partition deed preview'}>
      <h2>{state.saleFlow === 'grouped' && state.deedType === 'Sale' ? 'Experimental Sale deed preview' : 'Partition deed preview'}</h2>
      {error ? (
        <p role="status">{error}</p>
      ) : text ? (
        <div
          className="schedule-text-preview"
          style={{ whiteSpace: 'pre-wrap', lineHeight: 1.7, fontFamily: 'Times New Roman, serif' }}
        >
          {text}
        </div>
      ) : (
        <p role="status">Preparing the deed preview…</p>
      )}
    </section>
  );
}

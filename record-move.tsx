import React from 'react';

export function RecordMove({ scope, id, ids, onChange }: { scope: string; id: string; ids: string[]; onChange: (ids: string[]) => void }) {
  if (ids.length < 2) return null;
  const index = ids.indexOf(id);
  const move = (from: string, to: number) => {
    if (!ids.includes(from) || to < 0 || to >= ids.length || ids[to] === from) return;
    const next = ids.filter(key => key !== from);
    next.splice(to, 0, from);
    onChange(next);
  };
  const mime = 'application/x-deed-order';
  return <button type="button" className="quiet" style={{ cursor: 'grab' }} draggable title="Drag to reorder or use Alt and the arrow keys"
    aria-label={'Reorder item ' + (index + 1)} onDragStart={event => {
      event.dataTransfer.setData(mime, scope + '|' + id);
      event.dataTransfer.effectAllowed = 'move';
    }} onDragOver={event => { if (event.dataTransfer.types.includes(mime)) event.preventDefault(); }}
    onDrop={event => {
      const data = event.dataTransfer.getData(mime);
      if (!data.startsWith(scope + '|')) return;
      event.preventDefault();
      move(data.slice(scope.length + 1), index);
    }}
    onKeyDown={event => {
      if (!event.altKey || !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) return;
      event.preventDefault();
      move(id, index + (['ArrowUp', 'ArrowLeft'].includes(event.key) ? -1 : 1));
    }}>↕</button>;
}

/** Give a document its full card area as a drop target, rather than only its small handle. */
export function RecordDropTarget({ scope, id, ids, onChange, children }: { scope: string; id: string; ids: string[]; onChange: (ids: string[]) => void; children: React.ReactNode }) {
  const [dragging, setDragging] = React.useState(false);
  const [over, setOver] = React.useState(false);
  return <div data-order-id={id} className={'record-drop-target' + (dragging ? ' is-dragging' : '') + (over ? ' is-drag-over' : '')} onKeyDown={event => {
    if (event.target !== event.currentTarget.querySelector('.document-card-heading') || !event.altKey || !['ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    const index = ids.indexOf(id), target = index + (event.key === 'ArrowUp' ? -1 : 1);
    if (target < 0 || target >= ids.length) return;
    const next = ids.filter(key => key !== id); next.splice(target, 0, id); onChange(next);
  }} onDragStart={event => {
    if (!(event.target as HTMLElement).closest('.document-card-heading')) return;
    event.dataTransfer.setData('application/x-deed-order', scope + '|' + id); event.dataTransfer.effectAllowed = 'move';
    const bounds = event.currentTarget.getBoundingClientRect();
    event.dataTransfer.setDragImage(event.currentTarget, event.clientX - bounds.left, event.clientY - bounds.top);
    setDragging(true);
  }} onDragEnd={() => { setDragging(false); setOver(false); }} onDragLeave={event => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false);
  }} onDragOver={event => {
    if (event.dataTransfer.types.includes('application/x-deed-order')) { event.preventDefault(); event.dataTransfer.dropEffect = 'move'; setOver(true); }
  }} onDrop={event => {
    setOver(false); setDragging(false);
    const data = event.dataTransfer.getData('application/x-deed-order');
    if (!data.startsWith(scope + '|')) return;
    const from = data.slice(scope.length + 1), index = ids.indexOf(id);
    if (!ids.includes(from) || index < 0 || from === id) return;
    event.preventDefault(); event.stopPropagation();
    const container = event.currentTarget.parentElement;
    const before = new Map(Array.from(container?.querySelectorAll<HTMLElement>('.record-drop-target') || []).map(card => [card.dataset.orderId, card.getBoundingClientRect()]));
    const next = ids.filter(key => key !== from); next.splice(index, 0, from); onChange(next);
    requestAnimationFrame(() => {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      container?.querySelectorAll<HTMLElement>('.record-drop-target').forEach(card => {
        const previous = before.get(card.dataset.orderId), current = card.getBoundingClientRect();
        if (previous && previous.top !== current.top) card.animate([{ transform: 'translateY(' + (previous.top - current.top) + 'px)' }, { transform: 'translateY(0)' }], { duration: 240, easing: 'ease-out' });
      });
    });
  }}>{children}</div>;
}

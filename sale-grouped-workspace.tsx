import { useState, type Dispatch } from 'react';
import type { Action, Draft } from './source-draft';
import type { AppState } from './logic';
import { scheduleRecords } from './logic';
import { salePeople, saleGroupTotals, groupAmount, assignSaleProperty, saleTitleChoices, type SaleGroup } from './sale-grouped';
import { partitionScheduleLetter } from './partition';

export function SaleGroupedWorkspace({ draft, state, dispatch }: { draft: Draft; state: AppState; dispatch: Dispatch<Action> }) {
  const groups = draft.saleGroups || [];
  const [selectedId, setSelectedId] = useState('');
  const activeId = groups.some(group => group.id === selectedId) ? selectedId : groups[0]?.id;
  const properties = scheduleRecords(state);
  const unassigned = properties.filter(property => !groups.some(group => group.parts.some(part => part.propertyId === property.id)));
  const addSchedule = () => {
    const id = crypto.randomUUID();
    update([...groups, { id, sellerIds: [], parts: [] }]);
    setSelectedId(id);
  };
  const titleChoices = saleTitleChoices(state);
  const totals = saleGroupTotals(groups);
  const update = (value: SaleGroup[]) => dispatch({ type: 'sale-groups', value });
  const patchGroup = (id: string, patch: Partial<SaleGroup>) => update(groups.map(g => g.id === id ? { ...g, ...patch } : g));
  const people = (side: 'executant' | 'claimant', selected: string[], change: (ids: string[]) => void, label: string) => (
    <fieldset style={{ border: 0, padding: 0, margin: '12px 0' }}>
      <legend>{label}</legend>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16 }}>
        {salePeople(state, side).map((person, index) => (
          <label key={person.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <input type="checkbox" checked={selected.includes(person.id)} onChange={event => change(event.target.checked ? [...selected, person.id] : selected.filter(id => id !== person.id))} />
            {person.values[side + 'Name'] || `${side === 'executant' ? 'Vendor' : 'Vendee'} ${index + 1} — enter name in ${side === 'executant' ? 'Executant' : 'Claimant'} Details`}
          </label>
        ))}
      </div>
   </fieldset>
  );
  return (
    <section id="sale-schedule-assignments" tabIndex={-1} className="panel" aria-label="Experimental Sale schedules">
      <h2>Schedule assignments</h2>
      <p>Select a schedule to manage its Vendors, Vendees, property parts and title documents.</p>
      <div className="paper-schedule-tabs">
        <div className="add-document-row" aria-label="Sale assignment schedules">
          {groups.map((group, index) => <button key={group.id} type="button" className={group.id === activeId ? 'primary' : 'quiet'} aria-pressed={group.id === activeId} aria-controls="sale-assignment-details" onClick={() => setSelectedId(group.id)}>Schedule {partitionScheduleLetter(index)} · {group.parts.length} {group.parts.length === 1 ? 'part' : 'parts'}</button>)}
        </div>
        <button type="button" className="quiet" onClick={addSchedule}>+ Add schedule</button>
      </div>
      {unassigned.length > 0 && <aside className="panel" aria-label="Unassigned properties">
        <h3>Unassigned properties ({unassigned.length})</h3>
        {unassigned.map(property => <div key={property.id} className="field">
          <span>Property {properties.indexOf(property) + 1} · {property.category || 'Choose property type'}{property.values.village ? ' · ' + property.values.village : ''}</span>
          <button type="button" disabled={!activeId} onClick={() => update(assignSaleProperty(groups, property.id, activeId!))}>Add to selected schedule</button>
        </div>)}
        {!groups.length && <p>Add a schedule to assign these properties.</p>}
      </aside>}
      {groups.map((group, index) => group.id === activeId && <fieldset id="sale-assignment-details" key={group.id} style={{ margin: '16px 0', padding: 16, border: '1px solid #d1d5db', borderRadius: 8 }}>
        <legend><strong>Schedule {partitionScheduleLetter(index)} · {groupAmount(totals.totals[index])}</strong></legend>
        {people('executant', group.sellerIds, ids => patchGroup(group.id, { sellerIds: ids }), `Vendor(s) for Schedule ${partitionScheduleLetter(index)}`)}
        {group.parts.length > 0 && people('claimant', salePeople(state, 'claimant').filter(person => group.parts.every(part => part.buyerIds.includes(person.id))).map(person => person.id), ids => patchGroup(group.id, { parts: group.parts.map(p => ({ ...p, buyerIds: ids })) }), `Apply Vendee(s) to all parts of Schedule ${partitionScheduleLetter(index)}`)}
        {!group.parts.length && <p>No property assigned. Add an unassigned property above or move a part from another schedule.</p>}
        {group.parts.map((part, partIndex) => {
          const property = properties.find(p => p.id === part.propertyId);
          const propertyIndex = properties.findIndex(p => p.id === part.propertyId);
          const patchPart = (patch: Partial<typeof part>) => patchGroup(group.id, { parts: group.parts.map(p => p.propertyId === part.propertyId ? { ...p, ...patch } : p) });
          return <div className="panel" key={part.propertyId} aria-label={`Schedule ${partitionScheduleLetter(index)} Part ${partIndex + 1}`}>
            <strong>Part {partIndex + 1} · {property ? `Property ${propertyIndex + 1} · ${property.category || 'Choose property type'}` : 'Property removed — remove this assignment'}</strong>
            {property && <button type="button" style={{ marginLeft: 16 }} onClick={() => dispatch({ type: 'active-property', id: part.propertyId })}>Select this property</button>}
            <label className="field"><span>Move part to another schedule</span><select aria-label={`Schedule for Property ${propertyIndex + 1}`} value={group.id} onChange={event => update(assignSaleProperty(groups, part.propertyId, event.target.value))}>{groups.map((destination, destinationIndex) => <option key={destination.id} value={destination.id}>Schedule {partitionScheduleLetter(destinationIndex)}</option>)}</select></label>
        {property && <label className="field" key={property.id}>
          <span>Shared title document for Property {propertyIndex + 1}</span>
          <select aria-label={`Shared title document for Property ${propertyIndex + 1}`} value={draft.saleSharedTitleIds?.[property.id] || ''} onChange={event => dispatch({ type: 'sale-shared-title', propertyId: property.id, recordId: event.target.value })}>
            <option value="">Use this property's own title documents</option>
            {draft.saleSharedTitleIds?.[property.id] && !titleChoices.some(r => r.id === draft.saleSharedTitleIds?.[property.id]) && <option value={draft.saleSharedTitleIds[property.id]}>Document removed — select again</option>}
            {titleChoices.map(record => <option key={record.id} value={record.id}>{record.values.linkDocType || 'Registered Deed'} · {record.values.linkDocNo} · {record.values.linkDocDate || 'Date not entered'} · {record.values.linkSro || 'Office not entered'}</option>)}
          </select>
        </label>}
            {property && <p>Select the same saved title document for parts acquired together. Its Registered Deed paragraph prints once; NALA and other supporting records stay separate.</p>}
            {people('claimant', part.buyerIds, ids => patchPart({ buyerIds: ids }), `Vendee(s) for Schedule ${partitionScheduleLetter(index)}, Part ${partIndex + 1}`)}
            <label className="field"><span>Part sale value (₹)</span><input inputMode="decimal" value={part.value} onChange={event => patchPart({ value: event.target.value })} /></label>
            <button type="button" onClick={() => update(assignSaleProperty(groups, part.propertyId, ''))}>Remove assignment</button>
          </div>;
        })}
        <button type="button" onClick={() => update(groups.filter(g => g.id !== group.id))}>Remove schedule</button>
      </fieldset>)}
      <p><strong>Total sale consideration: {groupAmount(totals.total)}</strong></p>
    </section>
  );
}

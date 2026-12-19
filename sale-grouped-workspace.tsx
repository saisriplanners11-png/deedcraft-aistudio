import type { Dispatch } from 'react';
import type { Action, Draft } from './source-draft';
import type { AppState } from './logic';
import { scheduleRecords } from './logic';
import { salePeople, saleGroupTotals, groupAmount, assignSaleProperty, saleTitleChoices, type SaleGroup } from './sale-grouped';
import { partitionScheduleLetter } from './partition';

export function SaleGroupedWorkspace({ draft, state, dispatch }: { draft: Draft; state: AppState; dispatch: Dispatch<Action> }) {
  const groups = draft.saleGroups || [];
  const properties = scheduleRecords(state);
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
  const names = (side: 'executant' | 'claimant', ids: string[]) => ids.map(id => {
    const person = salePeople(state, side).find(p => p.id === id);
    return person?.values[side + 'Name'] || (side === 'executant' ? 'Unnamed Vendor' : 'Unnamed Vendee');
  }).join(', ');
  return (
    <section className="panel" aria-label="Experimental Sale schedules">
      <h2>Schedule assignments</h2>
      <p>Choose the schedule for each property below. Then select the Vendor(s) and Vendee(s) for that schedule. Each part can have its own Vendee(s).</p>
      <div style={{ overflowX: 'auto', marginBottom: 20 }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
          <thead><tr><th style={{ padding: 10 }}>Property</th><th style={{ padding: 10 }}>Assign to schedule</th><th style={{ padding: 10 }}>Vendor(s)</th><th style={{ padding: 10 }}>Vendee(s)</th></tr></thead>
          <tbody>{properties.map((property, index) => {
            const group = groups.find(g => g.parts.some(p => p.propertyId === property.id));
            const part = group?.parts.find(p => p.propertyId === property.id);
            return <tr key={property.id} style={{ borderTop: '1px solid #d1d5db' }}>
              <td style={{ padding: 10 }}><strong>Property {index + 1}</strong><div>{property.category || 'Choose property type'}{property.values.village ? ' · ' + property.values.village : ''}</div></td>
              <td style={{ padding: 10 }}><select aria-label={`Schedule for Property ${index + 1}`} value={group?.id || ''} onChange={event => {
                if (event.target.value === 'new') {
                  const id = crypto.randomUUID();
                  update(assignSaleProperty([...groups, { id, sellerIds: [], parts: [] }], property.id, id));
                } else update(assignSaleProperty(groups, property.id, event.target.value));
              }}><option value="">Not assigned</option>{groups.map((g, i) => <option key={g.id} value={g.id}>Schedule {partitionScheduleLetter(i)}{g.sellerIds.length ? ' · ' + names('executant', g.sellerIds) : ''}</option>)}<option value="new">Create a new schedule</option></select></td>
              <td style={{ padding: 10 }}>{group?.sellerIds.length ? names('executant', group.sellerIds) : 'Select below'}</td>
              <td style={{ padding: 10 }}>{part?.buyerIds.length ? names('claimant', part.buyerIds) : 'Select below'}</td>
            </tr>;
          })}</tbody>
        </table>
      </div>
      <fieldset style={{ margin: '16px 0', padding: 16 }}>
        <legend><strong>Shared title documents</strong></legend>
        <p>For properties acquired under the same document, select that document for each property. Its title-history section will print once. Each property's NALA and other supporting records stay separate.</p>
        {properties.map((property, index) => <label className="field" key={property.id}>
          <span>Shared title document for Property {index + 1}</span>
          <select aria-label={`Shared title document for Property ${index + 1}`} value={draft.saleSharedTitleIds?.[property.id] || ''} onChange={event => dispatch({ type: 'sale-shared-title', propertyId: property.id, recordId: event.target.value })}>
            <option value="">Use this property's own title documents</option>
            {draft.saleSharedTitleIds?.[property.id] && !titleChoices.some(r => r.id === draft.saleSharedTitleIds?.[property.id]) && <option value={draft.saleSharedTitleIds[property.id]}>Document removed — select again</option>}
            {titleChoices.map(record => <option key={record.id} value={record.id}>{record.values.linkDocType || 'Registered Deed'} · {record.values.linkDocNo} · {record.values.linkDocDate || 'Date not entered'} · {record.values.linkSro || 'Office not entered'}</option>)}
          </select>
        </label>)}
      </fieldset>
 
      {groups.map((group, index) => <fieldset key={group.id} style={{ margin: '16px 0', padding: 16, border: '1px solid #d1d5db', borderRadius: 8 }}>
        <legend><strong>Schedule {partitionScheduleLetter(index)} · {groupAmount(totals.totals[index])}</strong></legend>
        {people('executant', group.sellerIds, ids => patchGroup(group.id, { sellerIds: ids }), `Vendor(s) for Schedule ${partitionScheduleLetter(index)}`)}
        {group.parts.length > 0 && people('claimant', salePeople(state, 'claimant').filter(person => group.parts.every(part => part.buyerIds.includes(person.id))).map(person => person.id), ids => patchGroup(group.id, { parts: group.parts.map(p => ({ ...p, buyerIds: ids })) }), `Apply Vendee(s) to all parts of Schedule ${partitionScheduleLetter(index)}`)}
        {!group.parts.length && <p>No property assigned. Use “Assign to schedule” above to add one.</p>}
        {group.parts.map((part, partIndex) => {
          const property = properties.find(p => p.id === part.propertyId);
          const propertyIndex = properties.findIndex(p => p.id === part.propertyId);
          const patchPart = (patch: Partial<typeof part>) => patchGroup(group.id, { parts: group.parts.map(p => p.propertyId === part.propertyId ? { ...p, ...patch } : p) });
          return <div className="panel" key={part.propertyId} aria-label={`Schedule ${partitionScheduleLetter(index)} Part ${partIndex + 1}`}>
            <strong>Part {partIndex + 1} · {property ? `Property ${propertyIndex + 1} · ${property.category || 'Choose property type'}` : 'Property removed — remove this assignment'}</strong>
            {property && <button type="button" style={{ marginLeft: 16 }} onClick={() => dispatch({ type: 'active-property', id: part.propertyId })}>Select this property</button>}
            {people('claimant', part.buyerIds, ids => patchPart({ buyerIds: ids }), `Vendee(s) for Schedule ${partitionScheduleLetter(index)}, Part ${partIndex + 1}`)}
            <label className="field"><span>Part sale value (₹)</span><input inputMode="decimal" value={part.value} onChange={event => patchPart({ value: event.target.value })} /></label>
            <button type="button" onClick={() => update(assignSaleProperty(groups, part.propertyId, ''))}>Remove assignment</button>
          </div>;
        })}
        <button type="button" onClick={() => update(groups.filter(g => g.id !== group.id))}>Remove schedule</button>
      </fieldset>)}
      <button type="button" onClick={() => update([...groups, { id: crypto.randomUUID(), sellerIds: [], parts: [] }])}>Add vendor schedule</button>
      <p><strong>Total sale consideration: {groupAmount(totals.total)}</strong></p>
    </section>
  );
}

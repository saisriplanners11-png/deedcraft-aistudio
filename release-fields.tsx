import { titleCasePlaceName } from './place-names';
import { formatMoneyInput } from './deed-money';
import './release-fields.css';
import type { AppState } from './logic';
import { releaseParties, releaseErrors, type ReleaseData } from './release';
import type { Draft, Action } from './source-draft';
export function ReleaseFields({state,draft,dispatch,schedules,onValue}:{state:AppState;draft:Draft;dispatch:(a:Action)=>void;schedules:{id:string;category:string}[];onValue:(id:string,value:string)=>void}) {
  const data=draft.releaseData||{}, sellers=releaseParties(state,'executant'), buyers=releaseParties(state,'claimant');
  const update=(value:ReleaseData)=>dispatch({type:'load',draft:{...draft,revision:draft.revision+1,releaseData:value}});
  return <section className="panel release-particulars" aria-label="Release particulars"><h2>Release particulars</h2>
    <label className="field"><span>Basic rate per Sq. Yard (₹)</span><input placeholder="Rate in ₹ per sq. yard" inputMode="decimal" value={formatMoneyInput(state.form.govtRate||'')} onChange={e=>onValue('govtRate',e.target.value.replace(/,/g, ''))}/></label>
    <label className="field"><span>Total value of the whole property (₹)</span><input placeholder="Total property value in ₹" inputMode="decimal" value={formatMoneyInput(state.form.totalPropertyValue||'')} onChange={e=>onValue('totalPropertyValue',e.target.value.replace(/,/g, ''))}/></label>
    <label className="field"><span>Paid consideration for the released rights (₹)</span><input placeholder="Paid consideration in ₹" inputMode="decimal" value={formatMoneyInput(state.form.consid||'')} onChange={e=>onValue('consid',e.target.value.replace(/,/g, ''))}/></label>

    {schedules.map((s,i)=><fieldset key={s.id}><legend>Property {i+1} — {s.category}</legend>
      {sellers.map((p,j)=><label className="field" key={p.id}><span>Releasor {j+1}: {p.name} — released share (optional)</span><input placeholder="e.g. 1/4 or 25%" value={data.releasedBySchedule?.[s.id]?.[p.id]||''} onChange={e=>update({...data,releasedBySchedule:{...data.releasedBySchedule,[s.id]:{...data.releasedBySchedule?.[s.id],[p.id]:e.target.value}}})}/></label>)}
      {buyers.map((p,j)=><label className="field" key={p.id}><span>Releasee {j+1}: {p.name} — received share (optional)</span><input placeholder="e.g. 1/4 or 25%" value={data.allocatedBySchedule?.[s.id]?.[p.id]||''} onChange={e=>update({...data,allocatedBySchedule:{...data.allocatedBySchedule,[s.id]:{...data.allocatedBySchedule?.[s.id],[p.id]:e.target.value}}})}/></label>)}
    </fieldset>)}
    {!!state.form.releasedShare && <label className="field"><span>Saved combined released share (legacy)</span><input placeholder="Enter combined released share" value={state.form.releasedShare} onChange={e=>onValue('releasedShare',e.target.value)}/><small>Retained independently; never assigned to a person.</small></label>}
    {state.draft==='Family Release' && <><h3>Named family relationships</h3>{(data.relationships||[]).map(r=><fieldset key={r.id}>
      <label className="field"><span>Releasor</span><select value={r.releasorId} onChange={e=>update({...data,relationships:data.relationships!.map(x=>x.id===r.id?{...r,releasorId:e.target.value}:x)})}><option value="">Choose releasor</option>{sellers.map(p=><option key={p.id} value={p.id}>{p.name||p.id}</option>)}</select></label>
      <label className="field"><span>Relationship to releasee</span><input placeholder="e.g. brother" value={r.wording} onChange={e=>update({...data,relationships:data.relationships!.map(x=>x.id===r.id?{...r,wording:titleCasePlaceName(e.target.value, true)}:x)})}/></label>
      <label className="field"><span>Releasee</span><select value={r.releaseeId} onChange={e=>update({...data,relationships:data.relationships!.map(x=>x.id===r.id?{...r,releaseeId:e.target.value}:x)})}><option value="">Choose releasee</option>{buyers.map(p=><option key={p.id} value={p.id}>{p.name||p.id}</option>)}</select></label>
      <button type="button" onClick={()=>update({...data,relationships:data.relationships!.filter(x=>x.id!==r.id)})}>Remove relationship</button>
    </fieldset>)}<button type="button" onClick={()=>update({...data,relationships:[...(data.relationships||[]),{id:crypto.randomUUID(),releasorId:sellers[0]?.id||'',releaseeId:buyers[0]?.id||'',wording:''}]})}>Add relationship</button></>}
    {!!releaseErrors(state).length && <ul role="status">{releaseErrors(state).map(e=><li key={e}>{e}</li>)}</ul>}
  </section>;
}

import { readZip, writeZip, replaceRunText } from './docx';
import { loadTemplate } from './template';
import { isMinorParty, minorClaimantValues, guardianIds, claimantRepresentationForOutput } from './minor-parties';
import { personalAddress } from './party-address';
import { salePeople } from './sale-grouped';
import type { AppState } from './logic';
export { GROUPED_SALE_HASH } from './sale-grouped-version';
export const wordText=(x:string)=>[...x.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)].map(m=>m[1]).join('').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&');
const nodes=(x:string)=>x.match(/<w:body\b[^>]*>([\s\S]*)<\/w:body>/)![1].match(/<w:(p|tbl|sectPr)\b[^>]*>[\s\S]*?<\/w:\1>/g)!;
/** Keep the new source package, openings and closing. Retain the expressly approved
 * v16 house/flat clauses and title branches as the shared executor's input. The
 * new source's property branches are repeated separately for each part. */
export async function groupedSaleBridge(source:Uint8Array,state:AppState){
 const entries=await readZip(source),doc=entries.find(e=>e.name==='word/document.xml')!;
 const original=new TextDecoder().decode(doc.data),fresh=nodes(original);
 const oldEntries=await readZip(await loadTemplate('sale-deed-v16'));
 const old=nodes(new TextDecoder().decode(oldEntries.find(e=>e.name==='word/document.xml')!.data));
 const flow=(ns:string[])=>ns.findIndex(n=>wordText(n).trim().startsWith('1. FLOW OF TITLE'));
 const declaration=(ns:string[])=>ns.findIndex(n=>wordText(n).trim()==='DECLARATION');
 const minorStart=fresh.findIndex(n=>wordText(n).trim().startsWith('<IF MINOR VENDEE'));
 const closing=fresh.slice(declaration(fresh),minorStart);
 let keep=true;
 const selectedClosing=closing.join('').replace(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g,n=>{
  const t=wordText(n).trim();
  if(t==='<IF VENDOR IS MINOR/ VENDEE IS MINOR>'){keep=salePeople(state,'executant').some(p=>isMinorParty(p.values,'executant')) || claimantRepresentationForOutput(state).recipients.some(p=>isMinorParty(minorClaimantValues(p.values),'claimant'));return ''; }
  if(/^<IF (VENDOR|VENDEE) IS REPRESENTED BY A REPRESENTATIVE>$/.test(t)){
   const side=t.includes('VENDOR')?'executant':'claimant';keep=salePeople(state,side).some(p=>['Company','Firm / LLP','Society / Association','Society / Trust','Others / HUF','Local Bodies'].includes(p.values[side+'PartyType']));return ''; 
  }
  if(/^<END IF (?:VENDOR IS MINOR|VENDOR IS REPRESENTED|VENDEE IS REPRESENTED)/.test(t)){keep=true;return ''; }
  return keep?n:'';
 });
 const section=fresh.find(n=>n.startsWith('<w:sectPr'))||old.find(n=>n.startsWith('<w:sectPr'))!;
 // The compatibility bridge still needs v16's property/title branches, but
 // transaction wording and its run formatting belong to the selected source.
 const transactionPatterns=[/on account of family necessities and financial requirements/i,/total agreed consideration amount/i];
 let middle=old.slice(flow(old),declaration(old)).join('');
 for(const pattern of transactionPatterns){
  const sourceParagraph=fresh.find(n=>pattern.test(wordText(n)));
  if(!sourceParagraph)throw Error('Experimental Sale source consideration paragraph is missing.');
  middle=middle.replace(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g,n=>pattern.test(wordText(n))?sourceParagraph:n);
 }
 doc.data=new TextEncoder().encode(original.replace(/(<w:body\b[^>]*>)[\s\S]*(<\/w:body>)/,(_,a,b)=>a+fresh.slice(0,flow(fresh)).join('')+middle+selectedClosing+section+b));
 return writeZip(entries);
}
/** Source form, scoped to one minor and guardian. Keep full table/signature groups together. */
export async function appendGroupedMinorForms(blob:Blob,state:AppState,source:Uint8Array){
 const recipients=claimantRepresentationForOutput(state),minors=recipients.recipients.map(p=>({...p,values:minorClaimantValues(p.values)})).filter(p=>isMinorParty(p.values,'claimant'));
 if(!minors.length)return blob;
 const src=await readZip(source),ns=nodes(new TextDecoder().decode(src.find(e=>e.name==='word/document.xml')!.data));
 const start=ns.findIndex(n=>wordText(n).trim().startsWith('<IF MINOR VENDEE')),end=ns.findIndex((n,i)=>i>start&&wordText(n).trim().startsWith('< END IF MINOR VENDEE'));
 if(start<0||end<start)throw Error('New Sale minor form boundaries are missing.');
 const prototype=ns.slice(start+1,end).join('');
 const forms=minors.map((minor,minorIndex)=>{
  const ids=guardianIds(minor.values),guardians=ids.length?ids.map(id=>recipients.records.find(r=>r.id===id)!).filter(Boolean):[{id:'embedded',values:Object.fromEntries(Object.entries(minor.values).filter(([k])=>k.startsWith('claimantGuardian')).map(([k,v])=>['claimant'+k.slice('claimantGuardian'.length),v]))}];
  return guardians.map(guardian=>{
   const v=minor.values,g=guardian.values;
   const values:Record<string,string>={'minorname':v.claimantName||'','minorrelationname':[v.claimantRelation,v.claimantRelativeName].filter(Boolean).join(' '),'minoraddress':personalAddress(v,'claimant'),'guardianname':g.claimantName||'','guardianrelationname':[g.claimantRelation,g.claimantRelativeName].filter(Boolean).join(' '),'guardianaddress':personalAddress(g,'claimant')};
   const lastMinor=guardian.id==='embedded'||!minors.slice(minorIndex+1).some(m=>guardianIds(m.values).includes(guardian.id));
   const scoped=lastMinor?prototype:prototype.replace(/<w:tr(?:\s[^>]*)?>[\s\S]*?<\/w:tr>/g,row=>wordText(row).includes('<GUARDIAN NAME>')?'':row);
   let form=scoped.replace(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g,q=>replaceRunText(q,/<([^<>]+)>/g,m=>values[m[1].toLowerCase().replace(/[^a-z]/g,'')]||''));
   form=form.replace(/<w:pPr>/g,'<w:pPr><w:keepNext/>').replace(/<w:trPr>/g,'<w:trPr><w:cantSplit/>');
   return '<w:p><w:r><w:br w:type="page"/></w:r></w:p>'+form;
  }).join('');
 }).join('');
 const entries=await readZip(new Uint8Array(await blob.arrayBuffer())),doc=entries.find(e=>e.name==='word/document.xml')!;
 let xml=new TextDecoder().decode(doc.data);const section=xml.lastIndexOf('<w:sectPr');xml=xml.slice(0,section)+forms+xml.slice(section);doc.data=new TextEncoder().encode(xml);
 return new Blob([await writeZip(entries) as any],{type:blob.type});
}

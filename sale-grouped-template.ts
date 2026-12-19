import { GROUPED_SALE_VERSION, GROUPED_SALE_HASH } from './sale-grouped-version';
import { appendGroupedMinorForms } from './sale-grouped-source';
import { loadTemplate } from './template';
import { sha256 } from './template-library-client';
import { readZip, writeZip, replaceRunText, type ScheduleMerge } from './docx';
import { renderSaleTemplatePilot } from './sale-template-pilot';
import { scheduleRecords, linkDocumentRecordsForSchedule, type AppState } from './logic';
import { ALL_FIELDS } from './fields';
import { saleGroupErrors, saleGroupTotals, paiseText, salePeople, withSaleSharedTitles, isSaleTitleRecord } from './sale-grouped';
import { partitionScheduleLetter } from './partition';
import { formatDeedAmount } from './deed-money';
const paragraphs=/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g;
const text=(x:string)=>[...x.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)].map(m=>m[1]).join('').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&');
const norm=(s:string)=>s.toLowerCase().replace(/scheduel/g,'schedule').replace(/schedule\s*a?\s*part\s*1?/gi,'').replace(/schedule\s*a/gi,'').replace(/[^a-z0-9]/g,'');
const xmlText=(s:string)=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const p=(s:string)=>`<w:p><w:pPr><w:keepNext/></w:pPr><w:r><w:t xml:space="preserve">${xmlText(s)}</w:t></w:r></w:p>`;
/** Regroup complete title blocks by explicit shared record IDs, retaining scoped details. */
export function groupSharedSaleTitleBlocks(xml: string, identities: { key: string; reference: string }[]): string {
 const headings = [...xml.matchAll(paragraphs)].filter(m => /^1\.\s*FLOW OF TITLE/.test(text(m[0]).trim()));
 if (headings.length !== identities.length || headings.length < 2) return xml;
 const end = [...xml.matchAll(paragraphs)].find(m => (m.index ?? 0) > headings[0].index! && /^2\.\s*CONSIDERATION/.test(text(m[0]).trim()))?.index;
 if (end === undefined) throw Error('Experimental Sale shared-title boundary is missing.');
 const grouped = new Map<string, { heading: string; blocks: { reference: string; body: string }[] }>();
 headings.forEach((heading, i) => {
  const identity = identities[i], group = grouped.get(identity.key) || { heading: heading[0], blocks: [] };
  group.blocks.push({ reference: identity.reference, body: xml.slice(heading.index! + heading[0].length, headings[i + 1]?.index ?? end) });
  grouped.set(identity.key, group);
 });
 if (![...grouped.values()].some(group => group.blocks.length > 1)) return xml;
 const replacement = [...grouped.values()].map(group => {
  if (group.blocks.length === 1) return group.heading + group.blocks[0].body;
  const heading = replaceRunText(group.heading, /[\s\S]+/, () => '1. FLOW OF TITLE & LINK DEED DETAILS' + (grouped.size > 1 ? ' - ' + group.blocks.map(b => b.reference).join('; ') : ''));
  const seen = new Set<string>();
  const seenRegistrations = new Set<string>();
  return heading + group.blocks.map(block => {
   const subheading = replaceRunText(group.heading, /[\s\S]+/, () => block.reference);
   return subheading + block.body.replace(paragraphs, paragraph => {
    const wording = text(paragraph).trim();
    // Omit the complete repeated recital only within explicit shared-title groups.
    if (/^Registered Deed\s*:/i.test(wording)) {
     const registration = /under and by virtue of the ([\s\S]+?), and has been/i.exec(wording);
     if (registration) {
      const key = registration[1].replace(/\s+/g, ' ').trim();
      if (seenRegistrations.has(key)) return '';
      seenRegistrations.add(key);
     }
    }
    // Independently omit repeated shared introductions; keep supporting recitals.
    if (/^WHEREAS, (?:the Vendor|the title and possession particulars)/.test(wording)) {
     if (seen.has(wording)) return '';
     seen.add(wording);
    }
    return paragraph;
   });
  }).join('');
 }).join('');
 return xml.slice(0, headings[0].index) + replacement + xml.slice(end);
}
const aliases:Record<string,string>={areainsqyards:'Extent in Sq.yards',areainsqmeters:'Extent in Sq.Meters',surveynumbers:'Survey No.',nearbyhousenumber:'Near H.No.',registrationdistrict:'District Registrar',registrationsubdistrict:'Sub-Registrar',localbodyvillagename:'Village',localbodytype:'Local Authority Type',floorarea:'Plinth Area',totalplintharea:'Plinth Area',floornumber:'Floors',rooftype:'Nature of House',marketvaluepersqyard:'Market Value Per Sq.Yard',marketofvaluers:'Market of Value Rs./-',municipalhousenos:'Municipal House Nos.',subjecthouseno:'Bearing H.No.',compoundwalllength:'Pilot Compound Wall Length'};
const branchNames:Record<string,string>={'IF OPEN PLACE':'OPEN PLACE','IF OPEN PLOT':'OPEN PLOT','IF DIMOLISHED HOUSE':'DEMOLISHED HOUSE','IF PART OPEN PLACE':'PART OPEN PLACE','IF HOUSE':'FINISHED HOUSE','IF HOUSE SEMI FINISHED':'SEMI FINISHED HOUSE','IF FLAT SEMI FINISHED':'SEMI FINISHED FLAT','IF FLAT FINISHED':'FINISHED FLAT'};
/** Move the common transaction recital outside the repeated title histories. */
export function commonGroupedSaleRecital(xml:string, scheduleCount:number):string {
 let recital='';
 const stripped=xml.replace(paragraphs, paragraph=>{
  if(!/on account of family necessities and financial requirements/i.test(text(paragraph)))return paragraph;
  if(!recital)recital=replaceRunText(paragraph,/Schedule Propert(?:y|ies)/g,()=>scheduleCount===1?'Schedule Property':'Schedule Properties');
  return '';
 });
 if(!recital)throw Error('Experimental Sale common consideration recital is missing.');
 let inserted=false;
 const result=stripped.replace(paragraphs,paragraph=>{
  if(!inserted && /^2\.\s*CONSIDERATION/.test(text(paragraph).trim())){inserted=true;return recital+paragraph;}
  return paragraph;
 });
 if(!inserted)throw Error('Experimental Sale consideration boundary is missing.');
 return result;
}
/** Collapse identical common operative points only; keep distinct property clauses
 * and independently scoped ownership allocations. Never touch title/schedule text. */
export function deduplicateGroupedSaleClauses(xml: string): string {
 let operative = false, introPrinted = false, number = 0;
 const seen = new Set<string>();
 return xml.replace(paragraphs, paragraph => {
  const wording = text(paragraph).trim();
  if (/^3\.\s*OPERATIVE CLAUSES & COVENANTS/i.test(wording)) { operative = true; return paragraph; }
  if (/^(?:SCHEDULE\b|DECLARATION\b)/i.test(wording)) operative = false;
  if (!operative) return paragraph;
  if (/^NOW THIS SALE DEED WITNESSETH AS FOLLOWS:?$/i.test(wording)) {
   if (introPrinted) return '';
   introPrinted = true; return paragraph;
  }
  if (!/^\d+\.\s*\S/.test(wording)) return paragraph;
  const clause = wording.replace(/^\d+\.\s*/, '');
  const key = clause.replace(/\s+/g, ' ').toLocaleLowerCase('en-IN');
  // Allocations can repeat for different properties even with identical parties.
  const allocation = /following undivided shares\s*:/i.test(clause);
  if (!allocation && seen.has(key)) return '';
  if (!allocation) seen.add(key);
  number++;
  return replaceRunText(paragraph, /^(\s*)\d+\.\s*/, match => match[1] + number + '. ');
 });
}
/** Experimental output only: suppress headings without touching clause content. */
export function formatGroupedSaleHeadings(xml: string, singleSchedule: boolean): string {
 let operativePrinted = false;
 let titleIndex=0;
 const titleCount=[...xml.matchAll(paragraphs)].filter(m=>/^1\.\s*FLOW OF TITLE/.test(text(m[0]).trim())).length;
 return xml.replace(paragraphs, paragraph => {
  const wording = text(paragraph).trim();
  if(titleCount>1 && /^1\.\s*FLOW OF TITLE/.test(wording))return replaceRunText(paragraph,/1\.(?=\s*FLOW OF TITLE)/,()=>`1${partitionScheduleLetter(titleIndex++)}.`);
  if (/^3\.\s*OPERATIVE CLAUSES & COVENANTS(?:\s*-\s*SCHEDULE[^:]*)?:?$/i.test(wording)) {
   if (operativePrinted) return '';
   operativePrinted = true;
   return replaceRunText(paragraph, /[\s\S]+/, () => '3. OPERATIVE CLAUSES & COVENANTS');
  }
  if (!singleSchedule || wording !== 'SCHEDULE OF PROPERTY') return paragraph;
  // Retain source fonts, sizes, spacing and other run properties.
  paragraph = paragraph.replace(/<w:pPr(?:\s[^>]*)?>[\s\S]*?<\/w:pPr>/, props => props
   .replace(/<w:jc\b[^>]*\/>/g, '').replace(/<w:ind\b[^>]*\/>/g, '')
   .replace(/<w:rPr\b|<w:sectPr\b|<\/w:pPr>/, closing => '<w:ind w:left="0" w:right="0" w:firstLine="0"/><w:jc w:val="center"/>' + closing));
  if (!/<w:pPr\b/.test(paragraph)) paragraph = paragraph.replace(/<w:p\b[^>]*>/, opening => opening + '<w:pPr><w:jc w:val="center"/></w:pPr>');
  return paragraph.replace(/<w:r(?:\s[^>]*)?>[\s\S]*?<\/w:r>/g, run => {
   if (/<w:rPr\b/.test(run)) return run.replace(/<w:rPr(?:\s[^>]*)?>[\s\S]*?<\/w:rPr>/, props => props
    .replace(/<w:b(?:Cs)?\b[^>]*\/>/g, '').replace('</w:rPr>', '<w:b/><w:bCs/></w:rPr>'));
   return run.replace(/<w:r\b[^>]*>/, opening => opening + '<w:rPr><w:b/><w:bCs/></w:rPr>');
  });
 });
}
export async function renderGroupedSale(state:AppState){
 const errors=saleGroupErrors(state);if(errors.length)throw Error(errors.join(' '));
 state=withSaleSharedTitles(state);
 const groups=state.saleGroups!, singleSchedule=groups.length===1, totals=saleGroupTotals(groups), properties=scheduleRecords(state);
 const source=await loadTemplate(GROUPED_SALE_VERSION);
 if(await sha256(source)!==GROUPED_SALE_HASH)throw Error('Experimental Sale source integrity check failed.');
 
 const entries=await readZip(source);const xml=new TextDecoder().decode(entries.find(e=>e.name==='word/document.xml')!.data);
 const body=xml.match(/<w:body\b[^>]*>([\s\S]*)<\/w:body>/)![1];
 const nodes=body.match(/<w:(p|tbl|sectPr)\b[^>]*>[\s\S]*?<\/w:\1>/g)!;const words=nodes.map(text);
 const sellers=salePeople(state,'executant'),buyers=salePeople(state,'claimant');
 const adjusted={...state, form:{...state.form,consid:paiseText(totals.total!)}};
 const titleIdentities: { key: string; reference: string }[] = [];
 const boundScheduleHeadings:string[]=[];
 const output=await renderSaleTemplatePilot(source,adjusted,{},async (merges,preparedSource)=>{
  const original=[...merges];const ordered:ScheduleMerge[]=[];
  for(const [gi,g] of groups.entries())for(const [pi,part] of g.parts.entries()){
   const index=properties.findIndex(r=>r.id===part.propertyId),record=properties[index],m=original[index];
   const value=formatDeedAmount(part.value);
   for(const key of ['Sub Registrar','Sub Registrar Code','Link Doct.No.'])if(!m.values[key]&&m.titleValues?.[key])m.values[key]=m.titleValues[key];
   m.values={...m.values,'Market of Value Rs./-':value,'Sale Consideration':value,'Statement of Market Value Consideration':value};
   const names=g.sellerIds.map(id=>sellers.find(p=>p.id===id)!.values.executantName).join(' & ');
   const recitalValues={ 'Party Name':names,'Party Name.':names,'Property Type':record.category,'Property Extent with Units':(m.values['Extent in Sq.yards']||record.values.extentSqYards||'')+' Sq.yards','House No.':record.values.bearingHNo||'','Village / Town / City':record.values.village||'' };
   Object.assign(m.values,recitalValues);
   m.titleValues={...recitalValues,...m.titleValues};
   for(const r of m.titleLinkRecords||[])for(const [key,value] of Object.entries(recitalValues))if(!r[key])r[key]=value;
   for(const records of Object.values(m.enclosureRecords||{}))if(Array.isArray(records))for(const r of records)for(const [key,value] of Object.entries(recitalValues))if(!r[key])r[key]=value;
   const groupHeading=nodes[words.findIndex(t=>t.startsWith('SCHEDULE “A”'))];
   const start=words.findIndex(t=>t.trim()===`IF <${branchNames[m.variant]}>`);if(start<0)throw Error('Experimental Sale does not support this property category.');
   let heading=replaceRunText(groupHeading,/SCHEDULE “A”/g,()=>`SCHEDULE “${partitionScheduleLetter(gi)}”`);
   heading=replaceRunText(heading,/<Executant Name\/s>/g,()=>names);
   const scheduleVendeeIds=[...new Set(g.parts.flatMap(p=>p.buyerIds))];
   const scheduleVendeeNames=scheduleVendeeIds.map(id=>buyers.find(p=>p.id===id)!.values.claimantName).join(' & ');
   heading=replaceRunText(heading,/<Claimant Name\/s>/g,()=>scheduleVendeeNames);
   heading=replaceRunText(heading,/<Amount>/g,()=>formatDeedAmount(paiseText(totals.totals[gi]!)));
   if(pi===0 && !singleSchedule)boundScheduleHeadings.push(heading.replace(/<w:pPr>/g,'<w:pPr><w:keepNext/>'));
   let partHeading=nodes[start+1];partHeading=replaceRunText(partHeading,/PART \(1\)/g,()=>`PART (${pi+1})`);partHeading=replaceRunText(partHeading,/<Schedule A Part 1>/g,()=>value);
   m.groupedSaleHeading=((pi===0?(singleSchedule?replaceRunText(groupHeading,/[\s\S]+/,()=> 'SCHEDULE OF PROPERTY'):heading):'')+(g.parts.length>1?partHeading:'')).replace(/<w:pPr>/g,'<w:pPr><w:keepNext/>');
   const stop=words.findIndex((t,i)=>i>start && (/^IF </.test(t.trim())||t.trim()==='DECLARATION'));
   let block=p('SCHEDULE OF PROPERTY')+nodes.slice(start+1,stop).join('');
   block=block.replace(paragraphs,q=>{
    const rows=(m.structureDetails?.rows||[]),floors=rows.filter(r=>r.floorNo.trim() && r.structureType!=='Compound Wall'),walls=rows.filter(r=>r.structureType==='Compound Wall');
    q=replaceRunText(q,/<consisting of <Floor Details[^>]*>>/gi,()=>floors.length?'consisting of '+floors.map(r=>r.floorNo+' '+(r.customStructureType||r.structureType)+' '+r.builtUpAreaSqFt+' square feets').join('; '):'');
    q=replaceRunText(q,/<& compound wall <Measurement> R\.Fts>/gi,()=>walls.length?'& compound wall '+walls.map(r=>r.runningFeet).filter(Boolean).join(', ')+' R.Fts':'');
    q=replaceRunText(q,/<in plot nos\. /g,()=>record.values.plotNo?'in plot nos. ':'');
    q=replaceRunText(q,/<& Survey No\. /g,()=>record.values.surveyNo?'& Survey No. ':'');
    q=replaceRunText(q,/<Schedule A Part 1>(?=:)/g,()=>partitionScheduleLetter(gi));
    return q;
   });
   block=block.replace(paragraphs,paragraph=>{
    if(/^PART \(1\)/.test(text(paragraph).trim()))return '';
    if(singleSchedule && /^Registered as Document No\./i.test(text(paragraph).trim()))return '';
    return replaceRunText(paragraph,/<([^<>]+)>/g,match=>{
      const key=norm(match[1]);
      if(key==='subregistrar')return xmlText((m.titleLinkRecords||[]).map(r=>r['Sub Registrar']).filter(Boolean).join(', ')||m.titleValues?.['Sub Registrar']||'');
      if(key==='subregistrarcode')return xmlText((m.titleLinkRecords||[]).map(r=>r['Sub Registrar Code']).filter(Boolean).join(', ')||m.titleValues?.['Sub Registrar Code']||'');
      if(key==='linkdoctno')return xmlText((m.titleLinkRecords||[]).map(r=>r['Link Doct.No.']).filter(Boolean).join(', ')||m.titleValues?.['Link Doct.No.']||'');
      if(key==='marketofvalue')return '<Market of Value Rs./->';
      if(key==='insurveynos')return record.values.surveyNo?'in Survey No/s.':'';
      if(key==='inplotno')return record.values.plotNo?'in plot no.':'';
      if(key==='plotnos' || key==='plotno')return '<Plot No.>';
      if(key==='surveynos')return '<Survey No.>';
      if(key==='optionalcompoundwall')return '<OPTIONAL COMPOUND WALL>';
      if(key==='measurement')return '<Pilot Compound Wall Length>';
      if(key.startsWith('floordetails'))return '<Floors> Floor/s';
      if(key==='consistingof')return '';
      const alias=(['Demolished','Part open place'].includes(record.category)&&key==='nearbyhousenumber')?'Bearing H.No.':aliases[key];if(alias)return `<${alias}>`;
      const existing=Object.keys(m.values).find(k=>norm(k)===key);if(existing)return `<${existing}>`;
      const field=ALL_FIELDS.find(f=>norm(f.id)===key || (Array.isArray(f.ph)?f.ph:[f.ph]).some(ph=>ph&&norm(ph)===key));
      if(field){const tag='Grouped '+field.id;m.values[tag]=record.values[field.id]||'';return `<${tag}>`;}
      // Preserve unknown slots for the shared renderer to report; never silently discard data.
      return '<'+match[1].replace(/Schedule\s*A?\s*Part\s*1?/gi,'').trim()+'>';
    });
   });
   // These source mistakes reference the survey and nearby house slots in place of plot/subject identifiers.
   block=block.replace(paragraphs,q=>replaceRunText(q,/<& plot no\/s>\.\s*<Survey No\.>/g,()=>record.values.plotNo?'& plot no/s. <Plot No.>':''));
   block=block.replace(/<w:tr(?:\s[^>]*)?>[\s\S]*?<\/w:tr>/g,row=>{
    if(!text(row).includes('<Floors>')||!text(row).includes('<Plinth Area>'))return row;
    return (m.structureDetails?.rows||[]).filter(r=>r.floorNo.trim()&&r.structureType!=='Compound Wall').map(r=>{
     let q=replaceRunText(row,/<Floors>/g,()=>r.floorNo);
     q=replaceRunText(q,/<Nature of House>/g,()=>r.customStructureType||r.structureType);
     return replaceRunText(q,/<Plinth Area>/g,()=>r.builtUpAreaSqFt);
    }).join('');
   });
   m.groupedSaleBlock=block.replace(/<w:highlight\b[^>]*\/>/g,'').replace(/<w:shd\b[^>]*\/>/g,'');
   m.groupedSaleReference=`SCHEDULE '${partitionScheduleLetter(gi)}'${g.parts.length>1?` - PART ${pi+1}`:''}`;
   const titleIds = linkDocumentRecordsForSchedule(state, record.id).filter(isSaleTitleRecord).map(r => r.id).sort();
   titleIdentities.push({ key: titleIds.length ? JSON.stringify(titleIds) : `property:${record.id}`, reference: m.groupedSaleReference });
   m.vendorShares=m.vendorShares?.filter(share=>g.sellerIds.includes(sellers[share.partyNumber-1]?.id));
   m.vendeeShares=m.vendeeShares?.filter(share=>part.buyerIds.includes(buyers[share.partyNumber-1]?.id));
   const allocations=(shares:ScheduleMerge['vendorShares'])=>(shares||[]).map(p=>'('+p.partyNumber+') '+p.name+' — '+p.percentage+'%'+(p.extentSqYards?' ('+p.extentSqYards+' Sq. Yards)':'')).join('; ');
   if(m.vendorShares?.length)for(const record of m.saleFinalRecords?.jointAcquisition||[]){
     const share=(record['Historical Vendor Share']||'').trim().replace(/%$/,'').trim();
     if(!/^\d+(?:\.\d+)?$/.test(share)||Number(share)<=0||Number(share)>100)throw Error('Experimental Sale: enter the historical record’s own numeric Historical Vendor Share (percentage). Current sale shares cannot supply it. The original saved historical text is retained.');
     record['Historical Vendor Share']=share;
   }
   m.values['Optional Vendor Allocations']=allocations(m.vendorShares);m.values['Optional Vendee Allocations']=allocations(m.vendeeShares);
   ordered.push(m);
  }
  merges.splice(0,merges.length,...ordered);
  if(preparedSource.kind!=='custom')throw Error('Expected prepared Sale source.');
  preparedSource.fieldContract={version:1,fields:[...(preparedSource.fieldContract?.fields||[]),...['House No.','Party Name','Property Type','Property Extent with Units','Party Name.','Village / Town / City'].map((placeholder,i)=>({id:'grouped-recital-'+i,placeholder,label:placeholder,help:'Selected property and vendor recital',type:'text' as const,scope:'property' as const,required:false,options:[],sampleValue:'',extractionEnabled:false,extractionDescription:'',evidenceContext:'current' as const}))]};
  const preparedEntries=await readZip(preparedSource.bytes),document=preparedEntries.find(e=>e.name==='word/document.xml')!;
  const recitalPrefixes=['Registered Deed:','Nala Order:','Property Tax:','WHEREAS, out of the total extent'];
  const recitals=Object.fromEntries(recitalPrefixes.map(prefix=>[prefix,nodes.find(n=>text(n).trim().startsWith(prefix))!]));
  let preparedXml=new TextDecoder().decode(document.data);
  preparedXml=preparedXml.replace(paragraphs,q=>{
   const prefix=recitalPrefixes.find(prefix=>text(q).trim().startsWith(prefix));
   if(!prefix)return q;
   return replaceRunText(recitals[prefix],/<\s*([^<>]+?)\s*>/g,m=>'<'+({'Property Tax Receipt Date':'Tax Paid Date','Undivided Vendor Share':'Historical Vendor Share','Undivided Vendor Share Extent in Sq.yards':'Historical Vendor Share Extent in Sq.yards'}[m[1].trim()]||m[1].trim())+'>');
  });
  document.data=new TextEncoder().encode(preparedXml);preparedSource.bytes=await writeZip(preparedEntries);
 });
 output.result.blob=await appendGroupedMinorForms(output.result.blob,state,source);
 const finalEntries=await readZip(new Uint8Array(await output.result.blob.arrayBuffer()));
 const finalDoc=finalEntries.find(e=>e.name==='word/document.xml')!;
 // Bind the new source heading verbatim after generic party grammar processing.
 // Keep source capitalization, slash alternatives and every run's formatting.
 let headingIndex=0;
 const finalXml=new TextDecoder().decode(finalDoc.data).replace(paragraphs,q=>/^SCHEDULE [“][^”]+[”]:-/.test(text(q).trim()) ? boundScheduleHeadings[headingIndex++] ?? q : q);
 if(headingIndex!==boundScheduleHeadings.length)throw Error('Experimental Sale schedule heading count changed unexpectedly.');
 finalDoc.data=new TextEncoder().encode(formatGroupedSaleHeadings(deduplicateGroupedSaleClauses(commonGroupedSaleRecital(groupSharedSaleTitleBlocks(finalXml,titleIdentities),groups.length)), singleSchedule).replace(/<w:highlight\b[^>]*\/>/g,'').replace(/<w:shd\b[^>]*\/>/g,''));
 output.result.blob=new Blob([await writeZip(finalEntries) as any],{type:output.result.blob.type});
 return output;
}

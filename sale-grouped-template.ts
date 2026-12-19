import { appendGroupedMinorForms } from './sale-grouped-source';
import { loadTemplate } from './template';
import { sha256 } from './template-library-client';
import { readZip, writeZip, replaceRunText, type ScheduleMerge } from './docx';
import { renderSaleTemplatePilot } from './sale-template-pilot';
import { scheduleRecords, type AppState } from './logic';
import { ALL_FIELDS } from './fields';
import { saleGroupErrors, saleGroupTotals, paiseText, salePeople } from './sale-grouped';
import { partitionScheduleLetter } from './partition';
import { formatDeedAmount } from './deed-money';
const paragraphs=/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g;
const text=(x:string)=>[...x.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)].map(m=>m[1]).join('').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&');
const norm=(s:string)=>s.toLowerCase().replace(/scheduel/g,'schedule').replace(/schedule\s*a?\s*part\s*1?/gi,'').replace(/schedule\s*a/gi,'').replace(/[^a-z0-9]/g,'');
const xmlText=(s:string)=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const p=(s:string)=>`<w:p><w:pPr><w:keepNext/></w:pPr><w:r><w:t xml:space="preserve">${xmlText(s)}</w:t></w:r></w:p>`;
const aliases:Record<string,string>={areainsqyards:'Extent in Sq.yards',areainsqmeters:'Extent in Sq.Meters',surveynumbers:'Survey No.',nearbyhousenumber:'Near H.No.',registrationdistrict:'District Registrar',registrationsubdistrict:'Sub-Registrar',localbodyvillagename:'Village',localbodytype:'Local Authority Type',floorarea:'Plinth Area',totalplintharea:'Plinth Area',floornumber:'Floors',rooftype:'Nature of House',marketvaluepersqyard:'Market Value Per Sq.Yard',marketofvaluers:'Market of Value Rs./-',municipalhousenos:'Municipal House Nos.',subjecthouseno:'Bearing H.No.',compoundwalllength:'Pilot Compound Wall Length'};
const branchNames:Record<string,string>={'IF OPEN PLACE':'OPEN PLACE','IF OPEN PLOT':'OPEN PLOT','IF DIMOLISHED HOUSE':'DEMOLISHED HOUSE','IF PART OPEN PLACE':'PART OPEN PLACE','IF HOUSE':'FINISHED HOUSE','IF HOUSE SEMI FINISHED':'SEMI FINISHED HOUSE','IF FLAT SEMI FINISHED':'SEMI FINISHED FLAT','IF FLAT FINISHED':'FINISHED FLAT'};
export async function renderGroupedSale(state:AppState){
 const errors=saleGroupErrors(state);if(errors.length)throw Error(errors.join(' '));
 const groups=state.saleGroups!, totals=saleGroupTotals(groups), properties=scheduleRecords(state);
 const source=await loadTemplate('sale-grouped-experimental-v1');
 if(await sha256(source)!=='14774ec2281bfe0624bfa77fc80b743b5c5bfecd865902a3bbe76a47474cf9b0')throw Error('Experimental Sale source integrity check failed.');
 
 const entries=await readZip(source);const xml=new TextDecoder().decode(entries.find(e=>e.name==='word/document.xml')!.data);
 const body=xml.match(/<w:body\b[^>]*>([\s\S]*)<\/w:body>/)![1];
 const nodes=body.match(/<w:(p|tbl|sectPr)\b[^>]*>[\s\S]*?<\/w:\1>/g)!;const words=nodes.map(text);
 const sellers=salePeople(state,'executant'),buyers=salePeople(state,'claimant');
 const adjusted={...state, form:{...state.form,consid:paiseText(totals.total!)}};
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
   const buyerNames=part.buyerIds.map(id=>buyers.find(p=>p.id===id)!.values.claimantName).join(' & ');
   const groupHeading=nodes[words.findIndex(t=>t.startsWith('SCHEDULE “A”'))];
   const start=words.findIndex(t=>t.trim()===`IF <${branchNames[m.variant]}>`);if(start<0)throw Error('Experimental Sale does not support this property category.');
   let heading=replaceRunText(groupHeading,/SCHEDULE “A”/g,()=>`SCHEDULE “${partitionScheduleLetter(gi)}”`);
   heading=replaceRunText(heading,/<Executant 1 Full Name>/g,()=>names);
   heading=replaceRunText(heading,/<\s*Executant 1 Relation>/g,()=>g.sellerIds.map(id=>{const v=sellers.find(p=>p.id===id)!.values;return [v.executantRelation,v.executantRelativeName].filter(Boolean).join(' ');}).filter(Boolean).join(' & '));
   heading=replaceRunText(heading,/<Schedule A Total Value>/g,()=>formatDeedAmount(paiseText(totals.totals[gi]!)));
   let partHeading=nodes[start+1];partHeading=replaceRunText(partHeading,/PART \(1\)/g,()=>`PART (${pi+1})`);partHeading=replaceRunText(partHeading,/<Schedule A Part 1>/g,()=>value);
   const buyerLine=replaceRunText(groupHeading,/[\s\S]+/,()=>`Vendee/s: ${buyerNames}.`);
   m.groupedSaleHeading=((pi===0?heading:'')+(g.parts.length>1?partHeading:'')+buyerLine).replace(/<w:pPr>/g,'<w:pPr><w:keepNext/>');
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
   m.groupedSaleReference=`SCHEDULE ${partitionScheduleLetter(gi)}${g.parts.length>1?` PART ${pi+1}`:''}`;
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
 finalDoc.data=new TextEncoder().encode(new TextDecoder().decode(finalDoc.data).replace(/<w:highlight\b[^>]*\/>/g,'').replace(/<w:shd\b[^>]*\/>/g,''));
 output.result.blob=new Blob([await writeZip(finalEntries) as any],{type:output.result.blob.type});
 return output;
}

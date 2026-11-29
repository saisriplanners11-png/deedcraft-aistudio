import records from './structured-template-records.json';
import { readZip, writeZip, ensureStampPaperSpace } from './docx';
import { scheduleRecords, type AppState } from './logic';
import { deedDate } from './deed-format';
import { titleCasePlaceName } from './place-names';

const paragraph=/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g;
const plain=(p:string)=>[...p.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)].map(m=>m[1]).join('');
const escape=(s:string)=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');

/** Source-style, property-scoped factual particulars; empty inputs emit no labels. */
export async function appendStructuredPropertyRecords(blob:Blob,state:AppState):Promise<Blob>{
  const properties=scheduleRecords(state);
  const entries=await readZip(new Uint8Array(await blob.arrayBuffer()));
  const document=entries.find(entry=>entry.name==='word/document.xml')!;
  let index=0,inserted=0;
  let xml=new TextDecoder().decode(document.data).replace(paragraph,p=>{
    if(!/^All that\b/i.test(plain(p).trim()))return p;
    const property=properties[index++];
    if(!property)throw Error('Structured property record count mismatch.');
    if(property.category!=='Flat')return p;
    const clauses=records.flat.flatMap(field=>{
      const raw=(property.values[field.field]||'').trim();if(!raw)return [];
      const value=field.format==='date'?deedDate(raw):field.format==='place'?titleCasePlaceName(raw):raw;
      if(!value)throw Error(`Property ${property.id}: enter a valid ${field.label.replace(/[: ]+$/,'')}.`);
      return [{label:field.label,value}];
    });
    if(!clauses.length)return p;
    inserted++;
    const pPr=p.match(/<w:pPr\b[^>]*>[\s\S]*?<\/w:pPr>/)?.[0]||'';
    const rPr=(p.match(/<w:rPr\b[^>]*>[\s\S]*?<\/w:rPr>/)?.[0]||'<w:rPr></w:rPr>').replace(/<w:b(?:Cs)?\b[^>]*\/>/g,'');
    const run=(text:string,bold:boolean)=>'<w:r>'+rPr.replace('</w:rPr>','<w:b w:val="'+(bold?'1':'0')+'"/></w:rPr>')+'<w:t xml:space="preserve">'+escape(text)+'</w:t></w:r>';
    return clauses.map(({label,value})=>'<w:p>'+pPr+run(label,false)+run(value,true)+'</w:p>').join('')+p;
  });
  if(index!==properties.length)throw Error('Structured property record count mismatch.');
  if(inserted)xml=ensureStampPaperSpace(xml,state.form.stampPaperMargin,state.form.stampPaperCount);
  document.data=new TextEncoder().encode(xml);
  return new Blob([await writeZip(entries) as any],{type:blob.type});
}

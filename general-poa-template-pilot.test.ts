import { readFile } from 'node:fs/promises';
import { expect, it, vi } from 'vitest';
vi.mock('./template', () => ({
  loadTemplate: async (id: string) => {
    const filenames: Record<string,string> = { 'general-poa-v2':'general-poa-template-v2.docx','general-poa-v3':'general-poa-template-v3.docx','general-poa-v1':'general-poa-template-v1.docx', 'sale-deed-v3':'sale-deed-template.docx', 'sale-deed-v10':'sale-deed-template-v10.docx', 'sale-deed-v12':'sale-deed-template-v12.docx' };
    return new Uint8Array(await readFile(filenames[id] || id));
  },
  loadSaleDeedTemplate: async () => new Uint8Array(await readFile('sale-deed-template-v12.docx')),
}));
import { prepareGeneralPoaTemplatePilot, GENERAL_POA_PILOT_SOURCE_HASH } from './general-poa-template-pilot';
import { sha256 } from './template-library-client';
import { readZip,writeZip,replaceRunText,validateGeneralPoaTemplate } from './docx';

it('pins the GPA review source, retains package parts and rejects changed uploads', async () => {
  const bytes = new Uint8Array(await readFile('notes/staged-template-migration/stage-0/frozen/templates/GPA for Consideration - Structured Template - New Additions Highlighted.docx'));
  expect(await sha256(bytes)).toBe(GENERAL_POA_PILOT_SOURCE_HASH);
  const {source} = await prepareGeneralPoaTemplatePilot(bytes);
  expect(source.kind).toBe('custom');
  if(source.kind!=='custom')throw Error('candidate expected');
  expect(source.validation.valid).toBe(true);
  const before=await readZip(bytes),after=await readZip(source.bytes);
  for(const part of before.filter(p=>p.name!=='word/document.xml'))expect(after.find(p=>p.name===part.name)?.data).toEqual(part.data);
  const changed=bytes.slice();changed[changed.length-1]^=1;
  await expect(prepareGeneralPoaTemplatePilot(changed)).rejects.toThrow('hash mismatch');
},30000);

it('rejects a lost appointment binding and missing principal identity without relaxing validation',async()=>{
 const bytes=new Uint8Array(await readFile('notes/staged-template-migration/stage-0/frozen/templates/GPA for Consideration - Structured Template - New Additions Highlighted.docx'));
 const {source}=await prepareGeneralPoaTemplatePilot(bytes);if(source.kind!=='custom')throw Error('candidate expected');
 for(const pattern of [/<Friend\/Relationship>/g,/<EXECUTANT NAME>/g,/TO RECEIVE/g,/TO SELL AND CONVEY/g]){
  const parts=await readZip(source.bytes),doc=parts.find(p=>p.name==='word/document.xml')!;
  doc.data=new TextEncoder().encode(new TextDecoder().decode(doc.data).replace(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g,p=>replaceRunText(p,pattern,()=> 'REMOVED')));
  expect((await validateGeneralPoaTemplate(await writeZip(parts),source.fieldContract)).valid).toBe(false);
 }
},30000);

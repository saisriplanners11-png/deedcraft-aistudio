import { readFile } from 'node:fs/promises';
import { expect, it, vi } from 'vitest';
vi.mock('./template', () => ({
  loadTemplate: async (id: string) => {
    const filenames: Record<string,string> = { 'agreement-sale-gpa-v3':'agreement-sale-gpa-template-v3.docx','agreement-sale-gpa-v1':'agreement-sale-gpa-template-v1.docx', 'sale-deed-v3':'sale-deed-template.docx', 'sale-deed-v10':'sale-deed-template-v10.docx', 'sale-deed-v12':'sale-deed-template-v12.docx' };
    return new Uint8Array(await readFile(filenames[id] || id));
  },
  loadSaleDeedTemplate: async () => new Uint8Array(await readFile('sale-deed-template-v12.docx')),
}));
import { prepareAgreementSaleGpaTemplatePilot, AGREEMENT_SALE_GPA_PILOT_SOURCE_HASH } from './agreement-sale-gpa-template-pilot';
import { sha256 } from './template-library-client';
import { readZip,writeZip,replaceRunText,validateAgreementSaleGpaTemplate } from './docx';

it('pins the Agreement review source, retains package parts and rejects changed uploads', async () => {
  const bytes = new Uint8Array(await readFile('notes/staged-template-migration/stage-0/frozen/templates/Agreement of Sale cum GPA - Structured Template - New Additions Highlighted.docx'));
  expect(await sha256(bytes)).toBe(AGREEMENT_SALE_GPA_PILOT_SOURCE_HASH);
  const {source} = await prepareAgreementSaleGpaTemplatePilot(bytes);
  expect(source.kind).toBe('custom');
  if(source.kind!=='custom')throw Error('candidate expected');
  expect(source.validation.valid).toBe(true);
  const before=await readZip(bytes),after=await readZip(source.bytes);
  for(const part of before.filter(p=>p.name!=='word/document.xml'))expect(after.find(p=>p.name===part.name)?.data).toEqual(part.data);
  const changed=bytes.slice();changed[changed.length-1]^=1;
  await expect(prepareAgreementSaleGpaTemplatePilot(changed)).rejects.toThrow('hash mismatch');
},30000);

it('rejects a lost possession boundary and missing principal identity without relaxing validation',async()=>{
 const bytes=new Uint8Array(await readFile('notes/staged-template-migration/stage-0/frozen/templates/Agreement of Sale cum GPA - Structured Template - New Additions Highlighted.docx'));
 const {source}=await prepareAgreementSaleGpaTemplatePilot(bytes);if(source.kind!=='custom')throw Error('candidate expected');
 for(const pattern of [/<WITHOUT POSSESSION>/g,/<EXECUTANT NAME>/g]){
  const parts=await readZip(source.bytes),doc=parts.find(p=>p.name==='word/document.xml')!;
  doc.data=new TextEncoder().encode(new TextDecoder().decode(doc.data).replace(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g,p=>replaceRunText(p,pattern,()=> 'REMOVED')));
  expect((await validateAgreementSaleGpaTemplate(await writeZip(parts),source.fieldContract)).valid).toBe(false);
 }
},30000);

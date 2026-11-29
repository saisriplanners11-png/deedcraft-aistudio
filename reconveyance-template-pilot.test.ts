import { readFile } from 'node:fs/promises';
import { expect, it, vi } from 'vitest';
vi.mock('./template', () => ({
 loadTemplate: async (id: string) => new Uint8Array(await readFile(({ 'reconveyance-deed-v1':'reconveyance-deed-template-v1.docx','gift-deed-v5':'gift-deed-template-v5.docx','gift-deed-v7':'gift-deed-template-v7.docx','release-deed-v2':'release-deed-template-v2.docx','release-deed-v1':'release-deed-template-v1.docx','sale-deed-v10':'sale-deed-template-v10.docx','sale-deed-v12':'sale-deed-template-v12.docx','sale-deed-v3':'sale-deed-template.docx' } as Record<string,string>)[id] || id)),
 loadSaleDeedTemplate: async () => new Uint8Array(await readFile('sale-deed-template-v12.docx')),
}));
import {prepareReconveyanceTemplatePilot, RECONVEYANCE_PILOT_SOURCE_HASHES} from './reconveyance-template-pilot';
import {sha256} from './template-library-client';
import {readZip,validateReconveyanceTemplate,writeZip,replaceRunText} from './docx';

it('pins Gift source bytes and preserves package parts outside the generation body',async()=>{
 const bytes=new Uint8Array(await readFile('notes/staged-template-migration/stage-0/frozen/templates/Reconveyance - Bank - Structured Template - New Additions Highlighted.docx'));
 expect(await sha256(bytes)).toBe(RECONVEYANCE_PILOT_SOURCE_HASHES.bank);
 const {source}=await prepareReconveyanceTemplatePilot(bytes);expect(source.kind).toBe('custom');if(source.kind!=='custom')throw Error('candidate expected');expect(source.validation.valid).toBe(true);
 const original=await readZip(bytes),adapted=await readZip(source.bytes);
 for(const part of original.filter(p=>p.name!=='word/document.xml'))expect(adapted.find(p=>p.name===part.name)?.data).toEqual(part.data);
 const changed=bytes.slice();changed[changed.length-1]^=1;await expect(prepareReconveyanceTemplatePilot(changed)).rejects.toThrow(/hash mismatch/);
},30000);

it('does not weaken Gift validation for a candidate missing required identity bindings',async()=>{
 const bytes=new Uint8Array(await readFile('notes/staged-template-migration/stage-0/frozen/templates/Reconveyance - Bank - Structured Template - New Additions Highlighted.docx'));
 const {source}=await prepareReconveyanceTemplatePilot(bytes);if(source.kind!=='custom')throw Error('candidate expected');
 const entries=await readZip(source.bytes),document=entries.find(e=>e.name==='word/document.xml')!;
 document.data=new TextEncoder().encode(new TextDecoder().decode(document.data).replace(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g,p=>replaceRunText(p,/<Executant Adhar Number>/g,()=>'')));
 const check=await validateReconveyanceTemplate(await writeZip(entries));expect(check.valid).toBe(false);expect(check.errors.join(' ')).toMatch(/Adhar Number/);
},30000);
it('pins person-to-person source bytes and preserves package parts outside the generation body',async()=>{
 const bytes=new Uint8Array(await readFile('notes/staged-template-migration/stage-0/frozen/templates/Reconveyance - Person to Person - Structured Template - New Additions Highlighted.docx'));
 expect(await sha256(bytes)).toBe(RECONVEYANCE_PILOT_SOURCE_HASHES.person);
 const {source}=await prepareReconveyanceTemplatePilot(bytes);expect(source.kind).toBe('custom');if(source.kind!=='custom')throw Error('candidate expected');expect(source.validation.valid).toBe(true);
 const original=await readZip(bytes),adapted=await readZip(source.bytes);
 for(const part of original.filter(p=>p.name!=='word/document.xml'))expect(adapted.find(p=>p.name===part.name)?.data).toEqual(part.data);
 const changed=bytes.slice();changed[changed.length-1]^=1;await expect(prepareReconveyanceTemplatePilot(changed)).rejects.toThrow(/hash mismatch/);
},30000);


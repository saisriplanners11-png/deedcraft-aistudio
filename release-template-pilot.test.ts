import { readFile } from 'node:fs/promises';
import { expect, it, vi } from 'vitest';
vi.mock('./template', () => ({
 loadTemplate: async (id: string) => new Uint8Array(await readFile(({ 'release-deed-v2':'release-deed-template-v2.docx','release-deed-v1':'release-deed-template-v1.docx','sale-deed-v10':'sale-deed-template-v10.docx','sale-deed-v12':'sale-deed-template-v12.docx','sale-deed-v3':'sale-deed-template.docx' } as Record<string,string>)[id] || id)),
 loadSaleDeedTemplate: async () => new Uint8Array(await readFile('sale-deed-template-v12.docx')),
}));
import {prepareReleaseTemplatePilot, RELEASE_PILOT_SOURCE_HASH} from './release-template-pilot';
import {sha256} from './template-library-client';
import {readZip,validateReleaseTemplate,writeZip,replaceRunText} from './docx';

it('pins Release source bytes and preserves package parts outside the generation body',async()=>{
 const bytes=new Uint8Array(await readFile('notes/staged-template-migration/stage-0/frozen/templates/Release Deed - Structured Template - New Additions Highlighted.docx'));
 expect(await sha256(bytes)).toBe(RELEASE_PILOT_SOURCE_HASH);
 const {source}=await prepareReleaseTemplatePilot(bytes);expect(source.kind).toBe('custom');if(source.kind!=='custom')throw Error('candidate expected');expect(source.validation.valid).toBe(true);
 const original=await readZip(bytes),adapted=await readZip(source.bytes);
 for(const part of original.filter(p=>p.name!=='word/document.xml'))expect(adapted.find(p=>p.name===part.name)?.data).toEqual(part.data);
 const changed=bytes.slice();changed[changed.length-1]^=1;await expect(prepareReleaseTemplatePilot(changed)).rejects.toThrow(/hash mismatch/);
},30000);

it('does not weaken Release validation for a candidate missing released flat bindings',async()=>{
 const bytes=new Uint8Array(await readFile('notes/staged-template-migration/stage-0/frozen/templates/Release Deed - Structured Template - New Additions Highlighted.docx'));
 const {source}=await prepareReleaseTemplatePilot(bytes);if(source.kind!=='custom')throw Error('candidate expected');
 const entries=await readZip(source.bytes),document=entries.find(e=>e.name==='word/document.xml')!;
 document.data=new TextEncoder().encode(new TextDecoder().decode(document.data).replace(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g,p=>replaceRunText(p,/<Shared UDS>/g,()=>'')));
 const check=await validateReleaseTemplate(await writeZip(entries));expect(check.valid).toBe(false);expect(check.errors.join(' ')).toMatch(/Shared UDS/);
},30000);

import { readFile } from 'node:fs/promises';
import { expect, it, vi } from 'vitest';
vi.mock('./template', () => ({
  loadTemplate: async (id: string) => {
    const filenames: Record<string,string> = { 'sale-deed-v3':'sale-deed-template.docx', 'sale-deed-v10':'sale-deed-template-v10.docx', 'sale-deed-v12':'sale-deed-template-v12.docx' };
    return new Uint8Array(await readFile(filenames[id] || id));
  },
  loadSaleDeedTemplate: async () => new Uint8Array(await readFile('sale-deed-template-v12.docx')),
}));
import { prepareSaleTemplatePilot, SALE_PILOT_SOURCE_HASH } from './sale-template-pilot';
import { sha256 } from './template-library-client';
import { readZip } from './docx';
import { initialState } from './logic';
import { scheduleMergesFor } from './merge';
import { newDraft, draftReducer, appStateFor } from './source-draft';

it('pins the Sale review source, retains package parts and rejects changed uploads', async () => {
  const bytes = new Uint8Array(await readFile('notes/staged-template-migration/stage-0/frozen/templates/Sale Deed - Structured Template - New Additions Highlighted.docx'));
  expect(await sha256(bytes)).toBe(SALE_PILOT_SOURCE_HASH);
  const {source} = await prepareSaleTemplatePilot(bytes);
  expect(source.kind).toBe('custom');
  if(source.kind!=='custom')throw Error('candidate expected');
  expect(source.validation.valid).toBe(true);
  const before=await readZip(bytes),after=await readZip(source.bytes);
  for(const part of before.filter(p=>p.name!=='word/document.xml'))expect(after.find(p=>p.name===part.name)?.data).toEqual(part.data);
  const changed=bytes.slice();changed[changed.length-1]^=1;
  await expect(prepareSaleTemplatePilot(changed)).rejects.toThrow('hash mismatch');
},30000);

it('keeps supplemental agreement dates separate from development and title dates after save resolution', () => {
  let draft = newDraft();
  for (const [key,value] of Object.entries({ category:'Flat',flatStage:'Finished',developmentDocDate:'2020-01-02',supplementalDocDate:'2021-03-04' }))
    draft=draftReducer(draft,{type:'manual',key:'property|primary|'+key,value});
  const restored=appStateFor(JSON.parse(JSON.stringify(draft)));
  const state={...initialState,...restored,category:'Flat',form:{...restored.form,flatStage:'Finished'},additionalSchedules:[{id:'second',category:'Flat',unit:'Sq. Yards',docNames:[],values:{...restored.form,flatStage:'Finished',developmentDocDate:'2022-05-06',supplementalDocDate:'2023-07-08'}}]};
  const records=scheduleMergesFor(state);
  expect(records[0].values['Supplemental Agreement Date']).toBe('04-03-2021');
  expect(records[1].values['Supplemental Agreement Date']).toBe('08-07-2023');
  expect(records[0].values['Document Date']).toBe('02-01-2020');
  expect(records[1].values['Document Date']).toBe('06-05-2022');
});

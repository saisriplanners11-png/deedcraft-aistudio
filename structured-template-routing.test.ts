import {expect,it,vi} from 'vitest';
vi.mock('./structured-template-activation.json',()=>({default:{enabled:true,releaseId:'category-1-structured-release-1'}}));
import {structuredDefaultVersion} from './structured-template-routing';
import {defaultTemplateForDraft,updateSavedDeedTemplate} from './template-version-status';
import {newDraft} from './source-draft';
import {DEED_PRESERVATION_VERSION} from './deed-preservation';
import type {SavedDeed} from './saved-deeds';
import {templateRequest} from './template-library-client';

it('routes all eight immutable sources without mapping unknown or custom IDs',()=>{
  const mapping={'sale-deed-v12':'sale-deed-v16','sale-deed-v13':'sale-deed-v16','sale-deed-v14':'sale-deed-v16','sale-deed-v17':'sale-deed-v16','gift-deed-v7':'gift-deed-v8','gift-municipal-v4':'gift-municipal-v5','release-deed-v2':'release-deed-v3','agreement-sale-gpa-v5':'agreement-sale-gpa-v6','general-poa-v4':'general-poa-v5','reconveyance-deed-v2':'reconveyance-deed-v3','reconveyance-deed-v1':'reconveyance-person-v2'};
  for(const [previous,next] of Object.entries(mapping))expect(structuredDefaultVersion(previous)).toBe(next);
  expect(structuredDefaultVersion('custom:unchanged')).toBe('custom:unchanged');
});
it('refreshes metadata without changing saved facts, files, edit dates or explicit custom selection',()=>{
  const draft=newDraft(),files={primary:[]};
  const deed={draft,sourceFiles:files,templateMode:'built-in',updatedAt:'kept',generationManifest:{templateVersionId:'sale-deed-v12',preservationVersion:DEED_PRESERVATION_VERSION}} as unknown as SavedDeed;
  const updated=updateSavedDeedTemplate(deed,{});
  expect(updated.libraryTemplate?.versionId).toBe('sale-deed-v16');
  expect(updated.draft).toBe(draft);expect(updated.sourceFiles).toBe(files);expect(updated.updatedAt).toBe('kept');expect(updated.generationManifest).toBeNull();
  const custom={...deed,templateMode:'custom' as const,customTemplate:{name:'explicit.docx'}} as SavedDeed;
  expect(updateSavedDeedTemplate(custom,{})).toBe(custom);
  expect(defaultTemplateForDraft({...draft,instrumentId:'reconveyance'}, {},null,false)?.versionId).toBe('reconveyance-person-v2');
});
it('identifies the renderer without dropping caller request headers',async()=>{
  const request=vi.fn(async()=>new Response(JSON.stringify({active:{}}),{status:200}));
  vi.stubGlobal('fetch',request);
  try{
    await expect(templateRequest('',{headers:{'X-Test-Header':'retained'}})).resolves.toEqual({active:{}});
    const options=(request.mock.calls as unknown as [string,RequestInit][])[0][1];
    const headers=new Headers(options.headers);
    expect(headers.get('X-Deedcraft-Renderer')).toBe('category-1-structured-release-1');
    expect(headers.get('X-Test-Header')).toBe('retained');
  }finally{vi.unstubAllGlobals();}
});

it('moves saved v17 metadata back to v16 while retaining the same draft and files',()=>{
  const draft=newDraft(),sourceFiles={primary:[]};
  const deed={draft,sourceFiles,templateMode:'built-in',updatedAt:'kept',libraryTemplate:{family:'sale',versionId:'sale-deed-v17',hash:'old'},generationManifest:{templateVersionId:'sale-deed-v17',preservationVersion:DEED_PRESERVATION_VERSION}} as unknown as SavedDeed;
  for(const defaults of [{},{sale:deed.libraryTemplate!}]){
    const updated=updateSavedDeedTemplate(deed,defaults);
    expect(updated.libraryTemplate?.versionId).toBe('sale-deed-v16');
    expect(updated.draft).toBe(draft);expect(updated.sourceFiles).toBe(sourceFiles);
    expect(updated.updatedAt).toBe('kept');expect(updated.generationManifest).toBeNull();
  }
});

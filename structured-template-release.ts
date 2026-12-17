import { loadTemplate } from './template';
import { partyRecords, type AppState } from './logic';
import { isBankReconveyance } from './reconveyance';
import { isMunicipalGift } from './municipal-gift';
import { prepareSaleTemplatePilot, renderSaleTemplatePilot } from './sale-template-pilot';
import { prepareReleaseTemplatePilot, renderReleaseTemplatePilot } from './release-template-pilot';
import { prepareGiftTemplatePilot, renderGiftTemplatePilot } from './gift-template-pilot';
import { prepareMunicipalGiftTemplatePilot, renderMunicipalGiftTemplatePilot } from './municipal-gift-template-pilot';
import { prepareReconveyanceTemplatePilot, renderReconveyanceTemplatePilot } from './reconveyance-template-pilot';
import { prepareAgreementSaleGpaTemplatePilot, renderAgreementSaleGpaTemplatePilot } from './agreement-sale-gpa-template-pilot';
import { prepareGeneralPoaTemplatePilot, renderGeneralPoaTemplatePilot } from './general-poa-template-pilot';
import { appendStructuredPropertyRecords } from './structured-template-records';
import { readZip, writeZip, replaceRunText, formatDeedSignatureCaptions } from './docx';

export const STRUCTURED_RELEASE_ID='category-1-structured-release-1';
export const STRUCTURED_RELEASE_VERSIONS={
  sale:'sale-deed-v17',release:'release-deed-v3',gift:'gift-deed-v8',
  municipal:'gift-municipal-v5',agreement:'agreement-sale-gpa-v6',gpa:'general-poa-v5',
  bank:'reconveyance-deed-v3',person:'reconveyance-person-v2',
} as const;
export type StructuredReleaseKey=keyof typeof STRUCTURED_RELEASE_VERSIONS;

const handlers={
  sale:{prepare:prepareSaleTemplatePilot,render:renderSaleTemplatePilot},
  release:{prepare:prepareReleaseTemplatePilot,render:renderReleaseTemplatePilot},
  gift:{prepare:prepareGiftTemplatePilot,render:renderGiftTemplatePilot},
  municipal:{prepare:prepareMunicipalGiftTemplatePilot,render:renderMunicipalGiftTemplatePilot},
  agreement:{prepare:prepareAgreementSaleGpaTemplatePilot,render:renderAgreementSaleGpaTemplatePilot},
  gpa:{prepare:prepareGeneralPoaTemplatePilot,render:renderGeneralPoaTemplatePilot},
  bank:{prepare:prepareReconveyanceTemplatePilot,render:renderReconveyanceTemplatePilot},
  person:{prepare:prepareReconveyanceTemplatePilot,render:renderReconveyanceTemplatePilot},
};
export function structuredReleaseKey(state:AppState):StructuredReleaseKey{
  switch(state.deedType){
    case 'Sale':return 'sale';case 'Release':return 'release';
    case 'Gift':return isMunicipalGift(state)?'municipal':'gift';
    case 'Agreement of Sale Cum GPA':return 'agreement';
    case 'GPA/Power of Attorney':return 'gpa';
    case 'Deed Of Reconvayance':return isBankReconveyance(state)?'bank':'person';
    default:throw Error('No structured release template is registered for this deed.');
  }
}
export const structuredReleaseKeyForVersion=(id:string)=>Object.entries({...STRUCTURED_RELEASE_VERSIONS,...(['sale-deed-v13','sale-deed-v14','sale-deed-v15','sale-deed-v16'].includes(id)?{sale:id}:{})}).find(([,version])=>version===id)?.[0] as StructuredReleaseKey|undefined;

export async function prepareStructuredRelease(key:StructuredReleaseKey,bytes?:Uint8Array){
  return handlers[key].prepare(bytes||await loadTemplate(STRUCTURED_RELEASE_VERSIONS[key]));
}

/** One production dispatch path. Explicit custom sources never enter this path. */
export async function renderStructuredRelease(state:AppState,versionId:string,bytes?:Uint8Array){
  const key=structuredReleaseKey(state);
  if(STRUCTURED_RELEASE_VERSIONS[key]!==versionId && !(key==='sale' && ['sale-deed-v13','sale-deed-v14','sale-deed-v15','sale-deed-v16'].includes(versionId)))throw Error('The structured template does not match the selected deed/party opening.');
  for(const side of ['executant','claimant'] as const){
    const ids=new Set<string>([(side==='executant'?state.primaryExecutantId:state.primaryClaimantId)||'primary']);
    for(const record of side==='executant'?state.additionalExecutants:state.additionalClaimants){
      if(!record.id||ids.has(record.id))throw Error('Missing/duplicate saved '+side+' record ID.');
      ids.add(record.id);
    }
  }
  const source=bytes||await loadTemplate(versionId);
  const rendered=await handlers[key].render(source,state,{completeIdentityFields:true,propertyRecordExtensions:true});
  if(key==='agreement'||key==='gpa')rendered.result.blob=await appendStructuredPropertyRecords(rendered.result.blob,state);
  const parts=await readZip(new Uint8Array(await rendered.result.blob.arrayBuffer()));
  const document=parts.find(part=>part.name==='word/document.xml')!;
  let formHeading=0;
  const sourceXml=key==='bank'?formatDeedSignatureCaptions(new TextDecoder().decode(document.data),partyRecords(state,'executant').length,partyRecords(state,'claimant').length):new TextDecoder().decode(document.data);
  const xml=sourceXml.replace(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g,(p,offset:number)=>{
    const wording=[...p.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)].map(m=>m[1]).join('');
    // A repeated identity must not repeat the source's continuation section.
    // The stamp executor has already installed the requested empty-paragraph
    // sheet boundaries; forms retain their own heading/separator pagination.
    if(/\b(?:Aged|R\/o|Hereinafter)\b/i.test(wording))p=p.replace(/<w:sectPr\b[^>]*>[\s\S]*?<\/w:sectPr>/g,'');
    if(/PHOTOGRAPHS AND FINGERPRINTS/.test(wording)&&formHeading++>0)p=p.replace(/<w:pageBreakBefore\b[^>]*\/>/g,'');
    if(/^1\. FLOW OF TITLE/.test(wording.trim()))p=p.replace(/<w:pageBreakBefore\b[^>]*\/>/g,'');
    if(/^STATEMENT OF MARKET VALUE/.test(wording.trim())&&!/<w:keepNext\b/.test(p)){
      p=/<w:pPr\b/.test(p)?p.replace(/(<w:pPr\b[^>]*>)/,'$1<w:keepNext/>'):p.replace(/(<w:p\b[^>]*>)/,'$1<w:pPr><w:keepNext/></w:pPr>');
    }
    const signatures=wording.trim().match(/^(SIGNATURES? OF THE (?:VENDORS?|DONORS?|RELEASORS?)[.]?)\s*(SIGNATURES? OF THE (?:VENDEES?|DONEES?|RELEASEES?)[.]?)$/);
    if(signatures && !['sale-deed-v15','sale-deed-v16','sale-deed-v17'].includes(versionId)){
      // Right-aligned tabs in the supplied paired caption can clip plural
      // roles in Word-compatible renderers. Retain its runs/font in two cells.
      const width=Number(p.match(/<w:tab\b[^>]*w:pos="(\d+)"/)?.[1]||9760);
      const cell=(caption:string,alignment:string)=>{
        let content=replaceRunText(p,/[\s\S]+/,()=>caption).replace(/<w:tab\b[^>]*\/>/g,'').replace(/<w:tabs\b[^>]*>[\s\S]*?<\/w:tabs>|<w:jc\b[^>]*\/>|<w:ind\b[^>]*\/>/g,'');
        content=content.replace(/(<w:pPr\b[^>]*>)/,'$1<w:jc w:val="'+alignment+'"/>');
        return '<w:tc><w:tcPr><w:tcW w:w="2500" w:type="pct"/></w:tcPr>'+content+'</w:tc>';
      };
      const nested=sourceXml.lastIndexOf('<w:tc>',offset)>sourceXml.lastIndexOf('</w:tc>',offset);
      // Word requires a paragraph after a nested table at the end of a cell.
      return '<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="0" w:type="dxa"/><w:right w:w="0" w:type="dxa"/></w:tblCellMar><w:tblBorders><w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/><w:insideH w:val="nil"/><w:insideV w:val="nil"/></w:tblBorders></w:tblPr><w:tblGrid><w:gridCol w:w="'+Math.floor(width/2)+'"/><w:gridCol w:w="'+Math.floor(width/2)+'"/></w:tblGrid><w:tr><w:trPr><w:cantSplit/></w:trPr>'+cell(signatures[1],'left')+cell(signatures[2],'right')+'</w:tr></w:tbl>'+(nested?'<w:p/>':'');
    }
    return p;
  });
  document.data=new TextEncoder().encode(xml);
  rendered.result.blob=new Blob([await writeZip(parts) as any],{type:rendered.result.blob.type});
  return {...rendered,templateVersionId:versionId,releaseId:STRUCTURED_RELEASE_ID};
}

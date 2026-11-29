import {readZip,replaceRunText} from './docx';
import {type AppState} from './logic';
import {deedDate,deedAadhaar,deedMobile} from './deed-format';
import {ageFrom} from './party-age';
import {personalAddress} from './party-address';
const paragraph=/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g;
const plain=(p:string)=>[...p.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)].map(m=>m[1]).join('').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&apos;/g,"'");
const escapeXml=(s:string)=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
/** Keep prototype paragraph/font properties while applying value-only emphasis. */
function present(prototype:string,value:string,boldValues:string[]=[]){
 const properties=prototype.match(/<w:pPr\b[^>]*>[\s\S]*?<\/w:pPr>/)?.[0]||'';
 const font=prototype.match(/<w:rPr\b[^>]*>[\s\S]*?<\/w:rPr>/)?.[0]?.replace(/<w:b(?:Cs)?\b[^>]*\/>/g,'').replace(/<\/w:rPr>/,'')||'<w:rPr>';
 const bold=boldValues.filter(Boolean).sort((a,b)=>b.length-a.length);let at=0,runs='';
 const run=(t:string,b:boolean)=>t?'<w:r>'+font+'<w:b w:val="'+(b?'1':'0')+'"/></w:rPr><w:t xml:space="preserve">'+escapeXml(t)+'</w:t></w:r>':'';
 while(at<value.length){let found=-1,selected='';for(const b of bold){const i=value.indexOf(b,at);if(i>=0&&(found<0||i<found)){found=i;selected=b;}}if(found<0){runs+=run(value.slice(at),false);break;}runs+=run(value.slice(at,found),false)+run(selected,true);at=found+selected.length;}
 return (prototype.match(/^<w:p(?:\s[^>]*)?>/)?.[0]||'<w:p>')+properties+runs+'</w:p>';
}
/** Executes only the pinned bank source's company identity paragraphs. */
export async function companyOpening(bytes:Uint8Array,state:AppState){
 const f=state.form,v=(s:string)=>(f['executant'+s]||'').trim();
 const entries=await readZip(bytes),xml=new TextDecoder().decode(entries.find(e=>e.name==='word/document.xml')!.data).replace(/<w:highlight\b[^>]*\/>/g,'').replace(/<w:shd\b[^>]*\/>/g,''),ps=xml.match(paragraph)||[];
 const head=ps.find(p=>plain(p).startsWith('M/s. <BANK NAME>'))!,details=ps.find(p=>plain(p).startsWith('Company classification:'))!,rep=ps.find(p=>plain(p).startsWith('Represented herein by <Representative Designation>'))!;
 if(!head||!details||!rep)throw Error('Company source identity prototypes missing.');
 const combinedOffice=v('EntityAddress').replace(/^(?:having (?:its |the )?)?(?:registered\s*(?:\/\s*principal)?\s*office)(?:\s*address)?\s*(?:at|:)?\s*/i,'');
 const structuredOffice=[v('EntityHNo')?'H.No.'+v('EntityHNo'):'',v('EntityLocality'),v('EntityVillage'),v('EntityMandal')?v('EntityMandal').replace(/(?:\s+Mandal)+$/i,'')+' Mandal':'',v('EntityDistrict')?'District:'+v('EntityDistrict'):'',v('EntityState')?'State:'+v('EntityState'):'',v('EntityPinCode')?'Pin Code:'+v('EntityPinCode'):''].filter(Boolean).join(', ');
 const office=combinedOffice||structuredOffice;
 const compare=(s:string)=>s.replace(/[\s,.:;-]+/g,'').toLowerCase();
 const fields:Record<string,string>={'BANK NAME':v('EntityName')||f.bankName||'','Entered Companies Act':v('CompanyAct'),'Entity Address':office,'Entity House No.':v('EntityHNo'),'Entity Locality':v('EntityLocality'),'Entity Village / City / Town':v('EntityVillage'),'Entity Mandal':v('EntityMandal').replace(/(?:\s+Mandal)+$/i,''),'Entity District':v('EntityDistrict'),'Entity State':v('EntityState'),'Entity PIN':v('EntityPinCode'),'Entity Landmark':v('EntityLandmark'),'Entity Branch Office':v('EntityBranchOffice'),'Entity Communication Address':v('EntityCommunicationAddress')};
 const structured=['EntityHNo','EntityLocality','EntityVillage','EntityMandal','EntityDistrict','EntityState','EntityPinCode'].some(k=>!!v(k));
 const conditions:Record<string,boolean>={'COMPANIES ACT ENTERED':!!v('CompanyAct'),'REGISTERED OFFICE ENTERED':!!office,'STRUCTURED OFFICE ADDRESS ENTERED':structured,'DISTINCT OFFICE LANDMARK ENTERED':!!v('EntityLandmark')&&!compare(office).includes(compare(v('EntityLandmark'))),'BRANCH OFFICE ENTERED':!!v('EntityBranchOffice'),'ANY REGISTERED OFFICE DETAILS ENTERED':!!office||structured,'DISTINCT COMMUNICATION ADDRESS ENTERED':v('EntityCommunicationSame')!=='Yes'&&!!v('EntityCommunicationAddress')&&compare(v('EntityCommunicationAddress'))!==compare(office)&&compare(v('EntityCommunicationAddress'))!==compare(v('EntityBranchOffice'))};
 const stack:{parent:boolean;matched:boolean;active:boolean}[]=[];let active=true;
 const opening=plain(head).split(/(<[^<>]+>)/g).map(token=>{
  if(!token.startsWith('<'))return active?token:'';const key=token.slice(1,-1);
  if(key.startsWith('IF ')){const yes=conditions[key.slice(3)];if(yes===undefined)throw Error('Unknown company condition '+key);stack.push({parent:active,matched:yes,active:active&&yes});active=active&&yes;return '';}
  if(key.startsWith('ELSE IF ')){const s=stack.at(-1);if(!s)throw Error('Unbalanced company condition');const yes=conditions[key.slice(8)];if(yes===undefined)throw Error('Unknown company condition');active=s.parent&&!s.matched&&yes;s.matched||=yes;return '';}
  if(key==='ELSE'){const s=stack.at(-1);if(!s)throw Error('Unbalanced company else');active=s.parent&&!s.matched;s.matched=true;return '';}
  if(key==='END IF'){const s=stack.pop();if(!s)throw Error('Unbalanced company end');active=s.parent;return '';}
  if(!(key in fields))throw Error('Unknown company field '+key);return active?fields[key]:'';
 }).join('');
 if(stack.length)throw Error('Unclosed company condition');
 const h=opening;
 const extraOffice=combinedOffice&&structured?
   [v('EntityHNo')&&!compare(combinedOffice).includes(compare(v('EntityHNo')))?'H.No.'+v('EntityHNo'):'',
    v('EntityLocality')&&!compare(combinedOffice).includes(compare(v('EntityLocality')))?v('EntityLocality'):'',
    v('EntityVillage')&&!compare(combinedOffice).includes(compare(v('EntityVillage')))?v('EntityVillage'):'',
    v('EntityMandal')&&!compare(combinedOffice).includes(compare(v('EntityMandal')))?v('EntityMandal').replace(/(?:\s+Mandal)+$/i,'')+' Mandal':'',
    v('EntityDistrict')&&!compare(combinedOffice).includes(compare(v('EntityDistrict')))?'District:'+v('EntityDistrict'):'',
    v('EntityState')&&!compare(combinedOffice).includes(compare(v('EntityState')))?'State:'+v('EntityState'):'',
    v('EntityPinCode')&&!compare(combinedOffice).includes(compare(v('EntityPinCode')))?'Pin Code:'+v('EntityPinCode'):''].filter(Boolean).join(', '):'';
 const clauses=plain(details).split(';').map(part=>part.trim());
 const detailFields:Record<string,string>={'Company Classification':v('CompanyClassification'),'Company CIN':v('CompanyCin'),'Company DIN':v('CompanyDin'),'Entity Incorporation Date':deedDate(v('EntityIncorporationDate')),'Entity PAN':v('EntityPan'),'Entity Mobile':deedMobile(v('EntityMobile')),'Entity Email':v('EntityEmail'),'Entity Nature':v('EntityNature'),'Entity Aadhaar':deedAadhaar(v('EntityAadhaar')),'Entity TIN':v('EntityTin'),'Entity TAN':v('EntityTan'),'ID Proof Type':v('EntityIdProof'),'ID Proof Number':v('EntityIdProofNo'),'Entered Yes / No':v('EntityForm9798'),'Board Resolution Reference':v('CompanyBoardResolution')};
 const rendered=clauses.filter(c=>[...c.matchAll(/<([^<>]+)>/g)].every(m=>!!detailFields[m[1]])).map(c=>c.replace(/<([^<>]+)>/g,(_a,k)=>detailFields[k]));
 // A half-entered identification clause must not silently discard its entered half.
 if(!!v('EntityIdProof')!==!!v('EntityIdProofNo'))throw Error('Complete company ID proof type and number.');
 const people=state.partyPeopleByParty?.['executant|'+(state.primaryExecutantId||'primary')]?.representatives||[];
 const representatives=people.filter(p=>p.name.trim()).map(p=>{
  const address=personalAddress({HNo:p.hNo,Locality:p.locality,Village:p.village,Mandal:p.mandal,District:p.district,State:p.state,PinCode:p.pinCode});
  const values:Record<string,string>={'Representative Designation':p.designation,'REPRESENTATIVE NAME':p.name,'Representative Relation':p.relation,'REPRESENTATIVE RELATIVE NAME':p.relationName,'Representative Age':p.dob?String(ageFrom(p.dob)):p.age,'Representative DOB':deedDate(p.dob),'Representative H.No.':p.hNo,'Representative Locality':p.locality,'Representative Village':p.village,'Representative Mandal':p.mandal,'Representative District':p.district,'Representative State':p.state,'Representative Pin Code':p.pinCode,'Representative Aadhaar':deedAadhaar(p.aadhaar),'Representative PAN':p.pan,'Representative Mobile':deedMobile(p.mobile)};
  let t=plain(rep);t=t.replace(/R\/o H.No\.<Representative H.No.>,[\s\S]*?Pin Code:<Representative Pin Code>,/,address?'R/o '+address+',':'');
  t=t.split(',').filter(c=>[...c.matchAll(/<([^<>]+)>/g)].every(m=>!!values[m[1]])).join(',').replace(/<([^<>]+)>/g,(_a,k)=>values[k]||'');return present(rep,t,[p.name,p.relationName]);
 });
 return present(head,h,[fields['BANK NAME']])+(extraOffice?present(details,'Office address particulars: '+extraOffice):'')+(rendered.length?present(details,rendered.join('; ').replace(/\.+$/,'')+'.',[v('CompanyCin'),v('CompanyDin')]):'')+representatives.join('');
}

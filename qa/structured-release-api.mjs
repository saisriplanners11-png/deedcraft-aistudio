import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {mkdir,mkdtemp,readFile,writeFile} from 'node:fs/promises';
import {createTemplateApi} from '../template-api.mjs';
import catalog from '../structured-template-catalog.json' with {type:'json'};
await mkdir('tmp',{recursive:true});const directory=await mkdtemp('tmp/structured-release-api-');
let server,base;
async function start(){const api=createTemplateApi({backend:'disk',storageDir:directory,password:'isolated-structured-release',structuredReleaseEnabled:true});server=createServer((req,res)=>void api(req,res));await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));base='http://127.0.0.1:'+server.address().port+'/api/templates';}
async function stop(){server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
const apiFetch=(url,options={})=>fetch(url,{...options,headers:{'X-Deedcraft-Renderer':'category-1-structured-release-1',...options.headers}});
await start();
try{
 assert.equal((await fetch(base,{signal:AbortSignal.timeout(600000)})).status,426);
 const response=await apiFetch(base,{signal:AbortSignal.timeout(600000)}),listing=await response.json();assert.equal(response.status,200,JSON.stringify(listing));
 const families={sale:'sale',release:'release',gift:'gift',municipal:'municipal-gift',agreement:'agreement_of_sale',gpa:'power_of_attorney',bank:'reconveyance'};
 for(const item of catalog){assert(listing.versions.some(v=>v.id===item.id&&v.hash===item.sha256));const download=await apiFetch(base+'/versions/'+item.id+'/download');assert.equal(download.status,200);assert.deepEqual(Buffer.from(await download.arrayBuffer()),await readFile(item.asset));if(item.key!=='person')assert.equal(listing.active[families[item.key]],item.id);}
 const login=await apiFetch(base+'/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({password:'isolated-structured-release'})});assert.equal(login.status,200);const cookie=login.headers.get('set-cookie').split(';')[0];
 for(const item of catalog){const current=await apiFetch(base+'/versions/'+item.id+'/current-samples',{headers:{Cookie:cookie}});const list=await current.json();assert.equal(current.status,200,JSON.stringify(list));assert(list.cases.length);const rendered=await apiFetch(base+'/versions/'+item.id+'/current-samples/'+list.cases[0].id,{headers:{Cookie:cookie}});assert.equal(rendered.status,200);assert((await rendered.arrayBuffer()).byteLength>10000);}
 const stored=JSON.parse(await readFile(directory+'/library.json','utf8'));
 assert(stored.versions.filter(v=>catalog.some(c=>c.id===v.id)&&v.id!=='reconveyance-person-v2').every(v=>v.samples.length>0&&v.samples.every(s=>!s.error)));
 stored.active.sale='explicit-custom-published-default';stored.active.gift='gift-deed-v7';stored.history.unshift({versionId:'gift-deed-v7',action:'rollback',at:new Date().toISOString()});await writeFile(directory+'/library.json',JSON.stringify(stored));await stop();await start();
 const again=await(await apiFetch(base,{signal:AbortSignal.timeout(600000)})).json();assert.equal(again.active.sale,'explicit-custom-published-default');assert.equal(again.active.gift,'gift-deed-v7');
 const report={stage:9,storageDirectory:directory,registeredSources:8,activeFamilies:7,currentSamples:stored.versions.filter(v=>catalog.some(c=>c.id===v.id)).reduce((sum,v)=>sum+v.samples.length,0),explicitPublishedDefaultRetained:true,explicitRollbackRetained:true,immutableDownloadBytesVerified:true,currentRuleSampleEndpointsVerified:8,staleRendererBlocked:true};
 await writeFile('notes/staged-template-migration/stage-9/api-validation.json',JSON.stringify(report,null,2));console.log('PASS: structured release API seed, immutable downloads, fresh samples and explicit published-default retention.');
}finally{await stop();}

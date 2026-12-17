import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {createTemplateApi} from '../template-api.mjs';
const directory=resolve('tmp/sale-v14-library-'+Date.now());await mkdir(directory,{recursive:true});
const api=createTemplateApi({backend:'disk',storageDir:directory,structuredReleaseEnabled:true,password:'synthetic-test-only'});
const server=createServer((req,res)=>void api(req,res));await new Promise(done=>server.listen(0,'127.0.0.1',done));
const base='http://127.0.0.1:'+server.address().port+'/api/templates';
const headers={'X-Deedcraft-Renderer':'category-1-structured-release-1'};
try{
 const response=await fetch(base,{headers,signal:AbortSignal.timeout(600000)});assert.equal(response.status,200);
 const library=await response.json();assert.equal(library.active.sale,'sale-deed-v17');assert.equal(library.preservationVersion,'2026-12-16.1');
 const saved=JSON.parse(await readFile(directory+'/library.json','utf8'));
 for(const id of ['sale-deed-v12','sale-deed-v13','sale-deed-v14','sale-deed-v15'])assert(saved.versions.some(v=>v.id===id));
 const version=saved.versions.find(v=>v.id==='sale-deed-v15');assert.equal(version.samples.length,25);assert.equal(version.samplesPreservationVersion,'2026-12-16.1');
 const download=await fetch(base+'/versions/sale-deed-v15/download',{headers});assert.equal(download.status,200);
 assert.equal(createHash('sha256').update(new Uint8Array(await download.arrayBuffer())).digest('hex'),'7f625dab7a8043a61b5636f422406be2ae5cf481e4bdfcf481677cd729c9ed71');
 await writeFile(directory+'/verification.json',JSON.stringify({default:library.active.sale,retained:['sale-deed-v12','sale-deed-v13'],samples:version.samples.length,sourceIntegrity:true},null,2));
 assert.equal(saved.versions.find(v=>v.id==='sale-deed-v17').samples.length,25);
 console.log('PASS production library: v17 default, 25 v17 samples, earlier immutable versions retained. '+directory);
}finally{server.closeAllConnections();await new Promise(done=>server.close(done));}

import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const canonicalHash=bytes=>createHash('sha256').update(bytes.toString('utf8').replace(/\r\n/g,'\n')).digest('hex');

/** Historical pilot baselines remain frozen. Stage 9 pins each authorized successor. */
export async function assertMigrationBaseline(file,actual,expected){
  if(actual===expected)return;
  const immutable=file==='AGENTS.md'||file==='MASTER_DEED_RULES.md'||file==='deed-preservation.ts'||file.endsWith('.docx')||file==='saved-deeds.ts'||file==='source-draft.ts';
  if(immutable&&!file.endsWith('.docx')){
    const frozen=await readFile('notes/staged-template-migration/stage-0/frozen/application-baseline/'+file);
    if(createHash('sha256').update(frozen).digest('hex')===expected){
      assert.equal(canonicalHash(await readFile(file)),canonicalHash(frozen),file+': permanent policy/saved-fact content changed');return;
    }
  }
  assert(!immutable,file+': immutable policy/asset/saved-fact baseline changed');
  let transitions;
  try{transitions=JSON.parse(await readFile('notes/staged-template-migration/stage-9/implementation-hashes.json','utf8'));}
  catch{assert.fail(file+': no Stage 9 implementation transition is recorded');}
  const entry=transitions.files[file];
  assert(entry?.previousHashes.includes(expected),file+': unrecorded baseline transition');
  if(actual!==entry.sha256)assert.equal(canonicalHash(await readFile(file)),entry.canonicalSha256,file+': Stage 9 implementation content changed');
}

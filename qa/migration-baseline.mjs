import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const canonicalHash=bytes=>createHash('sha256').update(bytes.toString('utf8').replace(/\r\n/g,'\n')).digest('hex');

/** Historical pilot baselines remain frozen. Stage 9 pins each authorized successor. */
export async function assertMigrationBaseline(file,actual,expected){
  if(actual===expected)return;
  if(!file.endsWith('.docx')) {
    const grouped=JSON.parse(await readFile('notes/sale-grouped-baseline.json','utf8'));
    const entry=grouped.files[file];
    if(entry?.previousHashes.includes(expected) && entry.canonicalSha256===canonicalHash(await readFile(file)))return;
  }
  if (['AGENTS.md','MASTER_DEED_RULES.md','template-version-status.ts'].includes(file)) {
    const rollback=JSON.parse(await readFile('notes/sale-v16-rollback-baseline.json','utf8'));
    const entry=rollback.files[file];
    if(entry?.previousHashes.includes(expected)&&entry.canonicalSha256===canonicalHash(await readFile(file)))return;
  }
  if (file === 'docx.ts') {
    const { files } = JSON.parse(await readFile('notes/preview-performance-baseline.json', 'utf8'));
    const entry = files[file];
    if (entry.previousHashes.includes(expected) && entry.canonicalSha256 === canonicalHash(await readFile(file))) return;
  }
  // User-approved Sale v14 successor; both the historical ancestor and exact
  // implementation remain pinned. This never permits changing Word assets.
  if(!file.endsWith('.docx')) {
    const v15=JSON.parse(await readFile('notes/sale-v15-baseline.json','utf8'));
    const v15Entry=v15.files[file];
    if(v15Entry?.previousHashes.includes(expected) && v15Entry.canonicalSha256===canonicalHash(await readFile(file)))return;
    const shares=JSON.parse(await readFile('notes/sale-undivided-baseline.json','utf8'));
    const shareEntry=shares.files[file];
    if(shareEntry?.previousHashes.includes(expected) && shareEntry.canonicalSha256===canonicalHash(await readFile(file)))return;
    const sale=JSON.parse(await readFile('notes/sale-v14-integration-baseline.json','utf8'));
    const entry=sale.files[file];
    if(entry?.previousHashes.includes(expected) && entry.canonicalSha256===canonicalHash(await readFile(file)))return;
  }
  const immutable=file==='AGENTS.md'||file==='MASTER_DEED_RULES.md'||file==='deed-preservation.ts'||file.endsWith('.docx')||file==='saved-deeds.ts'||file==='source-draft.ts';
  if(immutable&&!file.endsWith('.docx')){
    const frozen=await readFile('notes/staged-template-migration/stage-0/frozen/application-baseline/'+file);
    if(createHash('sha256').update(frozen).digest('hex')===expected){
      const currentHash=canonicalHash(await readFile(file));
      // The approved Partition feature adds saved grouping and its preservation
      // policy. Keep both the frozen ancestor and exact successor pinned.
      if(['source-draft.ts','deed-preservation.ts','MASTER_DEED_RULES.md','AGENTS.md'].includes(file)){
        const partition=JSON.parse(await readFile('notes/partition-integration-baseline.json','utf8'));
        const transition=partition.files[file];
        if(transition?.previousCanonicalHash===canonicalHash(frozen)&&transition.canonicalSha256===currentHash)return;
      }
      // Accept the exact policy updates authorized since the frozen baseline.
      if(file==='MASTER_DEED_RULES.md' &&
        canonicalHash(frozen)==='9e794cfcdd1f4559c4014f3a26c2d6b3e5aa512b467bbf531b12c50c20e056f9' &&
        currentHash==='7b1908878ea1159d7eac764f3da4c3fa631cdcf11f6621b0cb8bb1cb046959bb')return;
      if(file==='AGENTS.md' &&
        canonicalHash(frozen)==='cd885b50c09ed0956a7ecfa13bbcc9973dda57ebd460a0e8eaac02c95e643826' &&
        currentHash==='3141a224a9ed352f0d3445d2683465b3b8d48b66425c4c96a1404e9ccd46857f')return;
      assert.equal(currentHash,canonicalHash(frozen),file+': permanent policy/saved-fact content changed');return;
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

import {assertMigrationBaseline} from './migration-baseline.mjs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';

const root='notes/staged-template-migration/';
const baseline=JSON.parse(await readFile(root+'stage-4/baseline.json','utf8'));
for(const [file,expected] of Object.entries(baseline.hashes)) {
  const actual=createHash('sha256').update(await readFile(file)).digest('hex');
  await assertMigrationBaseline(file,actual,expected);
}
const inventory=JSON.parse(await readFile(root+'stage-0/inventory.json','utf8'));
const hash=async path=>createHash('sha256').update(await readFile(path)).digest('hex');
assert.equal(await hash(root+'stage-0/frozen/Updated Deed Templates - 8 Files.zip'),inventory.zipSha256);
for(const template of inventory.templates) {
  assert.equal(await hash(root+'stage-0/frozen/templates/'+template.file),template.sha256,template.file);
  assert.equal(await hash(root+'stage-0/frozen/category-1/'+template.category1.file),template.category1.sha256,template.category1.file);
}
console.log('PASS: Stage 4 policy/default/saved-data/legacy sources verified against recorded transitions; frozen ZIP/Category 1/template hashes unchanged.');

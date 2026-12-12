// Maintains the bundled UI catalogue. Translation is an explicit development
// operation; application users never call a translation service for UI text.
import ts from 'typescript';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const configuration = new Set(['reference.ts', 'fields.ts', 'field-help.ts', 'payments.ts', 'instruments.ts', 'workflow-steps.ts', 'release.ts', 'reconveyance.ts', 'poa-options.ts', 'gift-options.ts', 'flat-options.ts', 'house-structure.ts', 'account-profile.ts', 'template-fields.ts', 'partition.ts', 'enclosure-records.ts', 'deed-format.ts', 'plan-sketch-samples.ts', 'legal-registry.ts', 'logic.ts', 'minor-parties.ts', 'authority-import.ts', 'sale-options.ts', 'template-version-status.ts', 'forms.ts']);
const entries = new Set();
const existingTelugu = {};
function english(text) {
  return text.replace(/&(?:amp|lt|gt|quot|apos|nbsp);/g, entity=>({'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&apos;':"'",'&nbsp;':' '})[entity]).replace(/\s*\([^)]*[\u0C00-\u0C7F][^)]*\)/gu, '').replace(/\s+/g, ' ').trim();
}
function add(value) {
  const text = english(value);
  if (!/[A-Za-z]/.test(text) || text.length < 2 || text.length > 1500 || /[\u0C00-\u0C7F]/u.test(text)) return;
  if (/^[a-z\d_.:/#-]+$/.test(text) || /(?:^|[ ;])(?:font-[\w-]*:|margin[\w-]*:|padding[\w-]*:|display:|background[\w-]*:|grid-[\w-]*:|border[\w-]*:|color:|width:|height:|position:)/.test(text)) return;
  if (/^(?:flex|grid|block|hidden|inline|absolute|relative|fixed|w-|h-|text-|bg-|min-|max-|p-|px-|py-|rounded)[-:\s]/.test(text)) return;
  if (/^(?:THE \{\{|WHEREAS,)/.test(text)) return; // Deed prose is not UI copy.
  if (/^(?:https?:|data:|\/|\.\/|\.\.\/|#|var\(|@|\[data-)|[<>]|\b(?:SELECT|INSERT|function|undefined|console\.)\b/.test(text)) return;
  if (!text.includes(' ') && /[a-z][A-Z]/.test(text)) return;
  if (/^[a-z\d:!\[\]_.#()%/-]+(?: [a-z\d:!\[\]_.#()%/-]+)+$/.test(text) && /(?:flex|grid|text-|bg-|border-|px-|py-|w-|h-|rounded|sm:|md:)/.test(text)) return;
  entries.add(text);
}
async function scan(dir) {
  for (const entry of await readdir(dir, {withFileTypes:true})) {
    if (entry.isDirectory()) {
      if (dir === root ? ['applications','reference-plan','step13-reference-plan'].includes(entry.name) : !['node_modules','dist','.git'].includes(entry.name)) await scan(path.join(dir,entry.name));
      continue;
    }
    if (!entry.name.endsWith('.tsx') && !configuration.has(entry.name)) continue;
    if (/\.test\./.test(entry.name)) continue;
    const file=path.join(dir,entry.name);
    const source=ts.createSourceFile(file,await readFile(file,'utf8'),ts.ScriptTarget.Latest,true,entry.name.endsWith('.tsx')?ts.ScriptKind.TSX:ts.ScriptKind.TS);
    function visit(node) {
      if (ts.isObjectLiteralExpression(node)) {
        const values=Object.fromEntries(node.properties.filter(ts.isPropertyAssignment).filter(property=>ts.isStringLiteral(property.initializer)).map(property=>[property.name.getText(source),property.initializer.text]));
        if (values.telugu || values.teluguTitle) for(const label of [values.label,values.title]) if(label && !/[\u0C00-\u0C7F]/u.test(label)) existingTelugu[english(label)]=values.telugu||values.teluguTitle;
      }
      if (ts.isStringLiteral(node)||ts.isNoSubstitutionTemplateLiteral(node)||ts.isJsxText(node)) add(node.text);
      if (ts.isTemplateExpression(node)) add(node.head.text+node.templateSpans.map((span,i)=>`{{${i}}}`+span.literal.text).join(''));
      ts.forEachChild(node,visit);
    }
    visit(source);
  }
}
await scan(root);
const dictionaryPath=path.join(root,'ui-language','te.json');
const dictionary=JSON.parse(await readFile(dictionaryPath,'utf8'));
Object.assign(dictionary,existingTelugu);
for (const [key,value] of Object.entries(dictionary)) {
  const tokens=text=>(text.match(/\{\{\d+\}\}/g)||[]).sort().join();
  if (tokens(key)!==tokens(value) || !entries.has(key)) delete dictionary[key];
}
const missing=[...entries].filter(text=>!dictionary[text]).sort();
console.log(`${entries.size} static UI strings; ${missing.length} missing translations`);
if (!process.argv.includes('--translate')) {
  if (missing.length) console.log(missing.slice(0,20));
  process.exit(missing.length ? 1 : 0);
}

async function translate(text) {
  const url=new URL('https://translate.googleapis.com/translate_a/single');
  url.search=new URLSearchParams({client:'gtx',sl:'en',tl:'te',dt:'t',q:text.replace(/\{\{(\d+)\}\}/g,'ZXQ$1QXZ')}).toString();
  const response=await fetch(url);
  if (!response.ok) throw new Error(`Translation request failed: ${response.status}`);
  const result=await response.json();
  return result[0].map(segment=>segment[0]||'').join('').replace(/ZXQ\s*(\d+)\s*QXZ/gi,'{{$1}}');
}
const batches=[];
let batch=[],size=0;
for (const text of missing) {
  if (size+text.length>2200 || batch.length>=16) {batches.push(batch);batch=[];size=0;}
  batch.push(text);size+=text.length+1;
}
if(batch.length)batches.push(batch);
let complete=0;
async function worker() {
  while (batches.length) {
    const next=batches.shift();
    try {
      const result=(await translate(next.join('\n'))).split('\n');
      if(result.length===next.length) next.forEach((text,i)=>dictionary[text]=result[i].trim());
      else for(const text of next) dictionary[text]=(await translate(text)).trim();
      complete+=next.length;
      if(complete%100<next.length) console.log(`Translated ${complete}/${missing.length}`);
      await writeFile(dictionaryPath,JSON.stringify(Object.fromEntries(Object.entries(dictionary).sort(([a],[b])=>a.localeCompare(b))),null,2)+'\n');
    } catch(error) {
      console.error(error.message); batches.unshift(next);
      await new Promise(resolve=>setTimeout(resolve,2000));
    }
  }
}
await Promise.all([worker(),worker(),worker()]);
await writeFile(dictionaryPath,JSON.stringify(Object.fromEntries(Object.entries(dictionary).sort(([a],[b])=>a.localeCompare(b))),null,2)+'\n');
console.log('Bundled catalogue updated. Review domain terminology before publication.');

import { replaceRunText } from './docx';

export type StructuredScope = 'principal' | 'attorney' | 'minor' | 'entity' | 'authority' | 'structure' | 'allocation' | 'typedBy' | 'court' | 'transaction' | 'property' | 'executant' | 'claimant' | 'representative' | 'guardian' | 'floor' | 'payment' | 'title';
export interface StructuredRecord { id: string; values: Record<string, string>; collections?: Record<string, StructuredRecord[]> }
export interface StructuredContext { transaction: StructuredRecord; records?: Partial<Record<StructuredScope, StructuredRecord>> }
export interface StructuredBinding { scope: StructuredScope; key: string; required?: boolean; prefix?: string; suffix?: string }
export type StructuredCondition = { present: string } | { equals: [string, string] } | { all: StructuredCondition[] } | { any: StructuredCondition[] } | { not: StructuredCondition };
export type StructuredControl = { kind: 'if'; condition: string } | { kind: 'else' } | { kind: 'elseIf'; condition: string } | { kind: 'endIf' } | { kind: 'repeat'; collection: string; scope: StructuredScope; parent: StructuredScope } | { kind: 'endRepeat' };
export interface StructuredContract { version: 1; fields: Record<string, StructuredBinding>; conditions: Record<string, StructuredCondition>; controls: Record<string, StructuredControl> }
type Node = { kind: 'xml'; xml: string } | { kind: 'if'; condition: string; yes: Node[]; no: Node[] } | { kind: 'repeat'; collection: string; scope: StructuredScope; parent: StructuredScope; children: Node[] };
export interface CompiledStructuredTemplate { version: 1; prefix: string; suffix: string; nodes: Node[]; contract: StructuredContract }
const own = (o: object, k: string) => Object.hasOwn(o, k);
const name = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();
const decode = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&amp;/g, '&');
const plain = (xml: string) => [...xml.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)].map(m => decode(m[1])).join('');
const tags = (text: string) => [...text.matchAll(/<([^<>]+)>/g)];
const aliases = new WeakMap<object, Map<string, string>>();
function lookup<T>(dict: Record<string, T>, key: string): T | undefined {
  let index = aliases.get(dict);
  if (!index) {
    index = new Map();
    for (const alias of Object.keys(dict)) {
      const normalized = name(alias);
      if (index.has(normalized)) throw Error('Duplicate alias: ' + alias);
      index.set(normalized, alias);
    }
    aliases.set(dict, index);
  }
  const alias = index.get(name(key));
  return alias === undefined ? undefined : dict[alias];
}
function binding(c: StructuredContract, field: string): StructuredBinding { const b=lookup(c.fields,field);if(!b)throw Error('Unknown binding: '+field);return b; }
function record(ctx: StructuredContext, scope: StructuredScope) { return scope==='transaction'?ctx.transaction:ctx.records?.[scope]; }
function value(c: StructuredContract,ctx:StructuredContext,field:string,enforce=true):string { const b=binding(c,field),r=record(ctx,b.scope);const v=r&&own(r.values,b.key)?r.values[b.key]:'';if(typeof v==='string'&&v.length>10000)throw Error('Field exceeds length limit: '+field);if(typeof v!=='string')throw Error('Non-string field: '+field);if(enforce&&b.required&&!v.trim())throw Error('Required '+b.scope+' field: '+field);return v; }
function evaluate(c:StructuredContract,ctx:StructuredContext,e:StructuredCondition,depth=0):boolean {
 if(depth>32)throw Error('Condition nesting exceeds limit');
 if('present'in e)return !!value(c,ctx,e.present,false).trim();if('equals'in e)return value(c,ctx,e.equals[0],false)===e.equals[1];
 if('all'in e)return e.all.every(x=>evaluate(c,ctx,x,depth+1));if('any'in e)return e.any.some(x=>evaluate(c,ctx,x,depth+1));if('not'in e)return !evaluate(c,ctx,e.not,depth+1);throw Error('Invalid condition');
}
function children(xml:string):string[]{
 const result:string[]=[];const pattern=/<(\/?)(w:p|w:tbl|w:sectPr)(?=[ />])/g;const stack:string[]=[];let start=0,m:RegExpExecArray|null;
 while((m=pattern.exec(xml))){const end=xml.indexOf('>',m.index);if(end<0)throw Error('Malformed Word XML');if(!m[1]){if(!stack.length){if(xml.slice(start,m.index).trim())result.push(xml.slice(start,m.index));start=m.index;}stack.push(m[2]);if(xml[end-1]==='/')stack.pop();}else{if(stack.pop()!==m[2])throw Error('Unbalanced Word structure');}if(!stack.length){result.push(xml.slice(start,end+1));start=end+1;}pattern.lastIndex=end+1;}
 if(stack.length)throw Error('Unbalanced Word structure');if(xml.slice(start).trim())result.push(xml.slice(start));return result;
}
function inline(c:StructuredContract,p:string,ctx?:StructuredContext):string {
 const text=plain(p),edits:{start:number;length:number;value:string}[]=[],stack:{parent:boolean;matched:boolean;terminal:boolean}[]=[];let active=true,last=0;
 const remove=(start:number,end:number)=>{if(end>start)edits.push({start,length:end-start,value:''});};
 for(const m of tags(text)){
  if(!active)remove(last,m.index!);
  const token=m[1],ctl=lookup(c.controls,token);let replacement='';
  if(ctl){
   if(ctl.kind==='if'){
    const e=lookup(c.conditions,ctl.condition);if(!e)throw Error('Unknown condition: '+ctl.condition);
    const yes=ctx?evaluate(c,ctx,e):true;stack.push({parent:active,matched:yes,terminal:false});active=active&&yes;
   }else if(ctl.kind==='else'||ctl.kind==='elseIf'){
    const f=stack.at(-1);if(!f||f.terminal)throw Error('Unexpected inline ELSE');
    let yes=true;if(ctl.kind==='elseIf'){const e=lookup(c.conditions,ctl.condition);if(!e)throw Error('Unknown condition');yes=ctx?evaluate(c,ctx,e):true;}else f.terminal=true;
    active=f.parent&&!f.matched&&yes;f.matched=f.matched||yes;
   }else if(ctl.kind==='endIf'){const f=stack.pop();if(!f)throw Error('Unexpected inline end');active=f.parent;}
   else throw Error('Repeat controls must occupy standalone paragraphs');
   if(stack.length>32)throw Error('Inline nesting exceeds limit');
  }else{const b=binding(c,token);if(ctx&&active){const v=value(c,ctx,token);replacement=v.trim()?(b.prefix||'')+v+(b.suffix||''):'';}}
  edits.push({start:m.index!,length:m[0].length,value:replacement});last=m.index!+m[0].length;
 }
 if(stack.length)throw Error('Unclosed inline condition');if(!active)remove(last,text.length);
 if(!ctx)return p;
 for(const edit of edits.reverse())p=replaceRunText(p,new RegExp('(?<=^[\\s\\S]{'+edit.start+'})[\\s\\S]{'+edit.length+'}'),()=>edit.value);
 return p;
}
/** Review source stays immutable; remove only the explicitly marked trailing review appendix. */
export function separateStructuredReview(xml:string):{generation:string;review:string}{
 const marker='<!--current-draft-audit-controls-->',at=xml.indexOf(marker);if(at<0)return {generation:xml,review:''};
 if(xml.indexOf(marker,at+marker.length)>=0)throw Error('Duplicate review boundary');
 const prefix=xml.slice(0,at);if(!prefix.includes('<w:body')||prefix.includes('</w:body>')||(prefix.match(/<w:p(?:\s|>)/g)||[]).length!==(prefix.match(/<\/w:p>/g)||[]).length||(prefix.match(/<w:tbl(?:\s|>)/g)||[]).length!==(prefix.match(/<\/w:tbl>/g)||[]).length)throw Error('Review boundary must be a body-level boundary');
 const tail=xml.slice(at);const section=tail.match(/<w:sectPr\b[^>]*>(?:(?!<\/w:sectPr>)[\s\S])*<\/w:sectPr>\s*(?=<\/w:body>)/)?.[0]||'';
 const end=xml.indexOf('</w:body>',at);if(end<0)throw Error('Review boundary outside document body');
 return {generation:xml.slice(0,at)+section+xml.slice(end),review:tail.slice(0,tail.length-xml.slice(end).length-section.length)};
}
export function compileStructuredTemplate(source:string,contract:StructuredContract):CompiledStructuredTemplate{
 if(source.length>20_000_000)throw Error('Structured source exceeds limit');
 if(contract.version!==1)throw Error('Unsupported structured contract version');
 // Copy the contract: callers cannot change a compiled program through shared objects.
 const c:StructuredContract=JSON.parse(JSON.stringify(contract));
 for(const dict of [c.fields,c.controls,c.conditions]){const seen=new Set<string>();for(const k of Object.keys(dict)){if(seen.has(name(k)))throw Error('Duplicate alias: '+k);seen.add(name(k));}}
 for(const k of Object.keys(c.controls))if(lookup(c.fields,k))throw Error('Field/control collision: '+k);
 const check=(e:StructuredCondition,d=0):void=>{if(d>32)throw Error('Condition nesting exceeds limit');if('present'in e){binding(c,e.present);return;}if('equals'in e){binding(c,e.equals[0]);return;}if('all'in e||'any'in e){for(const x of ('all'in e?e.all:e.any))check(x,d+1);return;}if('not'in e){check(e.not,d+1);return;}throw Error('Invalid condition');};Object.values(c.conditions).forEach(e=>check(e));
 const normalized=source.replace(/(<w:t(?:\s[^>]*)?>)([^<]*)(<\/w:t>)/g,(_,a:string,t:string,b:string)=>a+t.replace(/&apos;|&#(?:x[0-9a-f]+|[0-9]+);/gi,entity=>{const code=entity==='&apos;'?39:entity.toLowerCase().startsWith('&#x')?parseInt(entity.slice(3,-1),16):Number(entity.slice(2,-1));if(!Number.isInteger(code)||code<32&&![9,10,13].includes(code)||code>0x10ffff||code>=0xd800&&code<=0xdfff)throw Error('Invalid XML character reference');return String.fromCodePoint(code).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/'/g,'&#39;');})+b);
 const xml=separateStructuredReview(normalized).generation,open=xml.match(/<w:body(?:\s[^>]*)?>/);if(!open||open.index===undefined)throw Error('Missing Word body');const start=open.index+open[0].length,end=xml.indexOf('</w:body>',start);if(end<0)throw Error('Missing Word body end');
 const nodes:Node[]=[],stack:{node:Node;parent:Node[];inElse:boolean}[]=[];let target=nodes;
 for(const block of children(xml.slice(start,end))){
  const t=plain(block).trim(),single=t.match(/^<([^<>]+)>$/),control=single&&lookup(c.controls,single[1]);
  if(control){
   if(!/^<w:p(?:\s|>)/.test(block))throw Error('Block control must occupy a paragraph');
   if(control.kind==='if'){if(!lookup(c.conditions,control.condition))throw Error('Unknown condition: '+control.condition);const n:Node={kind:'if',condition:control.condition,yes:[],no:[]};target.push(n);stack.push({node:n,parent:target,inElse:false});target=n.yes;}
   else if(control.kind==='repeat'){const n:Node={...control,children:[]};target.push(n);stack.push({node:n,parent:target,inElse:false});target=n.children;}
   else if(control.kind==='elseIf'){const frame=stack.at(-1);if(!frame||frame.node.kind!=='if'||frame.inElse)throw Error('Unexpected ELSE IF');if(!lookup(c.conditions,control.condition))throw Error('Unknown condition');const n:Node={kind:'if',condition:control.condition,yes:[],no:[]};frame.node.no.push(n);frame.node=n;target=n.yes;}
   else if(control.kind==='else'){const frame=stack.at(-1);if(!frame||frame.node.kind!=='if'||frame.inElse)throw Error('Unexpected ELSE');frame.inElse=true;target=frame.node.no;}
   else{const frame=stack.pop();if(!frame||(control.kind==='endIf'?frame.node.kind!=='if':frame.node.kind!=='repeat'))throw Error('Mismatched end control');target=frame.parent;}
   if(stack.length>32)throw Error('Block nesting exceeds limit');continue;
  }
  for(const p of block.match(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g)||[])inline(c,p);
  target.push({kind:'xml',xml:block});
 }
 if(stack.length)throw Error('Unclosed structured block');return {version:1,prefix:xml.slice(0,start),suffix:xml.slice(end),nodes,contract:c};
}
export function renderStructuredTemplate(program:CompiledStructuredTemplate,context:StructuredContext):string{
 let iterations=0,size=0;const c=program.contract;
 for (const dict of [c.fields, c.controls, c.conditions]) aliases.delete(dict);
 const render=(nodes:Node[],ctx:StructuredContext):string=>nodes.map(n=>{
  if(n.kind==='if'){const e=lookup(c.conditions,n.condition);if(!e)throw Error('Unknown condition');return render(evaluate(c,ctx,e)?n.yes:n.no,ctx);}
  if(n.kind==='repeat'){const rows=record(ctx,n.parent)?.collections?.[n.collection]||[];const ids=new Set<string>();return rows.map(row=>{if(++iterations>1000)throw Error('Repeat limit exceeded');if(!row.id||ids.has(row.id))throw Error('Missing/duplicate record ID');ids.add(row.id);return render(n.children,{transaction:ctx.transaction,records:{...ctx.records,[n.scope]:row}});}).join('');}
  let block=n.xml;
  block=block.replace(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g,p=>inline(c,p,ctx));
  size+=block.length;if(size>10_000_000)throw Error('Rendered output exceeds limit');return block;
 }).join('');
 return program.prefix+render(program.nodes,context)+program.suffix;
}

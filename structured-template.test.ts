import {describe,it,expect} from 'vitest';
import {compileStructuredTemplate as compile,renderStructuredTemplate as render,separateStructuredReview,type StructuredContract} from './structured-template';
const p=(s:string)=>'<w:p><w:r><w:rPr><w:i/></w:rPr><w:t>'+s.replace(/</g,'&lt;').replace(/>/g,'&gt;')+'</w:t></w:r></w:p>';
const doc=(s:string)=>'<w:document><w:body>'+s+'<w:sectPr><w:pgMar w:top="1080"/></w:sectPr></w:body></w:document>';
const c:StructuredContract={version:1,fields:{Name:{scope:'representative',key:'name',required:true},Village:{scope:'representative',key:'village',prefix:', R/o ',suffix:' Village'},Date:{scope:'transaction',key:'date'}},conditions:{dated:{present:'Date'}},controls:{'IF DATED':{kind:'if',condition:'dated'},ELSE:{kind:'else'},'END IF':{kind:'endIf'},'REPEAT PEOPLE':{kind:'repeat',scope:'representative',parent:'transaction',collection:'people'},'END REPEAT':{kind:'endRepeat'}}};
describe('structured template contract v1',()=>{
 it('selects branches, repeats independent scoped records and omits owned blank wording',()=>{
 const program=compile(doc(p('<IF DATED>')+p('<Date>')+p('<ELSE>')+p('No date')+p('<END IF>')+p('<REPEAT PEOPLE>')+p('<Name><Village>')+p('<END REPEAT>')),c);
 const ctx={transaction:{id:'deed',values:{date:''},collections:{people:[{id:'a',values:{name:'One',village:'Town'}},{id:'b',values:{name:'Two',village:''}}]}}};const before=JSON.stringify(ctx);const output=render(program,ctx);
 expect(output).toContain('No date');expect(output).toContain('One, R/o Town Village');expect(output).toContain('Two</w:t>');expect(output).not.toContain('IF DATED');expect(output).toContain('<w:i/>');expect(output).toContain('<w:sectPr>');expect(JSON.stringify(ctx)).toBe(before);
 });
 it('fills split-run aliases without losing properties or escaping values as XML',()=>{
 const source=doc('<w:p><w:r><w:rPr><w:b/></w:rPr><w:t>&lt;Da</w:t></w:r><w:r><w:t>te&gt;</w:t></w:r></w:p>');
 const out=render(compile(source,c),{transaction:{id:'d',values:{date:'A & B <C>'}}});expect(out).toContain('A &amp; B &lt;C&gt;');expect(out).toContain('<w:b/>');
 });
 it('rejects unknown fields, ambiguous aliases, malformed branches and inline review controls',()=>{
 for(const s of [p('<Unknown>'),p('<ELSE>'),p('<IF DATED>'),p('<IF DATED>')+p('<END REPEAT>'),p('text <IF DATED>')])expect(()=>compile(doc(s),c)).toThrow();
 expect(()=>compile(doc(p('<Date>')),{...c,fields:{...c.fields,date:c.fields.Date}})).toThrow('Duplicate alias');
 });
 it('rejects missing scoped required data and duplicate row IDs rather than borrowing another identity',()=>{
 const program=compile(doc(p('<REPEAT PEOPLE>')+p('<Name>')+p('<END REPEAT>')),c);
 expect(()=>render(program,{transaction:{id:'d',values:{name:'Wrong'},collections:{people:[{id:'a',values:{}}]}}})).toThrow('Required representative');
 expect(()=>render(program,{transaction:{id:'d',values:{},collections:{people:[{id:'a',values:{name:'One'}},{id:'a',values:{name:'Two'}}]}}})).toThrow('duplicate');
 });
 it('separates only the explicitly marked trailing appendix and preserves final section geometry',()=>{
 const xml=doc(p('Keep review word in genuine deed')+'<!--current-draft-audit-controls-->'+p('DO NOT PRINT <Unknown>'));
 const separated=separateStructuredReview(xml);expect(separated.generation).toContain('Keep review');expect(separated.generation).not.toContain('DO NOT PRINT');expect(separated.generation).toContain('w:top="1080"');expect(separated.review).toContain('DO NOT PRINT');expect(()=>compile(xml,c)).not.toThrow();
 });
});

it('handles nested inline conditions and ELSE IF without flattening adjacent runs',()=>{
 const contract:StructuredContract={...c,conditions:{...c.conditions,dated:{equals:['Date','first']},later:{equals:['Date','later']}},controls:{...c.controls,'ELSE IF LATER':{kind:'elseIf',condition:'later'}}};
 const source=doc(p('Before <IF DATED>dated <Date><ELSE>undated<END IF> after.'));
 const out=render(compile(source,contract),{transaction:{id:'d',values:{date:''}}});expect(out).toContain('Before undated after.');expect(out).toContain('<w:i/>');
 const branches=compile(doc(p('<IF DATED>')+p('First')+p('<ELSE IF LATER>')+p('Second')+p('<ELSE>')+p('Third')+p('<END IF>')),contract);
 expect(render(branches,{transaction:{id:'d',values:{date:''}}})).toContain('Third');
 expect(render(branches,{transaction:{id:'d',values:{date:'later'}}})).toContain('Second');
 expect(render(branches,{transaction:{id:'d',values:{date:'first'}}})).toContain('First');
});
it('rejects review boundaries inside table cells',()=>{expect(()=>separateStructuredReview(doc('<w:tbl><w:tr><w:tc>'+p('Text')+'<!--current-draft-audit-controls--></w:tc></w:tr></w:tbl>'))).toThrow('body-level');});

it('keeps execution date aliases scoped to the existing saved field',async()=>{
 const {structuredSavedFieldCatalog}=await import('./structured-template-aliases');const catalog=structuredSavedFieldCatalog();expect(catalog.bindings['Execution Date']).toEqual({scope:'transaction',key:'executionDate'});
 for(const conflict of catalog.conflicts)expect(Object.keys(catalog.bindings).some(k=>k.toLowerCase()===conflict.toLowerCase())).toBe(false);
});
it('does not enforce a required field in an inactive optional branch',()=>{
 const contract:StructuredContract={...c,conditions:{hasName:{present:'Name'}},controls:{...c.controls,'IF NAME':{kind:'if',condition:'hasName'}}};
 expect(render(compile(doc(p('<IF NAME>')+p('<Name>')+p('<END IF>')),contract),{transaction:{id:'d',values:{}}})).not.toContain('&lt;Name');
});

it('repeats complete tables without changing cell structure or mixing records',()=>{
 const table='<w:tbl><w:tr><w:tc>'+p('<Name><Village>')+'</w:tc></w:tr></w:tbl>';
 const source=compile(doc(p('<REPEAT PEOPLE>')+table+p('<END REPEAT>')),c);
 const output=render(source,{transaction:{id:'d',values:{},collections:{people:[{id:'a',values:{name:'First',village:''}},{id:'b',values:{name:'Second',village:'Town'}}]}}});
 expect(output.match(/<w:tbl>/g)).toHaveLength(2);expect(output).toContain('First</w:t>');expect(output).toContain('Second, R/o Town Village');expect(output.match(/<w:tc>/g)).toHaveLength(2);
});

it('supports nested inline guards, zero values and treats entered control-like text as data',()=>{
 const source=compile(doc(p('A<IF DATED>B<IF DATED><Date><ELSE>X<END IF>C<ELSE>D<END IF>E')),c);
 expect(render(source,{transaction:{id:'d',values:{date:'0'}}})).toContain('AB0CE');
 const output=render(source,{transaction:{id:'d',values:{date:'<END IF> & literal'}}});expect(output).toContain('&lt;END IF&gt; &amp; literal');
 expect(()=>render(source,{transaction:{id:'d',values:{date:'x'.repeat(10001)}}})).toThrow('length');
});

it('preserves numeric character references and apostrophes before split-run fields',()=>{
 const xml=doc('<w:p><w:r><w:t>Owner&apos;s &#169; &#x1F600; &lt;Date&gt;</w:t></w:r></w:p>');
 const output=render(compile(xml,c),{transaction:{id:'d',values:{date:'today'}}});expect(output).toContain("Owner's © 😀 today");
});

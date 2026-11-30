import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { PDFDocument } from 'pdf-lib';
const browser = await chromium.launch({ channel: 'chrome' });
try {
 const page = await browser.newPage({ viewport: {width:390,height:844} });
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.routeWebSocket('**', socket=>socket.close());
 // Isolate this UI integration check from real accounts and saved user data.
 await page.route('**/account.ts', route => route.fulfill({contentType:'application/javascript',body:`
 export const session={user:{id:'applications-update-qa'}};
 export const auth=null;
 export const accountFetch=fetch;
 export function accountStore(kind){const key='qa-'+kind;const read=()=>JSON.parse(localStorage.getItem(key)||'{}');return {
 list:async()=>Object.values(read()),save:async(id,body)=>{const data=read();data[id]=body;localStorage.setItem(key,JSON.stringify(data));},remove:async(id)=>{const data=read();delete data[id];localStorage.setItem(key,JSON.stringify(data));},open:async(id,body)=>body};}
 `}));
 await page.route('**/account-gate.tsx',route=>route.fulfill({contentType:'application/javascript',body:'export function AccountGate({children}) { return children; }'}));
 await page.goto((process.env.BASE_URL||'http://127.0.0.1:5173')+'/applications/index.html');
 await page.getByRole('heading',{name:'CARD — Certified Copy Application',exact:true}).waitFor();
 const applicant=page.getByRole('textbox',{name:'From — Name & Address'});
 assert.equal(await applicant.inputValue(),'');
 await applicant.fill('UPDATE QA APPLICANT');
 await page.getByRole('button',{name:'Print Preview',exact:true}).click();
 await page.getByRole('dialog',{name:'Print Preview'}).getByRole('button',{name:'Save',exact:true}).click();
 await page.getByLabel('Reference Title').fill('Updated Application QA');
 await page.getByRole('button',{name:'Confirm Save'}).click();
 await page.getByRole('status').filter({hasText:'Saved "Updated Application QA"'}).waitFor();
 await page.getByRole('button',{name:'Back from print preview'}).click();
 await page.getByRole('button',{name:/Status Report/}).click();
 await page.getByLabel('Status for Updated Application QA').selectOption('complete');
 await page.reload();
 await page.getByRole('button',{name:/Status Report/}).click();
 assert.equal(await page.getByLabel('Status for Updated Application QA').inputValue(),'complete');
 // Seed a legacy Personal Search record through the existing account adapter.
 await page.evaluate(async()=>{
  const {createSavedApplication}=await import('/applications/src/saved-records.ts');
  const {getEmptyFormsState}=await import('/applications/src/types/forms.ts');
  await createSavedApplication({formType:'ccCopy',data:{...getEmptyFormsState().ccCopy,applicationType:'PERSONAL SEARCH'},title:'Legacy Personal Search',applicantName:'QA SEARCH',mobileNo:'',status:'pending',dueDate:'',feeAmount:'',paidAmount:'',notes:''});
 });
 await page.reload();await page.getByRole('button',{name:/Status Report/}).click();
 await page.getByLabel('Filter by form type').selectOption('personalSearch');
 await page.getByText('Legacy Personal Search',{exact:true}).waitFor();
 assert.equal(await page.getByText('Updated Application QA',{exact:true}).count(),0);
 await page.getByLabel('Filter by form type').selectOption('ccCopy');
 await page.getByText('Updated Application QA',{exact:true}).waitFor();
 assert.equal(await page.getByText('Legacy Personal Search',{exact:true}).count(),0);
 await page.getByLabel('Filter by form type').selectOption('personalSearch');
 const downloadEvent=page.waitForEvent('download');
 await page.getByRole('button',{name:'Export CSV',exact:true}).click();
 const download=await downloadEvent;
 const stream=await download.createReadStream();const chunks=[];for await(const chunk of stream)chunks.push(chunk);
 const csv=Buffer.concat(chunks).toString('utf8');assert.match(csv,/Personal Search/);assert.doesNotMatch(csv,/Updated Application QA/);
 await page.getByRole('button',{name:'Saved Entries',exact:true}).click();
 const savedModal=page.getByRole('dialog').filter({has:page.getByRole('button',{name:'Back from saved entries'})});
 await savedModal.getByRole('button',{name:'Personal Search',exact:true}).click();
 await savedModal.getByText('Legacy Personal Search',{exact:true}).waitFor();
 assert.equal(await savedModal.getByText('Updated Application QA',{exact:true}).count(),0);
 await savedModal.getByRole('button',{name:'Back from saved entries'}).click();
 await page.getByRole('button',{name:'Form Builder',exact:true}).click();
 assert.equal(await applicant.inputValue(),'UPDATE QA APPLICANT');
 await page.getByRole('button',{name:'Fill from Saved Deed',exact:true}).click();
 await page.getByRole('dialog',{name:'Fill from a saved deed'}).waitFor();
 await page.getByRole('dialog',{name:'Fill from a saved deed'}).getByRole('button',{name:'Back',exact:true}).click();
 for(const form of ['Certified Copy','Market Value','EC Application','Stamp Indent']) {
  await page.getByRole('button',{name:form,exact:true}).click();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390,form+' fits mobile');
  const pdf=await PDFDocument.load(await page.pdf({preferCSSPageSize:true}));
  assert.equal(pdf.getPageCount(),1,form+' prints on one page');
 }
 await page.getByRole('button',{name:'Market Value',exact:true}).click();
 await page.getByLabel('Property Type').selectOption('mvHouse');
 const house=await PDFDocument.load(await page.pdf({preferCSSPageSize:true}));assert.equal(house.getPageCount(),1);
 await page.setViewportSize({width:1440,height:1000});
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),1440);
 await page.screenshot({path:'tmp/applications-update-2026-11-29/desktop.png',fullPage:true});
 assert.deepEqual(errors,[]);
 console.log('PASS: updated workspace, mobile layout, five single-page print forms, account-adapter save/reload/status, legacy Personal Search filters, and saved-deed picker.');
} finally {await browser.close();}

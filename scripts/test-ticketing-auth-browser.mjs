// Local-only HTTP/browser acceptance tests. Never load shared .env files.
import { chromium } from '@playwright/test';
import { PrismaClient } from '@prisma/client';
import { createHmac, randomUUID } from 'node:crypto';
import { writeFileSync, mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import { assertLocalAuthDatabase } from '../lib/ticketing/local-config.ts';
import { digest } from '../lib/ticketing/security.ts';
import { hashPassword } from '../lib/ticketing/visitor-auth.ts';

assertLocalAuthDatabase();
const db = new PrismaClient();
const base='http://127.0.0.1:3001', ticket='http://ticket.localhost:3001', app='http://app.localhost:3001';
const headers={Host:'ticket.localhost:3001',Origin:ticket};
const suffix=`browser-${randomUUID()}.test`, email=`visitor@${suffix}`, password='Browser-Lokal-Panjang-123';
const results=[], contexts=[], staffIds=[], customerIds=[], orderIds=[];
let browser, activePage;
function pass(id,actual){results.push({id,status:'PASS',actual});console.log('PASS',id,actual);}
async function clearTestIpBuckets(){
 const scopes=['visitor-register-ip','visitor-login-ip','visitor-logout-ip','visitor-send-otp-ip','visitor-verify-otp-ip','otp-send-ip','otp-verify-ip','staff-login-ip'];
 const window=Math.floor(Date.now()/900000);
 const keys=scopes.flatMap(scope=>[window-1,window].map(w=>digest(`auth:${scope}:direct-connection:${w}`)));
 // Only known IP counters on this explicitly guarded local test DB. Unique-email
 // buckets and all real account/order rows remain outside this cleanup.
 await db.rateLimit.deleteMany({where:{key:{in:keys}}});
}
async function otp(address){
 for(let i=0;i<20;i++){
  const list=await (await fetch('http://127.0.0.1:18025/api/v1/messages')).json();
  const mail=list.messages.find(m=>m.To.some(r=>r.Address===address));
  if(mail){const body=await (await fetch(`http://127.0.0.1:18025/api/v1/message/${mail.ID}`)).json();return /\b\d{6}\b/.exec(body.Text)[0];}
  await new Promise(r=>setTimeout(r,250));
 }
 throw Error('Mailpit OTP missing');
}
async function deniedAdminPage(response) {
 const body=await response.text();
 if(response.status()===307){assert.ok(response.headers().location.endsWith('/admin/check-in'));return;}
 // A loading boundary may already have streamed HTTP 200 before Next emits its
 // server redirect. Assert the actual redirect payload, not status alone.
 assert.equal(response.status(),200);
 assert.ok(/NEXT_REDIRECT;replace;\/admin\/check-in;307;/.test(body) || /http-equiv="refresh"[^>]*url=\/admin\/check-in/.test(body),'Missing server redirect to staff login');
}
async function context(){const c=await browser.newContext({viewport:{width:390,height:844}});contexts.push(c);return c;}
async function api(c,path,method='GET',data,staff=false){return c.request.fetch(base+path,{method,headers:staff?{Host:'app.localhost:3001',Origin:app}:headers,data,maxRedirects:0});}
try{
 await clearTestIpBuckets();
 for(let i=0;i<60;i++){
  try{if((await fetch(base+'/api/ticketing/auth/session')).ok)break;}catch{}
  if(i===59)throw Error('Server lokal port 3001 belum siap.');
  await new Promise(r=>setTimeout(r,1000));
 }
 browser=await chromium.launch({headless:true,channel:'chromium',args:['--host-resolver-rules=MAP ticket.localhost 127.0.0.1, MAP app.localhost 127.0.0.1']});
 const c=await context(),page=await c.newPage();activePage=page;page.setDefaultTimeout(60000);page.setDefaultNavigationTimeout(120000);
 await page.goto(ticket+'/daftar',{waitUntil:'domcontentloaded'});
 await page.locator('#portal-content').getByLabel('Nama lengkap',{exact:true}).fill('Pengunjung Lokal Browser');
 await page.locator('#portal-content').getByLabel('Nomor WhatsApp',{exact:true}).fill('081234567890');
 await page.locator('#portal-content').getByLabel('Email',{exact:true}).fill(email);
 await page.locator('#portal-content').getByLabel('Kata sandi',{exact:true}).fill(password);
 await page.locator('input[name=consent]').check();
 await page.locator('#portal-content').getByRole('button',{name:'Buat akun',exact:true}).click();
 await page.waitForURL(/\/masuk\/verifikasi/);
 const visitor=await db.visitorAccount.findUniqueOrThrow({where:{email}});
 assert.equal(visitor.emailVerifiedAt,null);assert.equal(await db.visitorSession.count({where:{visitorId:visitor.id}}),0);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 pass('REGISTER-NO-SESSION','Real mobile registration requires WhatsApp and routes to OTP without a session');
 mkdirSync('docs/booking/evidence/auth-local',{recursive:true});
 await page.screenshot({path:'docs/booking/evidence/auth-local/otp-mobile.png',fullPage:true});
 const pre=await api(c,'/api/ticketing/auth/login','POST',{email,password});assert.equal(pre.status(),403);assert.equal((await pre.json()).code,'EMAIL_NOT_VERIFIED');
 pass('UNVERIFIED-LOGIN','Actual HTTP login rejected before OTP');
 await page.locator('#portal-content').getByLabel('Kode verifikasi',{exact:true}).fill(await otp(email));
 await page.locator('#portal-content').getByRole('button',{name:'Verifikasi email',exact:true}).click();await page.waitForURL(/\/masuk\?terverifikasi=1/);
 assert.equal(await db.visitorSession.count({where:{visitorId:visitor.id}}),0);
 await page.locator('#portal-content').getByLabel('Email',{exact:true}).fill(email);await page.locator('#portal-content').getByLabel('Kata sandi',{exact:true}).fill(password);
 await page.locator('#portal-content').getByRole('button',{name:'Masuk',exact:true}).click();await page.waitForURL(/\/akun$/);
 await page.getByText('Email akun sudah diverifikasi.',{exact:false}).waitFor();
 assert.equal(await db.visitorSession.count({where:{visitorId:visitor.id}}),1);
 pass('OTP-LOGIN','Mailpit SMTP code verified via UI; separate password login creates server session');
 await page.screenshot({path:'docs/booking/evidence/auth-local/account-mobile.png',fullPage:true});
 const b=await context(),other=`other@${suffix}`;
 assert.equal((await api(b,'/api/ticketing/auth/register','POST',{name:'Pengunjung B',email:other,whatsapp:'081234567891',password,consent:true})).status(),201);
 assert.equal((await api(b,'/api/ticketing/auth/verify-otp','POST',{email:other,code:await otp(other)})).status(),200);
 assert.equal((await api(b,'/api/ticketing/auth/login','POST',{email:other,password})).status(),200);
 const customer=await db.customer.create({data:{email,name:'Fixture pemilik A'}});customerIds.push(customer.id);
 const order=await db.order.create({data:{orderNumber:`LU-${randomUUID().replaceAll('-','').slice(0,24)}`,visitorId:visitor.id,customerId:customer.id,status:'PAID',totalAmount:0,expiresAt:new Date(Date.now()+60000)}});orderIds.push(order.id);
 assert.equal((await api(b,'/api/ticketing/orders/'+order.orderNumber)).status(),404);
 assert.equal((await api(b,'/api/ticketing/profile','PATCH',{id:visitor.id,name:'Disusupi'})).status(),400);
 assert.equal((await db.visitorAccount.findUniqueOrThrow({where:{id:visitor.id}})).name,'Pengunjung Lokal Browser');
 pass('OWNERSHIP','Visitor B cannot read A order or submit A id to update profile');
 // Valid CRM session: first prove CRM itself accepts it, then prove ticketing rejects it.
 const crm=await context();const raw=String(Date.now()+86400000),token=`${raw}.${createHmac('sha256',process.env.CRM_SECRET).update(raw).digest('hex')}`;
 await crm.addCookies([{name:'crm_session',value:token,domain:'127.0.0.1',path:'/'}]);
 const crmPage=await api(crm,'/dashboard','GET',undefined,true);assert.equal(crmPage.status(),200,'Valid CRM session must reach CRM dashboard');
 assert.equal((await api(crm,'/api/staff/orders','GET',undefined,true)).status(),401);
 const deniedPage=await api(crm,'/admin/tiket','GET',undefined,true);await deniedAdminPage(deniedPage);
 pass('CRM-DENIED','Cryptographically valid CRM cookie accepted by CRM but rejected by ticket admin endpoint/page');
 for(const role of ['STAFF','ADMIN']){
  const user=await db.user.create({data:{name:`Petugas ${role}`,email:`${role.toLowerCase()}@${suffix}`,role,passwordHash:await hashPassword(password)}});staffIds.push(user.id);
  const sc=await context();assert.equal((await api(sc,'/api/staff/session','POST',{email:user.email,password},true)).status(),200);
  const panel=await api(sc,'/api/staff/orders','GET',undefined,true);
  assert.equal(panel.status(),role==='ADMIN'?200:401);
  if(role==='STAFF'){
   await deniedAdminPage(await api(sc,'/admin/tiket','GET',undefined,true));
   await db.user.update({where:{id:user.id},data:{active:false}});
   assert.equal((await api(sc,'/api/staff/session','POST',{email:user.email,password},true)).status(),401);
   assert.equal((await api(sc,'/api/staff/check-in','POST',{code:'unknown'},true)).status(),403);
  }else{
   assert.equal((await api(sc,'/api/staff/users','POST',{email:'no-create@example.test'},true)).status(),405);
   assert.equal((await api(sc,'/api/staff/session','DELETE',undefined,true)).status(),200);
   assert.equal(await db.staffSession.count({where:{userId:user.id}}),0);
  }
 }
 pass('STAFF-RBAC','Gate denied admin; admin allowed; disabled gate denied login and check-in; HTTP account creation disabled; staff logout revokes session');
 const before=await db.visitorSession.count({where:{visitorId:visitor.id}});assert.equal(before,1);
 await page.goto(ticket+'/api/ticketing/auth/session');
 const logout=await page.evaluate(async()=>{const r=await fetch('/api/ticketing/auth/logout',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});return r.status;});assert.equal(logout,200);
 assert.equal(await db.visitorSession.count({where:{visitorId:visitor.id}}),0);
 assert.equal((await c.cookies()).filter(cookie=>cookie.name==='lup_visitor').length,0);
 pass('LOGOUT','Browser logout removes cookie and deletes the server-side visitor session');
 for(let i=0;i<11;i++){
  const r=await api(b,'/api/ticketing/auth/login','POST',{email:`limit@${suffix}`,password:'wrong'});
  assert.equal(r.status(),i<10?401:429);
 }
 pass('LOGIN-LIMIT','Actual HTTP login: ten attempts then 429');
 // Host routing remains unchanged.
 assert.equal((await c.request.get(base+'/admin/tiket',{headers:{Host:'ticket.localhost:3001'},maxRedirects:0})).status(),404);
 pass('HOST-BOUNDARY','Ticket hostname continues to block staff admin routes');
}catch(error){await activePage?.screenshot({path:'.local/ticketing-auth/browser-failure.png',fullPage:true}).catch(()=>{});results.push({id:'RUN',status:'FAIL',actual:error.message});console.error(error);process.exitCode=1;}
finally{
 mkdirSync('docs/booking/evidence/auth-local',{recursive:true});writeFileSync('docs/booking/evidence/auth-local/browser-results.json',JSON.stringify({runAt:new Date().toISOString(),database:'127.0.0.1:55432/ticketing_auth_local only',results},null,2));
 for(const c of contexts)await c.close();await browser?.close();
 await db.order.deleteMany({where:{id:{in:orderIds}}});await db.customer.deleteMany({where:{id:{in:customerIds}}});
 await clearTestIpBuckets();
 await db.visitorAccount.deleteMany({where:{email:{endsWith:'@'+suffix}}});await db.user.deleteMany({where:{id:{in:staffIds}}});await db.$disconnect();
}

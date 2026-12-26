import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import ts from 'typescript'
import {createRequire} from 'node:module'
const base=new URL('../src/lib/',import.meta.url)
const require=createRequire(import.meta.url)
function source(name){
 const code=readFileSync(new URL(name,base),'utf8')
 const js=ts.transpileModule(code,{fileName:name,compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 const out={}
 Function('require','exports',js)(path=>path.startsWith('./')?path.endsWith('.mjs')?require(new URL(path,base).pathname):source(path+'.ts'):require(path),out)
 return out
}
test('site policy and service-v1 reply must agree before showing a synthetic pass',async()=>{
 const {checkPilot}=source('OmniqoraWhatsApp.tsx')
 const expected={"product":"epos","mode":"synthetic","protocol":"service-v1","phases":["menu","review","duplicate-blocked","checkout-preview","receipt-check","opt-out"],"live":false}
 const send=(body)=>async(url,opt)=>{
  assert.equal(url,'https://omniqora.itechlounge.co.uk/api/integrations/connect/events?wa-test=epos')
  assert.equal(opt.credentials,'omit')
  assert.equal(opt.redirect,'error')
  assert.equal(opt.referrerPolicy,'no-referrer')
  assert.equal(opt.method,'GET')
  assert.ok(!opt.body&&!opt.headers)
  return Response.json(body)
 }
 assert.deepEqual(await checkPilot(send(expected)),expected.phases)
 for(const wrong of [{product:'other'},{live:true},{mode:'live'},{phases:[]},{protocol:'unknown'}])await assert.rejects(checkPilot(send({...expected,...wrong})))
 await assert.rejects(checkPilot(async()=>new Response(null,{status:503})))
})

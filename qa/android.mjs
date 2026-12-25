import { chromium,expect } from '@playwright/test';
import {execFileSync} from 'node:child_process';
const adb=(...a)=>execFileSync('adb',a,{encoding:'utf8',timeout:20000});
const shell=(...a)=>adb('shell',...a);
function view(){
  shell('uiautomator','dump','/sdcard/window.xml');
  return shell('cat','/sdcard/window.xml');
}
function tap(xml,pattern){
  const node=xml.split('<node ').find(s=>pattern.test(s));
  const coords=node?.match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/);
  if(!coords)return false;
  const [,x,y,a,b]=coords.map(Number);
  shell('input','tap',Math.round((x+a)/2).toString(),Math.round((y+b)/2).toString());
  return true;
}
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const pkg='uk.co.cafe1stalbans.customer';
shell('monkey','-p',pkg,'-c','android.intent.category.LAUNCHER','1');
let opened=false;
for(let i=0;i<20;i++){
 await pause(1700);
 const xml=view();
 if(tap(xml,/Breakfast roll/)){opened=true;break}
 if(i===19)console.log(xml.slice(-4200));
}
if(!opened)throw Error('Native meal missing');
console.log('Tapped native meal');
adb('forward','tcp:9222','localabstract:chrome_devtools_remote');
let connected=false;
for(let i=0;i<25;i++){
 await pause(1800);
 const pages=await fetch('http://127.0.0.1:9222/json/list').then(r=>r.json()).catch(()=>[]);
 if(pages.some(p=>p.url.startsWith('http://127.0.0.1:8080/menu'))){connected=true;break}
 const xml=view();
 tap(xml,/Use without an account|Continue without|No thanks|Accept &amp; continue|text="Continue"|text="Got it"|text="Skip"|text="Chrome"|text="Just once"|text="Not now"/i);
 if(i===24)console.log(xml.slice(-5000));
}
if(!connected)throw Error('No matching local menu in Android Chrome');
const browser=await chromium.connectOverCDP('http://127.0.0.1:9222');
const page=browser.contexts()[0].pages().find(p=>p.url().includes('127.0.0.1:8080/menu'));
page.setDefaultTimeout(45000);
try {
const dish=page.getByRole("dialog",{name:"Breakfast roll"});
await dish.getByText(/Contains Wheat, Milk/).waitFor();
await dish.getByText("Egg",{exact:true}).first().click();
await dish.getByRole("button",{name:/Add to basket.*5.00/}).click();
await page.getByRole('button',{name:/reject non-essential/i}).click({timeout:5000}).catch(()=>{});
await page.getByText("View basket",{exact:false}).first().click();
await page.waitForURL('**/cart');
await expect(page.locator("body")).toContainText("Breakfast roll");
await expect(page.locator("body")).toContainText("Egg");
console.log("Android native selection, allergen, modifier and basket verified");
} catch(e){console.log((await page.locator('body').innerText()).slice(-2800));throw e}finally{await browser.close()}

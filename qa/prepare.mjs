import fs from 'node:fs';
const file='customer-app/App.jsx';
const code=fs.readFileSync(file,'utf8').replaceAll('https://cafe1stalbans.co.uk','http://127.0.0.1:8079');
if(code.includes('https://') || !code.includes('http://127.0.0.1:8079')) throw Error('Check the app origin');
fs.writeFileSync(file,code);
const cfg=JSON.parse(fs.readFileSync('customer-app/app.json'));
cfg.expo.ios.infoPlist={NSAppTransportSecurity:{NSAllowsLocalNetworking:true}};
fs.writeFileSync('customer-app/app.json',JSON.stringify(cfg));

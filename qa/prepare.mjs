import fs from 'node:fs';
const file='customer-app/App.jsx';
const code=fs.readFileSync(file,'utf8').replaceAll('https://cafe1stalbans.co.uk','https://127.0.0.1:8079');
if(code.includes('https://cafe1stalbans.co.uk') || !code.includes('https://127.0.0.1:8079')) throw Error('Check the app origin');
fs.writeFileSync(file,code);
const cfg=JSON.parse(fs.readFileSync('customer-app/app.json'));
cfg.expo.ios.infoPlist={NSAppTransportSecurity:{NSAllowsLocalNetworking:true}};
fs.writeFileSync('customer-app/app.json',JSON.stringify(cfg));
const config = fs.readFileSync('vite.config.ts','utf8');
fs.writeFileSync('vite.config.ts', "import fs from 'node:fs';\n"+config.replace('plugins: [clientAbortGuardPlugin()],',`
  server: { https: { key: fs.readFileSync(process.env.RUNNER_TEMP+'/leaf.key'), cert: fs.readFileSync(process.env.RUNNER_TEMP+'/leaf.crt') } },
  plugins: [clientAbortGuardPlugin()],`));

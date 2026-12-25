import http from 'node:https';import fs from 'node:fs';
const id='a1000000-0000-4000-8000-000000000002';
const data={
 '/api/public/st-albans':{items:[{id,range:'classics',name:'Breakfast roll',category:'Breakfast',brand:'Café 1 Classics',description:'Baked to order',price:450}]},
 '/rest/v1/menu_categories':[{id:'food',name:'Breakfast'}],
 '/rest/v1/menu_items':[{id,category_id:'food',name:'Breakfast roll',description:'Baked to order',price_cents:450,allergens:['Wheat','Milk']}],
 '/rest/v1/menu_modifiers':[{id:'egg',item_id:id,name:'Egg',price_cents:50,required:true,group_name:'Filling',group_type:'single'}],
};
http.createServer({key:fs.readFileSync(process.env.RUNNER_TEMP+'/leaf.key'),cert:fs.readFileSync(process.env.RUNNER_TEMP+'/leaf.crt')},(req,res)=>{
  const u=new URL(req.url,'https://127.0.0.1:8079');
  console.log('Local fixture request',req.method,u.pathname.slice(0,65));
  res.setHeader('Access-Control-Allow-Origin','https://127.0.0.1:8080');
  res.setHeader('Access-Control-Allow-Methods','GET,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers','*');
  if(req.method==='OPTIONS'){res.writeHead(204);return res.end()}
  if(req.method!=='GET'){res.writeHead(403);return res.end()}
  if(u.pathname==='/menu'&&u.searchParams.get('dishId')===id){
    console.log('Native selection reached the correct dish URL');
    res.writeHead(302,{Location:'https://127.0.0.1:8080/menu'+u.search});return res.end();
  }
  res.setHeader('Content-Type','application/json');
  res.end(JSON.stringify(data[u.pathname]||[]));
}).listen(8079,'127.0.0.1');

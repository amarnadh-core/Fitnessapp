const fs=require('fs');
const docs = require('node:path').join(__dirname, '..', 'docs');
const reference = fs.existsSync(docs) && fs.readdirSync(docs).find(n => n.startsWith('Fitness') && !n.endsWith('.md'));
if (!reference) {
  console.error('The optional design comparison needs the supplied HTML prototype under docs/. Use npm run web to preview the app.');
  process.exit(1);
}
const source = require('node:path').join(docs, reference);
const html=fs.readFileSync(source,'utf8');
const frameStyle='<style>.phone{position:fixed!important;top:0!important;left:0!important;width:390px!important;height:844px!important}.phone-col{position:fixed!important;inset:0!important} body{overflow:hidden}::-webkit-scrollbar{display:none} .phone::before{display:none}</style>';
require('http').createServer((req,res)=>{
if(req.method!=='GET'){res.writeHead(405);res.end();return}
if(req.url.startsWith('/app/')||req.url.startsWith('/node_modules/')||req.url.startsWith('/__')){
  const proxy=require('http').get('http://localhost:8121'+req.url.replace('/app/','/'), response=>{
      res.writeHead(response.statusCode,response.headers)
      response.pipe(res)
  })
  proxy.on('error',()=>res.end('preview unavailable'))
  return
}
res.setHeader('Content-Type','text/html; charset=utf-8');
if(req.url==='/reference'||req.url==='/record'){
  res.end(html.replace('</head>',frameStyle+'</head>').replace('</body>',(req.url==='/record'?'<script>document.querySelector(\'[data-jump="recording"]\').click()</script>':'')+'</body>'));return
}
res.end('<style>body{background:#0B0F14;display:flex;justify-content:center;margin:0;gap:20px;color:#F4F6F0;font:700 14px Arial;text-align:center}iframe{display:block;border:0;width:390px;height:844px}p{letter-spacing:2px}</style><div><p>PROTOTYPE</p><iframe src="'+(req.url==='/recording'?'/record':'/reference')+'"></iframe></div><div><p>REACT NATIVE WEB</p><iframe style="width:430px" src="/app/"></iframe></div>')
}).listen(8118,'127.0.0.1',()=>console.log('ready'))

const {getDefaultConfig}=require('expo/metro-config');
const http=require('node:http');
const https=require('node:https');

const config=getDefaultConfig(__dirname);
const origin=process.env.EXPO_PUBLIC_API_URL;

// Expo web uses relative API URLs, just like Spring's /mobile export.
// Keep the device cookie and CSRF headers on the preview origin.
if(origin){
  const target=new URL(origin);
  const transport=target.protocol==='https:'?https:http;
  const enhance=config.server.enhanceMiddleware;
  config.server.enhanceMiddleware=(middleware,server)=>{
    const next=enhance?enhance(middleware,server):middleware;
    return (req,res,pass)=>{
      if(!req.url.startsWith('/api/'))return next(req,res,pass);
      const headers={...req.headers,host:target.host};
      const upstream=transport.request(target,{
        path:target.pathname.replace(/\/$/,'')+req.url,method:req.method,headers,timeout:15000
      },reply=>{
        res.writeHead(reply.statusCode,reply.headers);
        reply.pipe(res);
      });
      upstream.on('timeout',()=>upstream.destroy());
      upstream.on('error',()=>{
        if(!res.headersSent)res.writeHead(502,{'Content-Type':'application/json'});
        res.end('{}');
      });
      res.on('close',()=>upstream.destroy());
      req.pipe(upstream);
    };
  };
}

module.exports=config;

import {createServer} from 'node:http';
import worker from './worker.mjs';
createServer(async(req,res)=>{try{const result=await worker.fetch(new Request('http://127.0.0.1:8777'+req.url,{method:req.method}));res.writeHead(result.status,Object.fromEntries(result.headers));res.end(Buffer.from(await result.arrayBuffer()));}catch{res.writeHead(500);res.end('Preview error');}}).listen(8777,'127.0.0.1');

import express from 'express';
import Database from 'better-sqlite3';
import {randomBytes} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {seedRecords, PRESETS, QUESTIONS, ACTIONS, appendReading, prepareAction, decideAction} from '../../projects/jessy/jessy-ui/src/jessy-health-model.js';

// Public mode owns a separate, memory-only database. It never imports or starts
// the private operator API or provider integrations.
const dist=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../../projects/jessy/jessy-ui/dist');
const initial=()=>({records:seedRecords(),chat:[],items:[prepareAction('caregiver-check-in','DEMO-0001')]});
const exact=(body,keys)=>body&&typeof body==='object'&&!Array.isArray(body)&&Object.keys(body).length===keys.length&&keys.every(k=>Object.hasOwn(body,k));
const tokenPattern=/^[a-f0-9]{64}$/;
const TTL=30*60*1000;
const LIMIT=128;
export function createHostedApp({origin=process.env.JESSY_PUBLIC_ORIGIN,now=Date.now,db=new Database(':memory:')}={}){
  if(!origin||new URL(origin).origin!==origin||!/^https?:\/\//.test(origin))throw new Error('Set exact JESSY_PUBLIC_ORIGIN');
  const app=express();
  app.disable('x-powered-by');
  db.exec('CREATE TABLE workspaces (token TEXT PRIMARY KEY, state TEXT NOT NULL, expires INTEGER NOT NULL)');
  const lookup=db.prepare('SELECT state FROM workspaces WHERE token=? AND expires>?');
  const store=db.prepare('UPDATE workspaces SET state=?,expires=? WHERE token=?');
  const purge=db.prepare('DELETE FROM workspaces WHERE expires<=?');
  let windowStart=now(),count=0;
  app.use((req,res,next)=>{
    res.set({'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer','Permissions-Policy':'microphone=(), camera=(), geolocation=()','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"});
    if(req.hostname!==new URL(origin).hostname&&req.path!=='/health')return res.status(400).end();
    next();
  });
  app.get('/health',(_req,res)=>res.json({status:'ok',mode:'fictional-hosted'}));
  app.use('/api', (req,res,next)=>{
    res.set('Cache-Control','no-store');
    if(req.method!=='POST'||req.get('origin')!==origin||!req.is('application/json'))return res.status(403).json({error:'Same-origin demo requests only'});
    if(now()-windowStart>=60000){windowStart=now();count=0;}
    if(++count>240)return res.status(429).json({error:'Shared request budget reached; try again later'});
    purge.run(now());next();
  },express.json({limit:'1kb',strict:true}));
  app.post('/api/demo/session',(req,res)=>{
    if(!exact(req.body,[]))return res.status(400).json({error:'Preset-only workspace'});
    if(db.prepare('SELECT COUNT(*) AS n FROM workspaces').get().n>=LIMIT)return res.status(503).json({error:'Demo busy; try again later'});
    const token=randomBytes(32).toString('hex'),state=initial();
    db.prepare('INSERT INTO workspaces VALUES(?,?,?)').run(token,JSON.stringify(state),now()+TTL);
    res.status(201).json({token,state});
  });
  app.post('/api/demo/command',(req,res)=>{
    const header=req.get('authorization')||'', token=header.startsWith('Bearer ')?header.slice(7):'';
    if(!tokenPattern.test(token))return res.status(401).json({error:'Session unavailable'});
    const row=lookup.get(token,now());
    if(!row)return res.status(401).json({error:'Session expired; reload to start a new workspace'});
    const state=JSON.parse(row.state),body=req.body;
    const bad=()=>res.status(400).json({error:'Choose a built-in fictional option'});
    if(exact(body,['command','preset'])&&body.command==='reading'&&typeof body.preset==='string'&&Object.hasOwn(PRESETS,body.preset)){
      const next=appendReading(state.records,PRESETS[body.preset]);
      if(next===state.records)return res.status(409).json({error:'Reading history full; reset workspace'});
      state.records=next;
    }else if(exact(body,['command','question'])&&body.command==='ask'&&Number.isInteger(body.question)&&QUESTIONS[body.question]){
      state.chat=[...state.chat.slice(-3),QUESTIONS[body.question]];
    }else if(exact(body,['command','kind'])&&body.command==='prepare'&&typeof body.kind==='string'&&Object.hasOwn(ACTIONS,body.kind)){
      if(state.items.length>=20)return res.status(409).json({error:'Request history full; reset workspace'});
      state.items.unshift(prepareAction(body.kind,'DEMO-'+String(state.items.length+1).padStart(4,'0')));
    }else if(exact(body,['command','id','decision'])&&body.command==='decide'&&typeof body.id==='string'&&['simulated','denied'].includes(body.decision)){
      if(!state.items.some(x=>x.id===body.id&&x.status==='pending'))return res.status(409).json({error:'Request is not pending'});
      state.items=decideAction(state.items,body.id,body.decision);
    }else if(exact(body,['command'])&&body.command==='reset'){
      Object.assign(state,initial());
    }else{return bad();}
    store.run(JSON.stringify(state),now()+TTL,token);
    res.json({state});
  });
  app.use('/api',(_req,res)=>res.status(404).json({error:'Not available in hosted mode'}));
  app.use(express.static(dist,{dotfiles:'deny',index:'index.html'}));
  app.use((_req,res)=>res.status(404).end());
  app.use((err,_req,res,_next)=>res.status(err.status===413?413:400).json({error:'Invalid demo request'}));
  return app;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  createHostedApp().listen(Number(process.env.PORT||5000),'0.0.0.0',()=>console.log('JESSY fictional healthcare workspace ready'));
}

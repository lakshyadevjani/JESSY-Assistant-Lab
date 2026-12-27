const express = require('express');
const cors = require('cors');
const { spawn } = require('child_process');
const multer = require('multer');
const path = require('node:path');
const fs = require('node:fs');
const Database = require('better-sqlite3');
const dotenv = require('dotenv');
const { randomUUID } = require('node:crypto');
const {tokenGuard,isText,isAudio,piperArgs} = require('./security');
const {PolicyError,policyConfig,webhookUrl,boundedJson,generateReply,createActionStore}=require('./policy');

dotenv.config();
const policy=policyConfig(process.env);

const app = express();
const PORT = Number(process.env.PORT || 5000);
const host = process.env.HOST || '127.0.0.1';
app.disable('x-powered-by');
app.use(cors({origin:process.env.FRONTEND_ORIGIN || 'http://localhost:5173',allowedHeaders:['Authorization','Content-Type'],methods:['GET','POST','DELETE']}));
app.use((req,res,next)=>{res.set({'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer'});next();});
// Authenticate before parsing uploads or accessing private data.
app.use(tokenGuard(process.env.JESSY_API_TOKEN));
// Bounded per-process operator budget. Restart resets it; this is not distributed rate limiting.
let windowStart=Date.now(),requests=0,expensive=0;
app.use((req,res,next)=>{
 if(Date.now()-windowStart>=60000){windowStart=Date.now();requests=0;expensive=0;}
 const costly=['/clone','/opponent','/tts','/api/speech-to-text'].includes(req.path)||req.path.endsWith('/decision');
 if(++requests>120||(costly&&++expensive>12))return res.status(429).set('Retry-After',String(Math.ceil((60000-Date.now()+windowStart)/1000))).json({error:'Request budget exceeded'});
 next();
});
app.use(express.json({limit:'64kb'}));
const dataDir=path.resolve(process.env.JESSY_DATA_DIR || path.join(__dirname,'data'));
fs.mkdirSync(dataDir,{recursive:true,mode:0o700});
const uploadDir=path.join(dataDir,'uploads');
fs.mkdirSync(uploadDir,{recursive:true,mode:0o700});
fs.chmodSync(dataDir,0o700);fs.chmodSync(uploadDir,0o700);
const dbPath=path.join(dataDir,'real-jessy.db');
// better-sqlite3 does not provide SQLCipher encryption by default. Keep this
// SQLite file outside public paths, with OS permissions and disk encryption.
const db=new Database(dbPath);
fs.chmodSync(dbPath,0o600);
const upload=multer({dest:uploadDir,limits:{fileSize:10*1024*1024,files:1,fields:0,parts:2},fileFilter:(req,file,cb)=>isAudio(file.mimetype)?cb(null,true):cb(new Error('Unsupported audio type'))});
const PIPER_BIN=process.env.PIPER_BIN || 'piper';
const VOICE_MODEL=process.env.PIPER_MODEL || path.join(__dirname,'piper','en_US-amy-medium.onnx');
const ESPEAK_DATA=process.env.ESPEAK_DATA || path.join(__dirname,'espeak-ng-data');
function runPiperTTS(text) {
  return new Promise((resolve,reject)=>{
    if(!isText(text,2000)) return reject(new Error('Invalid text'));
    const outputFile=path.join(uploadDir,'tts-'+randomUUID()+'.wav');
    // No shell: text is streamed to Piper's stdin, arguments are separate.
    const child=spawn(PIPER_BIN,piperArgs(VOICE_MODEL,ESPEAK_DATA,outputFile),{shell:false,stdio:['pipe','ignore','ignore']});
    let finished=false;
    const finish=error=>{
      if(finished)return;finished=true;clearTimeout(timer);
      if(error){fs.rm(outputFile,{force:true},()=>{});reject(error);}else resolve(outputFile);
    };
    const timer=setTimeout(()=>{child.kill();finish(new Error('TTS timed out'));},30000);
    child.once('error',finish);
    child.once('close',code=>finish(code===0?null:new Error('TTS failed')));
    child.stdin.on('error',finish);
    child.stdin.end(text+'\n');
  });
}
app.get('/api/auth',(req,res)=>res.json({authenticated:true}));
const actions=createActionStore(db,policy);
app.get('/api/capabilities',(req,res)=>res.json({externalAI:policy.aiEnabled,workflowRead:policy.workflowRead,workflowDispatch:policy.allowActions,speechModel:fs.existsSync(process.env.WHISPER_MODEL||path.resolve(__dirname,'whisper.cpp/models/ggml-base.en.bin')),ttsModel:fs.existsSync(VOICE_MODEL)}));
app.get('/api/actions',(req,res)=>res.json(actions.list()));
app.post('/api/actions',(req,res)=>res.status(201).json(actions.create(req.body?.kind)));
app.post('/api/actions/:id/decision',async(req,res)=>res.json(await actions.decide(req.params.id,req.body?.decision)));
// Direct mutation routes are retired: only an approved, server-generated test action can dispatch.
const readWorkflows=new Set(['get-calm-logs','get-vitals-logs']);
app.all('/api/workflows/:name',async(req,res)=>{
 if(req.method!=='GET'||!readWorkflows.has(req.params.name))return res.status(403).json({error:'Direct workflow actions are disabled; use action review'});
 if(!policy.workflowRead)return res.status(503).json({error:'Workflow integration not configured'});
 try{
  const result=await fetch(webhookUrl(policy.workflowBase,req.params.name),{headers:{'X-Jessy-Webhook-Token':policy.workflowToken},signal:AbortSignal.timeout(15000),redirect:'error'});
  if(!result.ok){await result.body?.cancel();return res.status(502).json({error:'Workflow unavailable'});}
  return res.json(await boundedJson(result));
 }catch{return res.status(502).json({error:'Workflow unavailable'});}
});
// Ensure tables exist
db.prepare(`
  CREATE TABLE IF NOT EXISTS vitals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    glucose REAL,
    bp TEXT,
    oxygen REAL,
    bodyTemp REAL,
    weight REAL,
    mood TEXT,
    pain TEXT,
    notes TEXT,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
  )
`).run();

db.prepare(`
  CREATE TABLE IF NOT EXISTS feedback (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    message TEXT,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
  )
`).run();

db.prepare(`
  CREATE TABLE IF NOT EXISTS chats (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sender TEXT,
    message TEXT,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
  )
`).run();

db.prepare(`
  CREATE TABLE IF NOT EXISTS emergency_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    message TEXT,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
  )
`).run();

db.prepare(`
  CREATE TABLE IF NOT EXISTS debates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  topic TEXT,
  user_message TEXT,
  jessy_reply TEXT,
  timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
  )
`).run();

// ========================== API ROUTES ==========================

// Fetch vitals
app.get('/api/vitals', (req, res) => {
  const rows = db.prepare('SELECT * FROM vitals ORDER BY id DESC LIMIT 500').all();
  res.json(rows);
});

// Insert vitals
app.post('/api/vitals', (req, res) => {
  const input = req.body || {};
  if(typeof input!=='object'||Array.isArray(input))return res.status(400).json({error:'Invalid vitals payload'});
  const numeric = ['glucose','oxygen','bodyTemp','weight'];
  const strings = ['bp','mood','pain','notes'];
  if (numeric.some(key=>input[key]!==undefined && input[key]!=='' && (typeof input[key]!=='number' && (typeof input[key]!=='string'||!input[key].trim()) || !Number.isFinite(Number(input[key])))) ||
      strings.some(key=>input[key]!==undefined && (typeof input[key]!=='string' || input[key].length>2000))) return res.status(400).json({error:'Invalid vitals payload'});
  const values = Object.fromEntries(numeric.map(key=>[key,input[key]===undefined||input[key]===''?null:Number(input[key])]));
  const {glucose,oxygen,bodyTemp,weight}=values;
  const {bp='',mood='',pain='',notes=''}=input;
  try {
    db.prepare(`
      INSERT INTO vitals (glucose, bp, oxygen, bodyTemp, weight, mood, pain, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(glucose, bp, oxygen, bodyTemp, weight, mood, pain, notes);
    res.json({ message: 'Vitals saved successfully!' });
  } catch (err) {
    res.status(500).json({ error: 'Database request failed' });
  }
});

// Fetch chats
app.get('/api/chats', (req, res) => {
  const rows = db.prepare('SELECT * FROM (SELECT * FROM chats ORDER BY id DESC LIMIT 200) ORDER BY id ASC').all();
  res.json(rows);
});

// Clear chats
app.delete('/api/chats', (req, res) => {
  db.prepare('DELETE FROM chats').run();
  res.json({ message: 'Chat history cleared.' });
});


// Consent is explicit; prior chats are only sent when separately requested.
app.post('/clone',async(req,res)=>{
 const {prompt,consent,includeHistory}=req.body||{};
 if(!isText(prompt,4000))throw new PolicyError(400,'Invalid prompt');
 const history=includeHistory===true?db.prepare("SELECT sender,message FROM chats WHERE sender IN ('You','Jessy') ORDER BY id DESC LIMIT 10").all().reverse().map(row=>({role:row.sender==='You'?'user':'assistant',content:row.message.slice(0,4000)})):[];
 const reply=await generateReply(policy,{prompt,history,consent});
 db.transaction(()=>{const insert=db.prepare('INSERT INTO chats(sender,message) VALUES (?,?)');insert.run('You',prompt);insert.run('Jessy',reply);})();
 res.json({reply,source:'groq',historyIncluded:includeHistory===true});
});
app.post('/api/speech-to-text',upload.single('audio'),(req,res)=>{
 if(!req.file)return res.status(400).json({error:'No audio uploaded'});
 const inputPath=path.resolve(req.file.path);
 const whisperBin=process.env.WHISPER_BIN || path.resolve(__dirname,'whisper.cpp/build/bin/whisper-cli');
 const modelPath=process.env.WHISPER_MODEL || path.resolve(__dirname,'whisper.cpp/models/ggml-base.en.bin');
 if(!fs.existsSync(modelPath)){fs.rm(inputPath,{force:true},()=>{});return res.status(503).json({error:'Speech model unavailable'});}
 const ffmpeg=spawn('ffmpeg',['-nostdin','-i',inputPath,'-t','60','-ar','16000','-ac','1','-c:a','pcm_s16le','-f','wav','pipe:1'],{shell:false,stdio:['ignore','pipe','ignore']});
 const whisper=spawn(whisperBin,['-m',modelPath,'-f','-','--output-json','-l','en','--no-gpu'],{shell:false,stdio:['pipe','pipe','ignore']});
 let out='',done=false;
 function finish(error,parsed){
  if(done)return;done=true;clearTimeout(timer);ffmpeg.kill();whisper.kill();fs.rm(inputPath,{force:true},()=>{});
  if(res.destroyed)return;
  if(error)return res.status(502).json({error:'Transcription unavailable'});
  res.json({text:parsed.transcription?.map(seg=>seg.text).join(' ')||'',confidence:null});
 }
 const timer=setTimeout(()=>finish(true),60000);
 ffmpeg.stdout.pipe(whisper.stdin);
 whisper.stdin.on('error',()=>finish(true));
 ffmpeg.once('error',()=>finish(true));whisper.once('error',()=>finish(true));
 ffmpeg.once('close',code=>{if(code!==0)finish(true)});
 whisper.stdout.on('data',chunk=>{out+=chunk;if(out.length>1000000)finish(true)});
 whisper.once('close',code=>{try{if(code!==0)return finish(true);finish(false,JSON.parse(out));}catch{finish(true)}});
 res.once('close',()=>{if(!res.writableEnded)finish(true)});
});
app.post('/tts',async(req,res)=>{
 const text=req.body?.text;
 if(!isText(text,2000))return res.status(400).json({error:'Invalid text'});
 try{
  const file=await runPiperTTS(text);
  res.type('audio/wav').sendFile(file,err=>{fs.rm(file,{force:true},()=>{});if(err&&!res.headersSent)res.status(502).json({error:'TTS unavailable'});});
 }catch{return res.status(502).json({error:'TTS unavailable'});}
});

// Debate context is scoped to the selected topic, not mixed across previous topics.
app.post('/opponent',async(req,res)=>{
 const {topic,message,consent,includeHistory}=req.body||{};
 if(!isText(topic,1000)||!isText(message,2000))throw new PolicyError(400,'Topic and message required');
 const history=includeHistory===true?db.prepare('SELECT user_message,jessy_reply FROM debates WHERE topic=? ORDER BY id DESC LIMIT 5').all(topic).reverse().flatMap(row=>[{role:'user',content:row.user_message.slice(0,4000)},{role:'assistant',content:row.jessy_reply.slice(0,4000)}]):[];
 const reply=await generateReply(policy,{prompt:'Topic: '+topic+'\nMessage: '+message,history,consent,mode:'debate'});
 db.prepare('INSERT INTO debates(topic,user_message,jessy_reply) VALUES (?,?,?)').run(topic,message,reply);
 res.json({reply,source:'groq'});
});
// Fetch debates
app.get('/api/debates', (req, res) => {
  const rows = db.prepare('SELECT * FROM (SELECT * FROM debates ORDER BY id DESC LIMIT 200) ORDER BY id ASC').all();
  res.json(rows);
});

// Clear debates
app.delete('/api/debates', (req, res) => {
  db.prepare('DELETE FROM debates').run();
  res.json({ message: 'Debate history cleared.' });
});

// Accept user feedback
app.post('/api/feedback', (req, res) => {
  const { feedback } = req.body||{};
  if (!isText(feedback,4000)) return res.status(400).json({ error: 'Feedback required.' });

  db.prepare('INSERT INTO feedback (message) VALUES (?)').run(feedback);
  res.json({ message: 'Feedback received!' });
});

// Get feedback list
app.get('/api/feedbacks', (req, res) => {
  const rows = db.prepare('SELECT id, message, timestamp FROM feedback ORDER BY id DESC LIMIT 200').all();
  res.json(rows);
});

// Start server
app.use((err,req,res,next)=>{if(res.headersSent)return next(err);const status=err instanceof PolicyError?err.status:err instanceof multer.MulterError?400:err.message==='Unsupported audio type'?415:err.type==='entity.too.large'?413:err instanceof SyntaxError&&err.status===400?400:500;res.status(status).json({error:err instanceof PolicyError?err.message:'Request rejected'});});
app.listen(PORT, host, () => {
  console.log(`✅ API running at http://localhost:${PORT}`);
});

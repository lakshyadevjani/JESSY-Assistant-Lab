const {createHash,timingSafeEqual} = require('node:crypto');
const digest = s => createHash('sha256').update(s).digest();
function tokenGuard(token){
 if(typeof token !== 'string' || token.length < 32) throw new Error('Set JESSY_API_TOKEN (32+ random characters)');
 const expected=digest(token);
 return (req,res,next)=>{
  const header=req.get('authorization')||'';
  if(!header.startsWith('Bearer ') || header.length>1024 || !timingSafeEqual(expected,digest(header.slice(7)))) return res.status(401).json({error:'Unauthorized'});
  next();
 };
}
const isText=(v,max=2000)=>typeof v==='string' && v.trim().length>0 && v.length<=max;
const audioTypes = new Set(['audio/webm','audio/wav','audio/x-wav','audio/mpeg','audio/mp4','audio/ogg','video/webm']);
const isAudio=type=>typeof type==='string' && audioTypes.has(type.split(';')[0].toLowerCase());
function piperArgs(model,espeak,output){return ['--model',model,'--espeak-data',espeak,'--output_file',output];}
module.exports={tokenGuard,isText,isAudio,piperArgs};

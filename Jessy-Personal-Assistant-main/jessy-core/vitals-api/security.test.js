const test=require('node:test');
const assert=require('node:assert/strict');
const {tokenGuard,isText,isAudio,piperArgs}=require('./security');
test('operator token is required',()=>{
 const token='a'.repeat(32);const guard=tokenGuard(token);
 for(const value of ['', 'Bearer wrong'])guard({get:()=>value},{status(n){assert.equal(n,401);return this},json(){}},()=>assert.fail());
 let calls=0;guard({get:()=> 'Bearer '+token},{},()=>calls++);assert.equal(calls,1);assert.throws(()=>tokenGuard('short'));
});
test('audio and text allowlists reject invalid input',()=>{
 assert.ok(isAudio('audio/webm'));assert.ok(!isAudio('text/html'));assert.ok(!isText({}));assert.ok(!isText('x'.repeat(2001)));
});
test('Piper accepts separate trusted configuration arguments; no shell command is constructed',()=>{
 assert.deepEqual(piperArgs('model','data','output'),['--model','model','--espeak-data','data','--output_file','output']);
});

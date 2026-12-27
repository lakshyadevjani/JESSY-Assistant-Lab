import PropTypes from 'prop-types';
import {useEffect,useRef,useState} from 'react';
import {apiFetch,post} from './api';

export default function JessyClone({enabled=false}){
 const [messages,setMessages]=useState([]),[input,setInput]=useState(''),[consent,setConsent]=useState(false),[history,setHistory]=useState(false),[busy,setBusy]=useState(false),[recording,setRecording]=useState(false),[notice,setNotice]=useState('');
 const capture=useRef(null),player=useRef(null),alive=useRef(true),request=useRef(null);
 useEffect(()=>{
  alive.current=true;const controller=new AbortController();
  apiFetch('/api/chats',{signal:controller.signal}).then(r=>r.json()).then(m=>{if(alive.current)setMessages(m);}).catch(()=>{if(alive.current)setNotice('Unable to load chat history.');});
  return()=>{alive.current=false;controller.abort();request.current?.abort();if(capture.current){const c=capture.current;c.cancelled=true;clearTimeout(c.timer);if(c.recorder.state==='recording')c.recorder.stop();c.stream.getTracks().forEach(t=>t.stop());capture.current=null;}if(player.current){player.current.audio.pause();URL.revokeObjectURL(player.current.url);player.current=null;}};
 },[]);
 async function send(e){
  e.preventDefault();if(!input.trim()||busy||!consent||!enabled)return;
  const prompt=input.trim();setBusy(true);setNotice('');setConsent(false);
  try{const data=await post('/clone',{prompt,consent:true,includeHistory:history});setMessages(m=>[...m,{sender:'You',message:prompt},{sender:'Jessy',message:data.reply}]);setInput('');}
  catch(e){setNotice(e.message);}finally{setBusy(false);}
 }
 async function clear(){
  if(!window.confirm('Delete all stored chat messages from the local database?'))return;
  try{await apiFetch('/api/chats',{method:'DELETE'});setMessages([]);setNotice('Chat history cleared.');}catch(e){setNotice(e.message);}
 }
 async function record(){
  if(recording){capture.current?.recorder.stop();return;}
  if(busy||capture.current)return;
  setBusy(true);setNotice('');
  let stream;
  try{
   stream=await navigator.mediaDevices.getUserMedia({audio:true});
   if(!alive.current){stream.getTracks().forEach(t=>t.stop());return;}
   const mime=['audio/webm;codecs=opus','audio/mp4','audio/ogg;codecs=opus'].find(t=>MediaRecorder.isTypeSupported(t));
   const recorder=new MediaRecorder(stream,mime?{mimeType:mime}:{});
   const c={stream,recorder,chunks:[],cancelled:false,timer:null};capture.current=c;
   recorder.ondataavailable=e=>{if(e.data.size)c.chunks.push(e.data);};
   recorder.onerror=()=>{c.cancelled=true;clearTimeout(c.timer);c.stream.getTracks().forEach(t=>t.stop());if(capture.current===c)capture.current=null;if(alive.current){setRecording(false);setBusy(false);setNotice('Recording failed.');}};
   recorder.onstop=async()=>{
    clearTimeout(c.timer);c.stream.getTracks().forEach(t=>t.stop());if(capture.current===c)capture.current=null;
    if(c.cancelled||!alive.current)return;
    setRecording(false);setBusy(true);
    try{
     const blob=new Blob(c.chunks,{type:recorder.mimeType||'audio/webm'});
     const form=new FormData();form.append('audio',blob,'recording');
     request.current=new AbortController();const result=await apiFetch('/api/speech-to-text',{method:'POST',body:form,signal:request.current.signal});
     const {text}=await result.json();if(alive.current){setInput(String(text||'').slice(0,4000));setNotice('Transcription placed in the editor. Review before sending to AI.');}
    }catch(e){if(alive.current)setNotice(e.message);}finally{if(alive.current)setBusy(false);}
   };
   recorder.start();c.timer=setTimeout(()=>{if(recorder.state==='recording')recorder.stop();},15000);setRecording(true);setBusy(false);
  }catch{stream?.getTracks().forEach(t=>t.stop());capture.current=null;setBusy(false);setNotice('Microphone or recording unavailable.');}
 }
 async function speak(){
  const last=messages.filter(m=>m.sender==='Jessy').at(-1);if(!last)return;
  setBusy(true);setNotice('');
  try{
   if(player.current){player.current.audio.pause();URL.revokeObjectURL(player.current.url);player.current=null;}
   const res=await apiFetch('/tts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:last.message.slice(0,2000)})});
   const url=URL.createObjectURL(await res.blob());if(!alive.current){URL.revokeObjectURL(url);return;}
   const audio=new Audio(url);player.current={audio,url};
   const release=()=>{URL.revokeObjectURL(url);if(player.current?.url===url)player.current=null;};
   audio.onended=release;audio.onerror=release;try{await audio.play();}catch(e){release();throw e;}
  }catch(e){setNotice(e.message);}finally{setBusy(false);}
 }
 return <section className="chat-panel"><h2>Assistant chat</h2><p>Voice is transcribed by the local API when configured. Sending text to Groq is optional; no external tools are available to the model.</p>{!enabled&&<p className="notice">External AI is disabled on the server. You may view history or use configured local voice tools.</p>}
  <div className="conversation" aria-live="polite">{messages.length?messages.map((m,i)=><div key={m.id||i} className={'message '+(m.sender==='You'?'user-message':'assistant-message')}><small>{m.sender}</small>{m.message}</div>):<p>No saved messages.</p>}</div>
  <form className="chat-panel" onSubmit={send}><textarea aria-label="Message" value={input} maxLength={4000} onChange={e=>setInput(e.target.value)} placeholder="Draft your message here"/><label><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/> Send this message to Groq for an AI response</label><label><input type="checkbox" checked={history} onChange={e=>setHistory(e.target.checked)}/> Also send up to ten prior stored messages</label><div className="button-row"><button disabled={!enabled||!consent||busy||recording||!input.trim()}>Send message</button><button type="button" className="secondary" onClick={record} disabled={busy}>{recording?'Stop and transcribe':'Record up to 15 seconds'}</button><button type="button" className="secondary" onClick={speak} disabled={busy||!messages.some(m=>m.sender==='Jessy')}>Play last reply</button><button type="button" className="secondary" disabled={busy||recording} onClick={clear}>Clear history</button></div></form><p role="status" className="notice">{notice||'Do not include sensitive information in external AI requests.'}</p>
 </section>;
}

JessyClone.propTypes={enabled:PropTypes.bool};

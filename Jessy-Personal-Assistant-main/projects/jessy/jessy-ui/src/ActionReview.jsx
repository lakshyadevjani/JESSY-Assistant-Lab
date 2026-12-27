import PropTypes from 'prop-types';
import {useEffect,useState} from 'react';
import {apiFetch,post} from './api';

const actionTypes = {
 emergency: {title:'Notification test',message:'Operator-approved notification test; not an emergency.'},
 'calm-escalation':{title:'Calm escalation test',message:'Operator-approved calm workflow test; no personal data.'},
 'calm-session':{title:'Session workflow test',message:'Operator-approved session workflow test; no personal data.'},
};
const demoInitial=()=>[
 {id:'DEMO-1042',kind:'emergency',payload:{requestId:'DEMO-1042',message:actionTypes.emergency.message,test:true},status:'pending',destination:'Simulated n8n webhook',created_at:'2026-12-27T03:30:00Z'},
 {id:'DEMO-1041',kind:'calm-session',payload:{requestId:'DEMO-1041',message:actionTypes['calm-session'].message,test:true},status:'denied',destination:'Simulated n8n webhook',created_at:'2026-12-27T03:28:00Z'},
];
function stamp(value){return value?new Date(value).toLocaleString():'—';}
export default function ActionReview({demo=false,dispatch=false}){
 const [items,setItems]=useState(demo?demoInitial:[]);
 const [kind,setKind]=useState('emergency');
 const [selected,setSelected]=useState(demo?'DEMO-1042':'');
 const [notice,setNotice]=useState('');
 const [busy,setBusy]=useState(false);
 const current=items.find(i=>i.id===selected)||items[0];
 async function refresh(){try{const rows=await apiFetch('/api/actions').then(r=>r.json());setItems(rows);}catch(e){setNotice(e.message);}}
 useEffect(()=>{if(!demo)refresh();},[demo]);
 async function prepare(){
  setBusy(true);setNotice('');
  try{
   const id='DEMO-'+crypto.randomUUID().slice(0,8);
   const row=demo?{id,kind,payload:{requestId:id,message:actionTypes[kind].message,test:true},status:'pending',destination:'Simulated n8n webhook',created_at:new Date().toISOString()}:await post('/api/actions',{kind});
   setItems(a=>[row,...a]);setSelected(row.id);setNotice('Request prepared. Nothing has been sent.');
  }catch(e){setNotice(e.message);}finally{setBusy(false);}
 }
 async function decide(decision){
  if(!current||busy||current.status!=='pending')return;
  setBusy(true);setNotice('');
  try{
   const row=demo?{...current,status:decision==='approve'?'simulated':'denied',decided_at:new Date().toISOString()}:await post('/api/actions/'+current.id+'/decision',{decision});
   setItems(a=>a.map(i=>i.id===row.id?row:i));
   setNotice(decision==='deny'?'Request denied; nothing sent.':demo?'Approved in simulation only; no network call was made.':row.status==='accepted'?'Webhook acknowledged the request. Downstream delivery is not verified.':'Delivery unknown. Do not retry automatically.');
  }catch(e){setNotice(e.message);if(!demo)await refresh();}finally{setBusy(false);}
 }
 return <section className="review-section">
  <div className="section-heading"><div><h2>Action review</h2><p>Inspect the destination and exact payload before deciding.</p></div>{demo&&<button className="secondary" onClick={()=>{setItems(demoInitial());setSelected('DEMO-1042');setNotice('Demo reset.');}}>Reset demo</button>}</div>
  <div className="prepare-row"><label htmlFor="action-kind">Prepare a test request</label><select id="action-kind" value={kind} onChange={e=>setKind(e.target.value)}>{Object.entries(actionTypes).map(([k,v])=><option value={k} key={k}>{v.title}</option>)}</select><button disabled={busy} onClick={prepare}>Prepare request</button></div>
  {!demo&&!dispatch&&<p className="notice">Dispatch is disabled by server configuration. You can prepare or deny requests, but approval cannot send anything.</p>}
  <div className="review-grid"><div className="queue"><h3>Recent requests <small>{items.length}</small></h3>{items.length===0?<p className="muted">No requests yet.</p>:items.map(i=><button key={i.id} className={'queue-item '+(current?.id===i.id?'selected':'')} onClick={()=>setSelected(i.id)}><span><strong>{actionTypes[i.kind]?.title||i.kind}</strong><small>{i.id.slice(0,13)}</small></span><span className={'status '+i.status}>{i.status}</span></button>)}</div>
   <div className="detail">{current?<><div className="section-heading"><h3>{actionTypes[current.kind]?.title}</h3><span className={'status '+current.status}>{current.status}</span></div><dl><dt>Destination</dt><dd>{current.destination}</dd><dt>Created</dt><dd>{stamp(current.created_at)}</dd>{current.decided_at&&<><dt>Decided</dt><dd>{stamp(current.decided_at)}</dd></>}</dl><h4>Payload preview (JSON)</h4><pre>{JSON.stringify(current.payload,null,2)}</pre><p className="muted">{demo?'All requests are fictional and stored only in memory.':'Only fixed test messages are allowed. Pending requests expire after 15 minutes. No automatic retries.'}</p><div className="decision"><button className="secondary" onClick={()=>decide('deny')} disabled={busy||current.status!=='pending'}>Deny request</button><button onClick={()=>decide('approve')} disabled={busy||current.status!=='pending'||(!demo&&!dispatch)}>{demo?'Approve simulation':'Approve test dispatch'}</button></div></>:<p className="muted">Select or prepare a request to view its details.</p>}</div>
  </div><p className="notice" role="status">{notice||'No notification or external action is performed until approval.'}</p>
 </section>;
}

ActionReview.propTypes={demo:PropTypes.bool,dispatch:PropTypes.bool};

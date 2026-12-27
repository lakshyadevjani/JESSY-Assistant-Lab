import {useState,useEffect,useRef} from 'react';
import PropTypes from 'prop-types';
import {startWorkspace,runCommand} from './hosted-client.js';
import {METRICS,MOODS,PRESETS,QUESTIONS,ACTIONS,seedRecords,appendReading,validateReading,prepareAction,decideAction,demoCsv} from './jessy-health-model.js';
import './jessy-health-demo.css';

export default function JessyHealthDemo({hosted=false}){
  const [records,setRecords]=useState(seedRecords);
  const [form,setForm]=useState({...PRESETS.morning}),[preset,setPreset]=useState('morning');
  const [metric,setMetric]=useState('glucose'),[question,setQuestion]=useState(0),[chat,setChat]=useState([]);
  const [kind,setKind]=useState('caregiver-check-in'),[items,setItems]=useState(()=>[prepareAction('caregiver-check-in','DEMO-0001')]),[selected,setSelected]=useState('DEMO-0001');
  const [running,setRunning]=useState(false),[elapsed,setElapsed]=useState(0),[sessions,setSessions]=useState(0);
  const [status,setStatus]=useState(''),[ready,setReady]=useState(!hosted),[busy,setBusy]=useState(false);
  const token=useRef(''),inFlight=useRef(false);
  useEffect(()=>{
    if(!hosted)return;
    const controller=new AbortController();
    startWorkspace(controller.signal).then(data=>{
      token.current=data.token;setRecords(data.state.records);setItems(data.state.items);setChat(data.state.chat);setReady(true);
    }).catch(err=>{if(err.name!=='AbortError')setStatus('Workspace could not start. Reload to retry.');});
    return ()=>{controller.abort();token.current='';};
  },[hosted]);
  async function command(payload){
    if(!ready||inFlight.current)return;
    inFlight.current=true;setBusy(true);setStatus('');
    try{
      const {state}=await runCommand(token.current,payload);
      setRecords(state.records);setItems(state.items);setChat(state.chat);
      if(payload.command==='reading')setStatus('Saved fictional reading '+state.records.at(-1).id+' in hosted workspace.');
      if(payload.command==='prepare')setSelected(state.items[0].id);
      if(payload.command==='reset'){setSelected('DEMO-0001');setRunning(false);setElapsed(0);setSessions(0);setStatus('Workspace reset.');}
    }catch(err){setStatus(err.message||'Request failed.');}
    finally{inFlight.current=false;setBusy(false);}
  }
  const blocked=hosted&&(!ready||busy);
  const latest=records.at(-1),current=items.find(x=>x.id===selected),config=METRICS.find(x=>x.key===metric);
  const recent=records.slice(-7),chartMax=Math.max(...recent.map(x=>x[metric]),1);
  const valid=validateReading(form);
  useEffect(()=>{if(!running)return;const id=setInterval(()=>setElapsed(v=>v+1),1000);return()=>clearInterval(id);},[running]);
  function save(e){e.preventDefault();if(hosted){command({command:'reading',preset});return;}const next=appendReading(records,form);if(next!==records){setRecords(next);setStatus('Saved fictional reading '+next.at(-1).id+'.');}else setStatus('Check the sample values or reset the demo when the history is full.');}
  function exportCsv(){const url=URL.createObjectURL(new Blob([demoCsv(records)],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='jessy-fictional-vitals.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  function choosePreset(e){const key=e.target.value;setPreset(key);setForm({...PRESETS[key]});}
  function prepare(){if(hosted){command({command:'prepare',kind});return;}if(items.length>=20)return;const id='DEMO-'+String(items.length+1).padStart(4,'0');const request=prepareAction(kind,id);if(request){setItems(old=>[request,...old]);setSelected(id);}}
  const stats=[['Blood pressure',latest.systolic+'/'+latest.diastolic,'mmHg'],['Glucose',latest.glucose,'mg/dL'],['Oxygen saturation',latest.oxygen,'%'],['Temperature',latest.temperature,'°C']];
  if(hosted&&!ready)return <div className="jh-demo"><section className="jh-panel" role="status">{status||'Starting isolated hosted workspace…'}</section></div>;
  return <div className="jh-demo">
    {hosted&&<section className="jh-panel jh-heading"><div><strong>Private fictional workspace · temporary server storage</strong><p role="status">{busy?'Saving…':status||'Choose built-in samples. No external service is contacted.'}</p></div><button className="secondary" disabled={blocked} onClick={()=>command({command:'reset'})}>Reset workspace</button></section>}
    <div className="jh-patient"><div className="jh-avatar" aria-hidden="true">JD</div><div><strong>Demo patient 01</strong><p>Fictional wellness record · {latest.day}</p></div><span className="jh-tag">Sample data only</span></div>
    <div className="jh-metrics">{stats.map(([label,value,unit])=><article key={label}><span>{label}</span><strong>{value} <small>{unit}</small></strong><span>Last saved sample</span></article>)}</div>
    <div className="jh-grid">
      <section className="jh-panel jh-chart-panel"><div className="jh-heading"><div><h2>Measurement history</h2><p>Most recent fictional readings</p></div><label>Chart metric<select value={metric} onChange={e=>setMetric(e.target.value)}>{METRICS.map(m=><option value={m.key} key={m.key}>{m.label}</option>)}</select></label></div><div className="jh-chart" role="img" aria-label={config.label+' history: '+recent.map(r=>r.day+' '+r[metric]+' '+config.unit).join(', ')}>{recent.map(r=><div className="jh-chart-column" key={r.id}><strong>{r[metric]}</strong><div className="jh-chart-track"><div className="jh-chart-bar" style={{height:(r[metric]/chartMax*100)+'%'}}/></div><span>{r.day}</span></div>)}</div><p className="jh-caption">Values in {config.unit}; bars start at zero and scale to the largest displayed value. No clinical thresholds.</p><div className="jh-summary"><span>Readings <strong>{records.length}</strong></span><span>Latest mood <strong>{latest.mood}</strong></span><span>Latest discomfort <strong>{latest.pain}/10</strong></span></div></section>
      <section className="jh-panel"><h2>Record sample vitals</h2><p>{hosted?'Choose a fixed fictional preset. Custom health data is not accepted.':'Choose a fictional preset or edit its example numbers. Do not enter real health data.'}</p><label>Sample reading<select value={preset} onChange={choosePreset}>{Object.keys(PRESETS).map(k=><option key={k} value={k}>{k[0].toUpperCase()+k.slice(1)+' example'}</option>)}</select></label><form onSubmit={save}><div className="jh-form-grid">{METRICS.map(m=><label key={m.key}>{m.label} ({m.unit})<input readOnly={hosted} type="number" required min={m.min} max={m.max} step={m.step} value={form[m.key]} onChange={e=>setForm(old=>({...old,[m.key]:e.target.value}))}/></label>)}<label>Mood<select disabled={hosted} value={form.mood} onChange={e=>setForm(old=>({...old,mood:e.target.value}))}>{MOODS.map(m=><option key={m}>{m}</option>)}</select></label><label>Discomfort (0–10)<input readOnly={hosted} type="number" min="0" max="10" step="1" required value={form.pain} onChange={e=>setForm(old=>({...old,pain:e.target.value}))}/></label></div><button type="submit" disabled={blocked||!valid||records.length>=40}>Save fictional reading</button><p role="status" className="jh-caption">{status||(hosted?'Temporary server records; up to 40 samples.':'Session-only records; up to 40 samples.')}</p></form></section>
    </div>
    <section className="jh-panel"><div className="jh-heading"><h2>Vitals log</h2><button className="secondary" onClick={exportCsv}>Export sample CSV</button></div><div className="jh-table"><table><thead><tr>{['Sample','BP (mmHg)','Glucose (mg/dL)','SpO₂ (%)','Temp (°C)','Weight (kg)','Mood','Discomfort'].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{[...records].reverse().map(r=><tr key={r.id}><th scope="row">{r.day}</th><td>{r.systolic}/{r.diastolic}</td><td>{r.glucose}</td><td>{r.oxygen}</td><td>{r.temperature}</td><td>{r.weight}</td><td>{r.mood}</td><td>{r.pain}</td></tr>)}</tbody></table></div></section>
    <div className="jh-grid">
      <section className="jh-panel"><h2>JESSY assistant</h2><p>Scripted healthcare-workflow questions, not live AI or medical advice.</p><label>Example question<select value={question} onChange={e=>setQuestion(Number(e.target.value))}>{QUESTIONS.map((q,i)=><option key={q.question} value={i}>{q.question}</option>)}</select></label><button disabled={blocked} onClick={()=>hosted?command({command:'ask',question}):setChat(old=>[...old.slice(-3),QUESTIONS[question]])}>Ask JESSY</button><div className="jh-chat" aria-live="polite">{chat.length?chat.map((q,i)=><div key={i}><p className="jh-chat-user">{q.question}</p><p className="jh-chat-reply"><strong>JESSY · scripted</strong>{q.reply}</p></div>):<p className="jh-caption">Choose a workflow question to preview a response.</p>}</div></section>
      <section className="jh-panel"><h2>Calm Protocol</h2><p>Optional timer for a fictional wellness session, without stress scoring or automatic alerts.</p><div className="jh-timer" aria-label="Elapsed session time">{String(Math.floor(elapsed/60)).padStart(2,'0')}:{String(elapsed%60).padStart(2,'0')}</div><div className="jh-actions">{running?<button onClick={()=>{setRunning(false);setSessions(v=>v+1);}}>Finish session</button>:<button onClick={()=>{setElapsed(0);setRunning(true);}}>Start session</button>}<button className="secondary" disabled={running||elapsed===0} onClick={()=>setElapsed(0)}>Reset timer</button></div><p className="jh-caption" role="status">{running?'Session running':sessions+' completed session(s)'} · timing only</p></section>
    </div>
    <section className="jh-panel"><div className="jh-heading"><div><h2>Care workflow review</h2><p>Inspect and approve or deny a simulated request. No message is sent.</p></div><span className="jh-tag">External dispatches: 0</span></div><div className="jh-actions"><label>Workflow<select value={kind} onChange={e=>setKind(e.target.value)}>{Object.entries(ACTIONS).map(([key,a])=><option key={key} value={key}>{a.label}</option>)}</select></label><button disabled={blocked||items.length>=20} onClick={prepare}>Prepare request</button></div><div className="jh-grid jh-review"><div className="jh-queue">{items.map(r=><button className={'secondary jh-queue-row '+(selected===r.id?'jh-selected':'')} key={r.id} onClick={()=>setSelected(r.id)} aria-pressed={selected===r.id}><span>{ACTIONS[r.kind].label}<small>{r.id}</small></span><span>{r.status}</span></button>)}</div>{current&&<div><h3>Payload preview</h3><p className="jh-caption">{current.destination}</p><pre>{JSON.stringify(current.payload,null,2)}</pre><div className="jh-actions"><button disabled={blocked||current.status!=='pending'} onClick={()=>hosted?command({command:'decide',id:selected,decision:'simulated'}):setItems(v=>decideAction(v,selected,'simulated'))}>Approve simulation</button><button className="secondary" disabled={blocked||current.status!=='pending'} onClick={()=>hosted?command({command:'decide',id:selected,decision:'denied'}):setItems(v=>decideAction(v,selected,'denied'))}>Deny request</button></div><p className="jh-caption" role="status">{current.status==='pending'?'Awaiting human review.':current.status==='simulated'?'Approved for simulation. Nothing sent.':'Request denied. Nothing sent.'}</p></div>}</div></section>
  </div>;
}

JessyHealthDemo.propTypes={hosted:PropTypes.bool};

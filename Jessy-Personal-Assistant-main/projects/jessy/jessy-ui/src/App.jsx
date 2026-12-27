import PropTypes from 'prop-types';
import {apiFetch,setAccessToken} from './api';
import {useEffect,useState,lazy,Suspense} from 'react';
import {Routes,Route,useNavigate,Link} from 'react-router-dom';
import VitalsDashboard from './VitalsDashboard';
import HealthMonitor from './HealthMonitor';
const VitalsChart=lazy(()=>import('./VitalsChart'));
import CalmProtocol from './CalmProtocol';
import JessyClone from './JessyClone';
import JessyMemory from './JessyMemory';
import JessyOpponent from './JessyOpponent';
import JessyDashboardOverview from './JessyDashboardOverview';
import JessyFeedback from './JessyFeedback';
import Navbar from './components/Navbar';
import JessyFeedbackReview from './JessyFeedbackReview';
import CalmLogs from './CalmLogs';
import VitalsLogs from './VitalsLogs';
import CalmAnalytics from './CalmAnalytics';
import ActionReview from './ActionReview';
import Demo from './Demo';
import './index.css';

const modules=[
 ['/clone','Assistant chat','Text or locally transcribed voice; external AI requires consent.'],
 ['/opponent','Socratic debate','Keep each topic separate; optionally include its saved context.'],
 ['/actions','Action review','Prepare, approve or deny allowlisted n8n test actions.'],
 ['/health','Record vitals','Store self-reported measurements locally.'],
 ['/vitals','Vitals history','View and export stored entries.'],
 ['/charts','Vitals charts','Explore recorded measurements; not a diagnosis.'],
 ['/calm','Calm exercise','Optional timed breathing exercise. No automatic escalation.'],
 ['/memory','Chat history','Review and clear stored messages.'],
 ['/dashboard','Recorded activity','Review recent local records.'],
 ['/feedback','Feedback','Record private feedback.'],
 ['/review-feedback','Feedback records','Review saved feedback.'],
 ['/calmlogs','Workflow session logs','Requires configured local n8n integration.'],
 ['/vitals-logs','Workflow vitals logs','Requires configured local n8n integration.'],
 ['/calm-analytics','Session analytics','Review configured workflow logs.']
];
function Home({caps}){
 return <div className="operator-home"><h1>Private operator workspace</h1><p>Single operator, local storage. External AI and automation are optional.</p>
  <div className="metrics"><article><span>External AI</span><strong>{caps.externalAI?'Enabled':'Disabled'}</strong><small>Consent required for each message</small></article><article><span>Workflow dispatch</span><strong>{caps.workflowDispatch?'Enabled':'Disabled'}</strong><small>Fixed test payloads only</small></article><article><span>Speech model files</span><strong>{caps.speechModel&&caps.ttsModel?'Detected':'Optional'}</strong><small>File presence does not verify binaries</small></article></div>
  <div className="module-grid">{modules.map(([to,title,desc])=><Link to={to} key={to} className="module-card"><h3>{title}</h3><p>{desc}</p></Link>)}</div>
  <p className="notice">Private records are stored in SQLite, not encrypted by this application. Do not use this prototype for medical decisions or emergency communication.</p>
 </div>;
}
export default function App(){
 const [mode,setMode]=useState('demo'),[token,setToken]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[caps,setCaps]=useState({});
 const navigate=useNavigate();
 useEffect(()=>()=>setAccessToken(''),[]);
 function lock(){setAccessToken('');setToken('');setCaps({});setMode('demo');navigate('/');}
 async function unlock(e){
  e.preventDefault();setBusy(true);setError('');setAccessToken(token);
  try{await apiFetch('/api/auth');setCaps(await apiFetch('/api/capabilities').then(r=>r.json()));setToken('');setMode('operator');navigate('/');}
  catch{setAccessToken('');setError('Access denied or local API unavailable.');}finally{setBusy(false);}
 }
 if(mode==='demo')return <Demo onOperator={()=>{setError('');setMode('login');}}/>;
 if(mode==='login')return <main className="login-view"><form className="login-card" onSubmit={unlock}><div className="brand"><span className="brand-mark">J</span><strong>JESSY</strong></div><h1>Private operator access</h1><p>Enter the token configured on your local API. It stays in memory and is cleared when you lock or reload.</p><label htmlFor="operator-token">Access token</label><input id="operator-token" type="password" minLength={32} value={token} onChange={e=>setToken(e.target.value)} autoComplete="off" required/><button disabled={busy}>{busy?'Connecting…':'Unlock workspace'}</button>{error&&<p role="alert" className="notice">{error}</p>}<button type="button" className="secondary" disabled={busy} onClick={lock}>Back to demo</button></form></main>;
 return <div className="operator"><header className="operator-header"><Link to="/" className="brand"><span className="brand-mark">J</span><strong>JESSY / Operator</strong></Link><button className="secondary" onClick={lock}>Lock dashboard</button></header><Navbar/><main className="operator-content">
  <Routes>
   <Route path="/" element={<Home caps={caps}/>}/>
   <Route path="/actions" element={<ActionReview dispatch={caps.workflowDispatch}/>}/>
   <Route path="/health" element={<HealthMonitor/>}/><Route path="/vitals" element={<VitalsDashboard/>}/><Route path="/charts" element={<Suspense fallback={<p>Loading chart…</p>}><VitalsChart/></Suspense>}/><Route path="/calm" element={<CalmProtocol/>}/>
   <Route path="/clone" element={<JessyClone enabled={caps.externalAI}/>}/><Route path="/memory" element={<JessyMemory/>}/><Route path="/opponent" element={<JessyOpponent enabled={caps.externalAI}/>}/>
   <Route path="/dashboard" element={<JessyDashboardOverview/>}/><Route path="/feedback" element={<JessyFeedback/>}/><Route path="/review-feedback" element={<JessyFeedbackReview/>}/>
   <Route path="/calmlogs" element={<CalmLogs/>}/><Route path="/vitals-logs" element={<VitalsLogs/>}/><Route path="/calm-analytics" element={<CalmAnalytics/>}/>
   <Route path="*" element={<h2>Page not found</h2>}/>
  </Routes>
 </main></div>;
}

Home.propTypes={caps:PropTypes.shape({externalAI:PropTypes.bool,workflowDispatch:PropTypes.bool,speechModel:PropTypes.bool,ttsModel:PropTypes.bool}).isRequired};

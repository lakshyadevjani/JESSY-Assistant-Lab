import {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
export default function CalmProtocol(){
 const [running,setRunning]=useState(false),[seconds,setSeconds]=useState(0);
 useEffect(()=>{if(!running)return;const timer=setInterval(()=>setSeconds(s=>s+1),1000);return()=>clearInterval(timer);},[running]);
 const phase=seconds%8<4?'Breathe in gently':'Breathe out gently';
 return <section className="chat-panel"><h2>Calm exercise</h2><p>Optional breathing timer. Stop if uncomfortable. No diagnosis, tracking or automatic alerts.</p>{running?<><h3>{phase}</h3><div className="metrics"><article><span>Elapsed seconds</span><strong>{seconds}</strong></article></div><button onClick={()=>setRunning(false)}>Finish</button></>:<button onClick={()=>{setSeconds(0);setRunning(true);}}>Start timer</button>}<p>For a configured notification test, prepare a request manually in <Link to="/actions">Action review</Link>. This is not an emergency service.</p></section>;
}

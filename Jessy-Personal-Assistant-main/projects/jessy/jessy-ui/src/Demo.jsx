import PropTypes from 'prop-types';
import {useState} from 'react';
import ActionReview from './ActionReview';

export default function Demo({onOperator}){
 const [prompt,setPrompt]=useState('');
 const [turns,setTurns]=useState([{user:'Help me organize a code review.',reply:'Try three steps: inspect the changed files, run the relevant tests, and record what still needs verification.'}]);
 function submit(e){
  e.preventDefault();if(!prompt.trim())return;
  const text=prompt.trim().slice(0,400);
  setTurns(t=>[...t.slice(-4),{user:text,reply:/test|code|project/i.test(text)?'A local planning example: define acceptance criteria, test one change at a time, and document the outcome.':'A local planning example: identify the objective, list the next two tasks, and review the result.'}]);setPrompt('');
 }
 return <div className="workspace">
  <aside className="workspace-side"><div className="brand"><span className="brand-mark">J</span><div><strong>JESSY</strong><small>Personal assistant lab</small></div></div>
   <div className="side-title">Workspace</div><a className="side-link active" href="#overview">Overview</a><a className="side-link" href="#assistant">Assistant preview</a><a className="side-link" href="#review">Action review</a>
   <div className="side-title">Access</div><button className="secondary" onClick={onOperator}>Open operator mode</button>
   <div className="side-note"><span className="dot"/> Demo data only<p>No credentials, personal records, AI calls or notifications are required in this preview.</p></div>
  </aside>
  <main className="workspace-main" id="overview">
   <header className="topline"><span>Workspace / Overview</span><span className="mode"><span className="dot"/> Isolated demo</span></header>
   <div className="welcome"><div><h1>Personal assistant, with controls.</h1><p>Explore a local-first assistant and an explicit approval flow for automated actions.</p></div><button className="secondary" onClick={onOperator}>Connect private API</button></div>
   <div className="metrics"><article><span>Assistant</span><strong>Local preview</strong><small>Scripted examples, not an AI response</small></article><article><span>External requests</span><strong>0</strong><small>No Groq or n8n connection</small></article><article><span>Persistence</span><strong>In memory</strong><small>Reset on refresh</small></article></div>
   <section className="assistant-preview" id="assistant"><div className="section-heading"><div><h2>Assistant preview</h2><p>Try a fictional productivity task. Every reply is a local scripted example.</p></div><span className="mode">No external AI</span></div>
    <div className="conversation" aria-live="polite">{turns.map((t,i)=><div key={i}><div className="message user-message"><small>You · fictional</small>{t.user}</div><div className="message assistant-message"><small>JESSY · scripted</small>{t.reply}</div></div>)}</div>
    <form className="compose" onSubmit={submit}><input aria-label="Fictional task" maxLength={400} placeholder="Try: plan a project test" value={prompt} onChange={e=>setPrompt(e.target.value)}/><button disabled={!prompt.trim()}>Preview reply</button></form>
   </section>
   <div id="review"><ActionReview demo/></div>
   <footer>Academic prototype · Not a medical device, emergency service or production automation platform.</footer>
  </main>
 </div>;
}

Demo.propTypes={onOperator:PropTypes.func.isRequired};

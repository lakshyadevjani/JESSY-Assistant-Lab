import PropTypes from 'prop-types';
import {useState} from 'react';
import JessyHealthDemo from './JessyHealthDemo';

export default function Demo({onOperator}){
 const [version,setVersion]=useState(0);
 return <div className="workspace" style={{display:'block'}}>
  <main className="workspace-main">
   <header className="topline"><div className="brand" style={{margin:0}}><span className="brand-mark">J</span><strong>JESSY</strong></div><button className="secondary" onClick={onOperator}>Open private operator mode</button></header>
   <div className="welcome"><div><h1>JESSY · Healthcare &amp; Wellness Assistant</h1><p>Explore fictional health records, wellness sessions and human-reviewed care workflows.</p></div><button className="secondary" onClick={()=>setVersion(v=>v+1)}>Reset demo</button></div>
   <p className="notice" style={{marginBottom:16}}>Educational demo only. Use fictional readings. No real patient records, AI provider, medical advice or emergency dispatch. Data clears on reset or reload.</p>
   <JessyHealthDemo key={version}/>
   <footer>Private operator mode retains local records and separately configured AI, voice and workflow integrations. Not a medical device or emergency service.</footer>
  </main>
 </div>;
}
Demo.propTypes={onOperator:PropTypes.func.isRequired};

import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import './index.css';

const root=ReactDOM.createRoot(document.getElementById('root'));
if(import.meta.env.VITE_HOSTED_DEMO==='1'){
  import('./Demo').then(({default:Demo})=>root.render(<Demo hosted/>));
}else{
  import('./App').then(({default:App})=>root.render(<BrowserRouter><App/></BrowserRouter>));
}

import {NavLink} from 'react-router-dom';
const items=[['/','Overview'],['/clone','Assistant'],['/opponent','Debate'],['/actions','Action review'],['/health','Record vitals'],['/vitals','Vitals history'],['/charts','Charts'],['/calm','Calm'],['/memory','Memory'],['/feedback','Feedback']];
export default function Navbar(){return <nav className="navbar-glass">{items.map(([to,label])=><NavLink key={to} to={to} end={to==='/'} className="navbar-link">{label}</NavLink>)}</nav>;}

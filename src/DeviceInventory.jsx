import React,{useEffect,useState} from 'react';
import { Monitor, Smartphone, Cpu, MemoryStick, HardDrive, Wifi, Bluetooth, RefreshCw, Info } from 'lucide-react';

const fields=[
 ['Manufacturer','manufacturer'],['Model','model'],['Operating system','operating_system'],['OS version','os_version'],['OS build','os_build'],
 ['CPU','cpu'],['RAM','ram'],['Storage','storage'],['Wi-Fi adapter','wifi_adapter'],['Wi-Fi driver','wifi_driver'],
 ['Bluetooth adapter','bluetooth_adapter'],['Bluetooth driver','bluetooth_driver']
];
function shown(value){return value&&value!=='Unknown'?value:'Not available in chat history';}
export default function DeviceInventory({api}){
 const [items,setItems]=useState([]),[busy,setBusy]=useState(true),[error,setError]=useState('');
 async function load(){setBusy(true);setError('');try{const r=await api('/device-inventory');setItems(r.items||[]);}catch(e){setError(e.message||'Could not load device inventory.');}finally{setBusy(false);}}
 useEffect(()=>{load();},[]);
 const pcs=items.filter(x=>x.device_type==='pc'),phones=items.filter(x=>x.device_type==='mobile');
 const renderDevice=d=><article className="panel" key={d.id}>
  <div className="panel-head"><div className="integration-brand">{d.device_type==='pc'?<Monitor size={22}/>:<Smartphone size={22}/>}<div><h3>{d.device_name}</h3><p className="muted">{d.device_type==='pc'?'Personal computer':'Mobile device'} · {d.source_label||'Conversation history'}</p></div></div><span className="github-state connected">Saved in database</span></div>
  <div className="linear-kpi-grid">{fields.map(([label,key])=><div key={key}><small>{label}</small><b>{shown(d[key])}</b></div>)}</div>
  {d.notes&&<p className="export-note"><Info size={14}/> {d.notes}</p>}
  <small className="muted">Last recorded: {d.last_verified_at?new Date(d.last_verified_at).toLocaleString():'Conversation history · 2 Jan 2027'}</small>
 </article>;
 return <div className="device-inventory">
  <div className="export-intro"><div><h2>Device Inventory</h2><p className="muted">PC aur mobile ke hardware/software details, collected from earlier chats. Unknown values ko guess nahi kiya gaya.</p></div><button className="secondary-button" onClick={load} disabled={busy}><RefreshCw size={15}/> Refresh</button></div>
  {error&&<p className="error-text">{error}</p>}{busy&&<p className="muted">Loading saved devices…</p>}
  {!busy&&<><div className="export-summary-grid"><div className="export-stat"><Monitor/><b>{pcs.length}</b><small>PC records</small></div><div className="export-stat"><Smartphone/><b>{phones.length}</b><small>Mobile records</small></div><div className="export-stat"><Info/><b>{items.reduce((n,d)=>n+fields.filter(([,k])=>!d[k]||d[k]==='Unknown').length,0)}</b><small>Unknown fields</small></div></div>
  <section><div className="panel-head"><h3>PC details</h3></div>{pcs.length?pcs.map(renderDevice):<p className="empty-inline">No PC record saved.</p>}</section>
  <section><div className="panel-head"><h3>Mobile details</h3></div>{phones.length?phones.map(renderDevice):<p className="empty-inline">No mobile record saved.</p>}</section></>}
 </div>;
}

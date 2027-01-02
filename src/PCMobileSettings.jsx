import React from 'react';
import { Monitor, Smartphone, Wifi, RadioTower, AlertTriangle, Activity, ShieldCheck, Router, SignalZero, RefreshCw } from 'lucide-react';

const metrics = [
  { label: 'Failed WLAN sessions', value: '233', note: 'Reported over approximately 3 days', icon: AlertTriangle, tone: 'warning' },
  { label: 'Successful sessions', value: '0', note: 'No successful connection in report window', icon: Wifi, tone: 'danger' },
  { label: 'Driver disconnects', value: '16', note: 'Recorded in WLAN report', icon: RadioTower, tone: 'warning' },
  { label: 'NDIS 10317 events', value: '8', note: '7 miniport internal errors · 1 user-request error state', icon: Activity, tone: 'danger' }
];
const reasons = [
  ['Access point not visible', 69],
  ['Network unavailable', 58],
  ['Dynamic key exchange failed', 56],
  ['Operation cancelled', 28],
  ['Driver disconnected during association', 20],
  ['Network disconnected by driver', 16],
  ['User initiated reconnect', 3],
  ['PSK mismatch suspected', 2]
];

export default function PCMobileSettings(){
 return <div className="pc-mobile-settings">
  <section className="panel">
   <div className="panel-head"><div><div className="integration-brand"><Monitor size={22}/><div><h2>PC & Mobile Settings</h2><p className="muted">Device information, connectivity diagnostics and reports.</p></div></div></div><span className="github-state connected">Report saved in ProjectHub view</span></div>
   <div className="integration-grid" style={{gridTemplateColumns:'repeat(auto-fit,minmax(190px,1fr))'}}>
    <article className="integration-card"><div className="integration-brand"><Monitor size={19}/><div><b>Windows PC</b><small>Dell Latitude 3490</small></div></div><p className="muted">Windows 10 Pro · build 26300.10253</p></article>
    <article className="integration-card"><div className="integration-brand"><Smartphone size={19}/><div><b>Mobile</b><small>Device settings</small></div></div><p className="muted">Mobile device details can be added here when connected or reported.</p></article>
   </div>
  </section>
  <section className="panel">
   <div className="panel-head"><div><div className="integration-brand"><Wifi size={21}/><div><h2>Wi-Fi / WLAN Report</h2><p className="muted">Diagnostic snapshot · 2 January 2027</p></div></div></div><span className="github-state disconnected">Connection issue detected</span></div>
   <div className="export-summary-grid">{metrics.map(({label,value,note,icon:Icon,tone})=><div className="export-stat" key={label}><Icon/><b>{value}</b><small>{label}</small><small className="muted">{note}</small></div>)}</div>
   <div className="linear-kpi-grid" style={{marginTop:18}}>
    <div><small>Wireless adapter</small><b>Qualcomm QCA61x4A 802.11ac</b></div>
    <div><small>Driver version</small><b>12.0.0.1238</b></div>
    <div><small>Driver date</small><b>22 Nov 2021</b></div>
    <div><small>Device Manager status</small><b><ShieldCheck size={14}/> Status OK · Code 0</b></div>
    <div><small>Latest network scan</small><b>0 networks visible</b></div>
    <div><small>Supported bands</small><b>2.4 GHz + 5 GHz</b></div>
   </div>
  </section>
  <section className="panel">
   <div className="panel-head"><div><h3>WLAN failure reasons</h3><p className="muted">Counts from the supplied WLAN report. Categories may overlap and are not a separate total.</p></div></div>
   <div className="linear-status-breakdown">{reasons.map(([name,count])=><div key={name}><span>{name}</span><strong>{count}</strong></div>)}</div>
  </section>
  <section className="panel">
   <div className="panel-head"><div><div className="integration-brand"><Activity size={19}/><div><h3>Driver & system event details</h3><p className="muted">Additional diagnostic observations</p></div></div></div></div>
   <div className="linear-status-breakdown">
    <div><span>NDIS 10317 · miniport internal error</span><strong>7 events</strong></div>
    <div><span>NDIS 10317 · user-request error state</span><strong>1 event</strong></div>
    <div><span>WLAN AutoConfig</span><strong>Service was running</strong></div>
    <div><span>Adapter remove / arrival</span><strong>2 observed cycles</strong></div>
    <div><span>Driver INF</span><strong>oem27.inf</strong></div>
    <div><span>Adapter hardware ID</span><strong>PCI\VEN_168C&amp;DEV_003E</strong></div>
   </div>
   <p className="export-note">Assessment: the report points to a Qualcomm adapter/driver initialization or scanning problem. Hardware failure is not confirmed. Dell driver packages previously checked were not compatible with this Latitude 3490, so they are not recommended for forced installation.</p>
  </section>
  <section className="panel">
   <div className="panel-head"><div><h3>Next diagnostic checkpoint</h3><p className="muted">Continue from the last completed troubleshooting step without repeating earlier checks.</p></div></div>
   <div className="export-row"><div><b>After adapter removal and restart</b><small>Recheck network visibility once; if still empty, repair the installed compatible driver from the saved backup or use Dell diagnostics.</small></div><span className="github-state disconnected">Pending result</span></div>
   <p className="export-note">This is a recorded diagnostic report, not a live scan. Refreshing ProjectHub does not query the PC's Wi-Fi adapter.</p>
  </section>
 </div>;
}

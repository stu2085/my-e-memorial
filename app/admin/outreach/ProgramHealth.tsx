"use client";

import {useEffect, useState} from "react";
import {programHealthItems, type ProgramHealth as Snapshot} from "./program-health";

const time = (value?: string | null) => value
  ? new Date(value).toLocaleString("en-US",{timeZone:"America/New_York",timeZoneName:"short",month:"short",day:"numeric",hour:"numeric",minute:"2-digit"})
  : "Not recorded";

export default function ProgramHealth({load}: {load:()=>Promise<Snapshot>}) {
  const [snapshot,setSnapshot] = useState<Snapshot>();
  const [error,setError] = useState(false);
  const [refresh,setRefresh] = useState(0);
  useEffect(()=>{
    let live=true;
    let timer: ReturnType<typeof setTimeout>;
    async function check(){
      try {
        const result = await load();
        if(live){setSnapshot(result);setError(false);}
      } catch {
        if(live) setError(true);
      } finally {
        if(live) timer=setTimeout(check,60000);
      }
    }
    void check();
    return ()=>{live=false;clearTimeout(timer);};
  },[load,refresh]);
  const items = snapshot ? programHealthItems(snapshot) : [];
  const attention=items.filter(i=>i.tone==="attention").length;
  const unknown=items.filter(i=>i.tone==="unknown").length;
  return <section className="oaCard oaHealth" aria-label="Outreach program status">
    <div className="oaLine">
      <h2>Outreach program status</h2>
      <button type="button" onClick={()=>setRefresh(x=>x+1)}>Refresh status</button>
    </div>
    <p role="status" className="oaHealthSummary" data-tone={error||attention?"attention":unknown||!snapshot?"unknown":"ok"}>
      {error ? "Status could not be refreshed. Do not rely on the previous snapshot." : !snapshot ? "Checking program status…" : attention ? `${attention} component${attention===1?"":"s"} need attention.` : unknown ? "Some components could not be verified." : "No stoppage detected in monitored components."}
    </p>
    {snapshot && <>
      <small>Last updated {time(snapshot.as_of)} · Refreshes every minute while this page is open.</small>
      <div className="oaHealthGrid">
        {items.map(i=><div className="oaHealthItem" key={i.name} data-tone={i.tone}>
          <div className="oaHealthItemHeader"><b>{i.name}</b><span className="oaHealthState">{i.status}</span></div>
          <p>{i.reason}</p>
          {i.detail&&<p>{i.detail}</p>}
          {i.name==="Prospect qualification"&&<>
            <small>Last prospect review: {time(snapshot.domains?.last_review||snapshot.last_assessment)} · Last automatic approval: {time(i.lastSuccess)}</small>
            {snapshot.domains?.last_domain&&<p>Last saved domain: <b>{snapshot.domains.last_domain.domain}</b> · {snapshot.domains.last_domain.status.replaceAll("_"," ")} · {time(snapshot.domains.last_domain.at)}</p>}
          </>}
          {i.name==="New outreach emails"&&<small>Last accepted message: {time(i.lastSuccess)} · Last sender completion: {time(snapshot.sender?.completed_at)} · Last successful run: {time(snapshot.sender?.last_success_at)}</small>}
          {i.name==="Qualification recovery scheduler"&&<small>Last successful run: {time(i.lastSuccess)}</small>}
          {i.name==="Incoming replies"&&<small>Last successful check: {time(i.lastSuccess)}</small>}
          {i.name==="Backlink monitoring"&&<small>Last link check: {time(i.lastSuccess)} · Last scheduler completion: {time(snapshot.backlinks?.completed_at)}</small>}
          {i.since&&<small>Recorded since: {time(i.since)}</small>}
        </div>)}
      </div>
    </>}
  </section>;
}

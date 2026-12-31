import { summarizeSession } from "../analytics/session-summary.js";
import { effortSymbol } from "./strength-svg.js";
import { esc } from "../ui.js";

import { sessionColor, strengthData } from "./strength-data.js";
const patterns = ["none","7 3","2 3","9 3 2 3","4 3"];
const shortDate = value => new Date(value).toLocaleDateString(undefined,{month:"numeric",day:"numeric",year:"2-digit"});

export function retainedStrengthChart(sets, state, width = 720, height = 420) {
  const sessions = new Map();
  const numbers = state.sessionNumbers || new Map(strengthData(sets).map(p => [p.sessionID, p.sessionNumber]));
  for (const row of sets) {
    const rows = sessions.get(row.sessionID) || [];
    rows.push(row);
    sessions.set(row.sessionID,rows);
  }
  const series = [];
  for (const rows of sessions.values()) {
    let summary;
    try { summary = summarizeSession(rows); } catch { continue; }
    const points = summary.points.filter(p => p.setType === "working")
      .map((p,i) => ({...p,workingSet:i+1})).filter(p => Number.isFinite(p.strengthRetention));
    if (points.length >= 2) series.push({date:rows[0].timestamp,points,number:numbers.get(rows[0].sessionID)});
  }
  series.sort((a,b)=>Date.parse(b.date)-Date.parse(a.date));
  if (!series.length) return {svg:'<p class="empty">No comparable working sets in this period. Save two eligible working sets to see retained strength.</p>',legend:""};
  const all=series.flatMap(s=>s.points);
  const upper=Math.max(120,Math.ceil(Math.max(...all.map(p=>p.strengthRetention))/20)*20);
  const lower=Math.max(0,Math.min(60,Math.floor(Math.min(...all.map(p=>p.strengthRetention))/20)*20));
  const count=Math.max(2,...all.map(p=>p.workingSet)), left=51,right=width-20,top=18,bottom=height-46;
  const x=n=>left+(n-1)*(right-left)/(count-1);
  const y=n=>bottom-(n-lower)*(bottom-top)/(upper-lower);
  const step=Math.max(20,Math.ceil((upper-lower)/160)*20);
  const shownTicks=Array.from({length:Math.floor((upper-lower)/step)+1},(_,i)=>lower+i*step);
  if(!shownTicks.includes(100)) shownTicks.push(100);
  const svg=`<svg class="strength-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Relative retained strength across working sets">${shownTicks.sort((a,b)=>a-b).map(v=>`<line x1="${left}" y1="${y(v)}" x2="${right}" y2="${y(v)}" stroke="${v===100?"#8497b1":"#ffffff18"}" ${v===100?'stroke-dasharray="5 4"':""}/><text x="${left-6}" y="${y(v)+4}" text-anchor="end">${v}%</text>`).join("")}
    ${Array.from({length:count},(_,i)=>i+1).filter(n=>count<=8||n===1||n===count||n%Math.ceil(count/8)===0).map(n=>`<text x="${x(n)}" y="${bottom+18}" text-anchor="middle">${n}</text>`).join("")}
    <text x="${(left+right)/2}" y="${height-8}" text-anchor="middle">Working set</text>
    ${series.map((s,i)=>{
      const color=sessionColor(s.number);
      const line=s.points.map(p=>x(p.workingSet)+","+y(p.strengthRetention)).join(" ");
      return `<polyline points="${line}" stroke="${color}" fill="none" stroke-width="2.5" ${state.colorblind&&patterns[i%patterns.length]!=="none"?`stroke-dasharray="${patterns[i%patterns.length]}"`:""}/>${s.points.map(p=>`<g>${effortSymbol((i%5)+1,color,x(p.workingSet),y(p.strengthRetention),4.5,state.colorblind)}<title>${esc(shortDate(s.date))} · Set ${p.workingSet}: ${Math.round(p.strengthRetention)}%</title></g>`).join("")}`;
    }).join("")}</svg>`;
  const legend=series.map((s,i)=>`<span><svg viewBox="0 0 24 24" aria-hidden="true">${effortSymbol((i%5)+1,sessionColor(s.number),12,12,6,state.colorblind)}</svg>${esc(shortDate(s.date))}</span>`).join("");
  return {svg,legend};
}

import { esc } from "../ui.js";
import { groupRetentionSeries } from "../social-model.js";

const COLORS = ["#71a5ff", "#4bd4c1", "#f3ac68", "#bb9cff"];
export function participantColor(member) {
  return COLORS[member.colorSlot] || "#aebfd7";
}
function pointSymbol(index, color, x, y) {
  const common = `fill="${color}" stroke="#101b30" stroke-width="1.5"`;
  if (index === 1) return `<rect x="${x-4}" y="${y-4}" width="8" height="8" rx="1" ${common}/>`;
  if (index === 2) return `<path d="M ${x} ${y-5} L ${x+5} ${y+4} L ${x-5} ${y+4} Z" ${common}/>`;
  if (index === 3) return `<path d="M ${x} ${y-5} L ${x+5} ${y} L ${x} ${y+5} L ${x-5} ${y} Z" ${common}/>`;
  return `<circle cx="${x}" cy="${y}" r="4.5" ${common}/>`;
}
function retentionPlot(members, exerciseID) {
  const lines = members.filter(m => Array.isArray(m.retention?.[exerciseID]) &&
    m.retention[exerciseID].length >= 2);
  if (!lines.length) return '<p class="muted">No comparable working sets for this exercise yet. Log at least two eligible working sets to see a trend.</p>';
  const values = lines.flatMap(m => m.retention[exerciseID]);
  const max = Math.max(120, Math.ceil(Math.max(...values)/20)*20);
  const min = Math.max(0, Math.min(60, Math.floor(Math.min(...values)/20)*20));
  const count = Math.max(...lines.map(m => m.retention[exerciseID].length));
  const left = 50, right = 342, top = 16, bottom = 202;
  const x = i => left + i*(right-left)/(count-1);
  const y = v => bottom-(v-min)*(bottom-top)/(max-min);
  const ticks = [];
  for (let v=min;v<=max;v+=max-min>160?40:20) ticks.push(v);
  if (!ticks.includes(100)) ticks.push(100);
  const chart = `<svg class="group-retention-plot" viewBox="0 0 360 242" role="img" aria-label="Retained strength by working set">${ticks.sort((a,b)=>a-b).map(v=>`<line x1="${left}" y1="${y(v)}" x2="${right}" y2="${y(v)}" stroke="${v===100?"#8497b1":"#ffffff18"}" ${v===100?'stroke-dasharray="5 4"':""}/><text x="${left-7}" y="${y(v)+4}" text-anchor="end">${v}%</text>`).join("")}
  ${Array.from({length:count},(_,i)=>i).filter(i=>count<=8||i===0||i===count-1||i%3===0).map(i=>`<text x="${x(i)}" y="221" text-anchor="middle">${i+1}</text>`).join("")}
  <text x="196" y="239" text-anchor="middle">Working set</text>
  ${lines.map(member=>{
    const series=member.retention[exerciseID], color=participantColor(member);
    return `<polyline fill="none" stroke="${color}" stroke-width="2.7" stroke-linejoin="round" points="${series.map((v,i)=>x(i)+","+y(v)).join(" ")}"/>${series.map((v,i)=>`<g>${pointSymbol(member.colorSlot,color,x(i),y(v))}<title>${esc(member.name)} · Set ${i+1}: ${v}%</title></g>`).join("")}`;
  }).join("")}</svg>`;
  return chart + `<ul class="group-retention-legend">${lines.map(member=>`<li><span class="group-color-dot" style="--participant-color:${participantColor(member)}"></span><span>${esc(member.name)}${member.private?" (private preview)":""}</span><strong>${member.retention[exerciseID].at(-1)}%</strong></li>`).join("")}</ul>`;
}
export function groupRetentionChart(ctx, group, catalog, local, summariesAvailable) {
  if (group.me.shareChart === undefined || group.me.status === "invited") return "";
  const own = local ? groupRetentionSeries(ctx.store.state,local,group,catalog) : {};
  const members = group.members.map(m => m.id === ctx.cloud.account.id && local
    ? {...m,retention:own,private:!group.me.shareChart}
    : {...m,retention:summariesAvailable?m.retention:null});
  const exerciseIDs = [...new Set(group.plan.flatMap(b=>b.exercises))];
  const exercises = exerciseIDs.map(id=>catalog.find(e=>e.id===id)).filter(Boolean);
  if (!exercises.length) return "";
  const preferred = ctx.groupChartSelection?.group === group.id && ctx.groupChartSelection.exercise;
  const selected = exercises.some(e=>e.id===preferred) ? preferred :
    exercises.find(e=>members.some(m=>m.retention?.[e.id]?.length>=2))?.id || exercises[0].id;
  return `<section class="card group-chart-card"><h2>Retained strength</h2><p class="fine-print">Each person's first comparable working set is 100%. Values are rounded to the nearest 5%. Trends are experimental and can be affected by rest and training conditions.</p>
  <label>Exercise<select id="group-chart-exercise">${exercises.map(e=>`<option value="${esc(e.id)}" ${e.id===selected?"selected":""}>${esc(e.name)}</option>`).join("")}</select></label>
  ${retentionPlot(members,selected)}
  <p class="fine-print">Only opted-in participants' comparable sets are shared. Actual weights and reps stay private.</p></section>`;
}

import { heading, esc, empty, notify, modal } from "../ui.js";
import { uid, sessionSets } from "../model.js";
import { sharedPlan, groupSession, groupTemplate, relativeTrend } from "../social-model.js";
import { groupRetentionChart, participantColor } from "./group-retention-chart.js";

const btn = (label, cmd, id = "", extra = "") => `<button class="secondary" type="button" data-social="${cmd}" data-id="${esc(id)}" ${extra}>${label}</button>`;
const field = (name,label,value="",max=80) => `<label>${label}<input name="${name}" required maxlength="${max}" value="${esc(value)}"></label>`;
const names = (block,catalog) => block.exercises.map(id => catalog.find(e => e.id === id)?.name || "Unknown exercise").join(" / ");
const statuses = { invited:"Invited",accepted:"Ready",training:"Training",finished:"Finished",left:"Left",declined:"Declined" };
const trends = { stable:"Stable",moderate:"Moderate decline",substantial:"Substantial decline",insufficient:"Insufficient comparable data" };
const statusLine = ctx => `<p class="fine-print">${!navigator.onLine ? "Offline - showing the last known plan. Personal logging is available." : ctx.social.error ? esc(ctx.social.error) : "Group data refreshes automatically while connected."}</p>`;
export function friendsPage(ctx) {
  const header = heading("TRAIN TOGETHER","Friends","Connect with training partners and start a shared workout.",btn("Refresh","refresh"));
  if (!ctx.cloud.account) return header + empty("Sign in to get started","Friends and group workouts require an account.") + '<a class="primary" href="#profile">Sign in</a>';
  const data = ctx.social.list;
  if (!data) return header + statusLine(ctx) + empty("Loading friends","You can refresh when connected.");
  return header + statusLine(ctx) + `<div class="social-grid">
    <section class="card"><h2>Your shared display name</h2><p>Friends see this name. Your private journal stays private.</p><form data-form="set_name">${field("name","Display name",data.name || "",60)}<button class="primary">Save name</button></form></section>
    <section class="card"><h2>Connect with a friend</h2><p>Create a single-use code valid for 24 hours. Send it to your friend yourself, then approve their request.</p>${btn("Create invitation","new_invite")}
    <form data-form="claim_invite">${field("code","Friend's invitation code","",36)}<button class="primary">Request connection</button></form>
    ${data.invites.map(i => `<div class="social-row"><div><strong>${esc(i.name)}</strong><p>${i.status==="open"?"Waiting for code to be used":"Awaiting approval"}</p></div><div class="actions">${i.owner && i.status==="pending"?btn("Accept","accept_invite",i.id):""}${btn(i.owner?"Cancel":"Decline",i.owner?"cancel_invite":"decline_invite",i.id)}</div></div>`).join("")}</section>
    <section class="card"><h2>Your friends</h2>${data.friends.length?data.friends.map(f=>`<div class="social-row"><strong>${esc(f.name)}</strong><div class="actions">${btn("Remove","remove_friend",f.id)}${btn("Block","block",f.id)}</div></div>`).join(""):empty("No friends yet","Share an invitation to connect.")}</section>
    <section class="card"><h2>Group workouts</h2>${data.groups.map(g=>`<a class="social-row" href="#group/${esc(g.id)}"><strong>${esc(g.title)}</strong><span>${g.closed?"Closed":statuses[g.status]}</span></a>`).join("")}
    ${data.friends.length?`<form data-form="create_group"><h3>Start group workout</h3>${field("title","Workout name","Group workout")}<label>Starting plan<select name="template"><option value="">Blank workout</option>${ctx.templates.map(t=>`<option value="${esc(t.id)}">${esc(t.name)}</option>`).join("")}</select></label>
    <fieldset><legend>Invite one to three friends</legend>${data.friends.map(f=>`<label class="social-check"><input type="checkbox" name="friends" value="${esc(f.id)}">${esc(f.name)}</label>`).join("")}</fieldset><button class="primary">Create lobby</button></form>`:"<p>Connect with a friend to create a lobby.</p>"}</section></div>`;
}
export function groupPage(ctx,id) {
  const header = heading("GROUP WORKOUT", "Group lobby","Follow a shared plan while logging your own sets.",'<a class="secondary" href="#friends">Friends</a>');
  if (!ctx.cloud.account) return header + empty("Sign in to join a group");
  const g = ctx.social.group, list = ctx.social.list;
  if (!g || g.id !== id || !list) return header + statusLine(ctx) + btn("Refresh","refresh");
  const host = g.host === ctx.cloud.account.id, me = g.me, accepted = ["accepted","training","finished"].includes(me.status);
  const summariesAvailable = navigator.onLine && !ctx.social.error;
  const local = ctx.store.state.sessions.find(s => s.sessionID === me.sessionId);
  const ownTrend = local && relativeTrend(sessionSets(ctx.store.state, local.sessionID));
  const canEdit = !g.closed && ["accepted","training"].includes(me.status);
  const opts = list.catalog.map(e=>`<option value="${esc(e.id)}">${esc(e.name)}</option>`).join("");
  return heading("GROUP WORKOUT",g.title,g.closed?"Group closed":"Group lobby",`<div class="actions"><a class="secondary" href="#friends">Friends</a>${btn("Refresh","refresh")}</div>`) + statusLine(ctx) + groupRetentionChart(ctx,g,list.catalog,local,summariesAvailable) + `<div class="social-grid">
    <section class="card"><h2>Your workout</h2><p>Use the regular workout log for your own weights, reps, notes and substitutions.</p><div class="actions">
    ${me.status==="invited"?btn("Accept invitation","accept_group",id)+btn("Decline","decline_group",id):""}
    ${(!g.closed && me.status==="accepted") || (me.status==="training" && !local) ? btn("Start my workout","start",id):""}
    ${local?`<a class="primary" href="#${local.endedAt?"history":"session"}/${esc(local.sessionID)}">${local.endedAt?"View my workout":"Resume my workout"}</a>`:""}
    ${host&&!g.closed?btn("Close group","close_group",id):!host&&accepted?btn("Leave group","leave_group",id):""}</div>
    ${accepted?`<form data-form="group_preferences"><h3>What your group sees</h3><label class="social-check"><input type="checkbox" name="shareProgress" ${me.shareProgress?"checked":""}>Completed exercise blocks</label><label class="social-check"><input type="checkbox" name="shareRelative" ${me.shareRelative?"checked":""}>Experimental strength trend category</label>${me.shareChart!==undefined?`<label class="social-check"><input type="checkbox" name="shareChart" ${me.shareChart?"checked":""}>Retained strength chart (rounded percentages per working set)</label>`:""}<p class="fine-print">Sharing is optional. Rest and other training conditions can affect the estimate. Record discomfort or interruptions in your notes. Your actual loads, reps and notes stay private.</p>${ownTrend ? `<p class="fine-print">Your private trend preview: <strong>${trends[ownTrend]}</strong></p>` : ""}<button class="primary">Save sharing preferences</button></form>`:""}</section>
    <section class="card"><h2>${g.closed?"Group recap":"Participants"}</h2>${g.members.map(m=>`<div class="social-row"><div><strong>${m.colorSlot!==undefined?`<span class="group-color-dot" style="--participant-color:${participantColor(m)}"></span>`:""}${esc(m.name)}</strong><p>${statuses[m.status]}${summariesAvailable&&m.progress!=null?` · ${m.progress} of ${g.plan.length} blocks`:""}${summariesAvailable&&m.relative?` · ${trends[m.relative]}`:""}</p></div><div>${summariesAvailable&&m.cheers?esc(m.cheers)+" cheers":""} ${accepted&&m.id!==ctx.cloud.account.id&&["accepted","training","finished"].includes(m.status)?btn("👍","cheer",m.id):""}</div></div>`).join("")}</section>
    <section class="card social-plan"><h2>Shared exercise plan</h2><p>Plan changes apply to upcoming exercises. Work already logged or drafted stays on your device.</p>
    ${g.plan.map((b,i)=>`<div class="social-row"><strong>${i+1}. ${esc(names(b,list.catalog))}</strong>${host&&canEdit?`<div class="actions">${i>0?btn("↑","up",b.id):""}${i<g.plan.length-1?btn("↓","down",b.id):""}${btn("Replace","replace",b.id)}</div>`:""}</div>`).join("")||"<p>No exercises yet.</p>"}
    ${canEdit?`<form data-form="add"><label>Choose shared exercise<select name="exercise" required>${opts}</select></label><button class="primary">${host?"Add exercise":"Propose exercise"}</button></form>`:""}
    ${host&&canEdit?g.proposals.map(p=>`<div class="social-row"><p>${esc(p.name)} suggests ${esc(names(p.block,list.catalog))}</p><div class="actions">${btn("Approve","approve",p.id)}${btn("Decline","reject",p.id)}</div></div>`).join(""):""}</section></div>`;
}
export function bindSocial(ctx,id) {
  if (!ctx.cloud.account) return;
  const chartSelect = document.querySelector("#group-chart-exercise");
  if (chartSelect) chartSelect.onchange = () => {
    ctx.groupChartSelection = {group:id,exercise:chartSelect.value};
    ctx.render();
  };
  const command = (cmd,payload) => ctx.social.command(cmd,payload);
  const refresh = async () => { await ctx.social.refresh(); ctx.render(); };
  const run = async (control,action) => {
    control.disabled=true;
    try { await action(); } catch(e) { notify(e.message); }
    finally { if(control.isConnected) control.disabled=false; }
  };
  document.querySelectorAll("[data-form]").forEach(form=>form.onsubmit=event=>{
    event.preventDefault();
    const data = new FormData(form), values=Object.fromEntries(data), button=form.querySelector("button");
    run(button,async()=>{
      const action=form.dataset.form, g=ctx.social.group;
      if(action==="create_group") {
        const friends=data.getAll("friends");
        if(friends.length<1||friends.length>3) throw Error("Choose one to three friends.");
        const groupId=uid();
        const plan=sharedPlan(ctx.templates.find(t=>t.id===values.template),ctx.exercises,ctx.social.list.catalog);
        await command(action,{id:groupId,title:values.title,friends,plan});
        location.hash="#group/"+groupId;
      } else if(action==="group_preferences") {
        await command(action,{id,memberRevision:g.me.revision,shareProgress:data.has("shareProgress"),shareRelative:data.has("shareRelative"),
          ...(g.me.shareChart!==undefined?{shareChart:data.has("shareChart")}:{})});
      } else if(action==="add") {
        const block={id:uid(),kind:"singleExercise",exercises:[values.exercise]};
        if(g.host===ctx.cloud.account.id) await command("plan_update",{id,revision:g.revision,plan:[...g.plan,block]});
        else await command("propose_add",{id,block});
      } else await command(action,values);
      await refresh();
    });
  });
  document.querySelectorAll("[data-social]").forEach(button=>button.onclick=()=>run(button,async()=>{
    const action=button.dataset.social, target=button.dataset.id, g=ctx.social.group;
    if(action==="refresh") { await refresh(); return; }
    if(action==="new_invite"){
      const result=await command(action,{});
      const dialog=modal("Share invitation",`<p>Send this code to your friend. It expires in 24 hours.</p><input readonly aria-label="Invitation code" value="${esc(result.code)}"><button type="button" class="secondary" id="copy-invite">Copy code</button>`);
      dialog.querySelector("#copy-invite").onclick=async()=>{try{await navigator.clipboard.writeText(result.code);notify("Code copied.");}catch{notify("Select and copy the code manually.");}};
      dialog.addEventListener("close", () => { if(ctx.routeKey==="friends") void refresh(); }, { once:true });
      await ctx.social.refresh(); return;
    }
    if(action.endsWith("_invite")) await command("respond_invite",{id:target,action:action.split("_")[0]});
    else if(["remove_friend","block","close_group","leave_group"].includes(action)){
      if(!confirm(action==="block"?"Block this friend? They will no longer see you in shared groups.":"Continue? Your personal workout history will stay intact.")) return;
      await command(action,{id:target});
      if(action==="leave_group") location.hash="#friends";
    } else if(action==="start") {
      if(ctx.store.state.sessions.some(s=>!s.endedAt&&s.sessionID!==g.me.sessionId)) throw Error("Finish or resume your active workout first.");
      groupTemplate(g,ctx.social.list.catalog,ctx.exercises);
      const result=await command("group_start",{id});
      ctx.store.update(s=>groupSession(s,result,ctx.social.list.catalog,ctx.exercises));
      location.hash="#session/"+result.me.sessionId;
    } else if(action==="cheer") await command(action,{id,target});
    else if(["approve","reject"].includes(action)) await command("respond_proposal",{id,proposal:target,accept:action==="approve",revision:g.revision});
    else if(["up","down"].includes(action)){
      const plan=structuredClone(g.plan), index=plan.findIndex(b=>b.id===target), next=index+(action==="up"?-1:1);
      [plan[index],plan[next]]=[plan[next],plan[index]];
      await command("plan_update",{id,plan,revision:g.revision});
    } else if(action==="replace"){
      modal("Replace upcoming exercise",`<label>Shared exercise<select name="replacement">${ctx.social.list.catalog.map(e=>`<option value="${esc(e.id)}">${esc(e.name)}</option>`).join("")}</select></label>`,async data=>{
        await command("plan_update",{id,revision:g.revision,plan:g.plan.map(b=>b.id===target?{id:b.id,kind:"singleExercise",exercises:[data.get("replacement")]}:b)});
        await refresh();
      });
      return;
    } else {
      await command(action,{id:target});
      if(action==="decline_group") location.hash="#friends";
    }
    await refresh();
  }));
}

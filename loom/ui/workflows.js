// Local task checklists, not autonomous agent execution. No connector access.
const Workflows=(()=>{
  const key="ordinal-workflows-v1", MAX=24, LIMIT=10;
  function text(value,max){return typeof value==="string"?value.trim().slice(0,max):"";}
  function web(value){
    if(typeof value!=="string"||value.length>4000||!/^https?:\/\//i.test(value)||/[\u0000-\u0020\u007f\\]/.test(value))return "";
    try{const u=new URL(value);return u.hostname&&!u.username&&!u.password&&u.href.length<=4000?u.href:"";}catch{return "";}
  }
  function normalize(input,id){
    const title=text(input?.title,80), steps=Array.isArray(input?.steps)?input.steps:[];
    if(!title||!steps.length||steps.length>LIMIT)throw Error("Enter a title and 1–10 steps.");
    const normalized=steps.map(s=>{
      const label=text(s?.label,300);if(!label)throw Error("Every step needs a name.");
      return {label,done:s.done===true};
    });
    const sources=Array.isArray(input?.sources)?[...new Set(input.sources.map(web).filter(Boolean))].slice(0,8):[];
    if(typeof id!=="string"||!id||id.length>80)throw Error("Invalid task identifier.");
    return {id,title,steps:normalized,sources};
  }
  function open(storage,privateMode){
    if(privateMode)throw Error("Task Desk is unavailable in private browsing.");
    function list(){
      const raw=JSON.parse(storage.getItem(key)||"[]");
      if(!Array.isArray(raw)||raw.length>MAX)throw Error("Task data could not be read.");
      return raw.map(item=>normalize(item,item?.id));
    }
    function write(items){storage.setItem(key,JSON.stringify(items));}
    function add(input,id){const items=list();if(items.length>=MAX)throw Error("Remove a finished task before adding another.");if(items.some(x=>x.id===id))throw Error("Duplicate task identifier.");const item=normalize(input,id);write([item,...items]);return item;}
    function toggle(id,index){const items=list(),item=items.find(x=>x.id===id);if(!item||!Number.isInteger(index)||index<0||index>=item.steps.length)throw Error("Task changed. Reopen it.");item.steps[index].done=!item.steps[index].done;write(items);return item;}
    function remove(id){const items=list();if(!items.some(x=>x.id===id))throw Error("Task not found.");write(items.filter(x=>x.id!==id));}
    return {list,add,toggle,remove};
  }
  const templates=[
    {title:"Research a topic",steps:["Define the question","Collect relevant sources","Compare evidence","Draft conclusions"]},
    {title:"Review a project",steps:["Gather current requirements","Identify risks and blockers","Write a short review","Prepare next actions"]},
    {title:"Study a subject",steps:["Read selected sources","Extract core concepts","Make practice questions","Review weak points"]},
  ];
  return {open,normalize,web,templates,key};
})();
if(typeof module!=="undefined")module.exports=Workflows;

function prepareReviewedAsk(text,attached=[]){
  if(state.privateMode||aiBusy){toast("Ask is unavailable for this action.");return false;}
  if($("ai-question").value.trim()){toast("Finish or clear your existing Ask draft first.");return false;}
  const limit=isAndroid?1000:4000;
  if(typeof text!=="string"||!text.trim()||text.length>limit){toast("Shorten this draft before using Ask.");return false;}
  if(attached.length>3||attached.some(item=>!state.tabs.some(t=>t.id===item.id&&t.url===item.url&&!t.loading&&!t.sleeping&&!t.error))){toast("The selected pages changed. Review them again.");return false;}
  clearAIContext();
  if(window.loom){
    window.loomContextTabs=attached.map(t=>t.id);
    for(const tab of attached)aiAttachmentUrls.set(tab.id,tab.url);
  }
  closeModal();$("ai-question").value=text;updateAIContext();if(aiOpen)$("ai-question").focus();else openAI();return true;
}

function taskDesk(selectedId){
  if(state.privateMode)return;
  let store;
  const body=modal("Task Desk");
  const note=element("p","Keep work organized locally. Check off steps yourself, reopen selected sources, or prepare an editable Ask draft. Tasks never run or send anything automatically.");
  const wrap=element("div","","quick-sensitive");
  wrap.append(note);body.append(wrap);
  try{store=Workflows.open(localStorage,state.privateMode);}catch(e){note.textContent=e.message;return;}
  let items;
  try{items=store.list();}catch(e){note.textContent=e.message;return;}
  if(selectedId){
    const item=items.find(t=>t.id===selectedId);if(!item)return taskDesk();
    const progress=item.steps.filter(x=>x.done).length;
    const top=element("div",item.title,"page-identity");top.append(element("small",progress+" / "+item.steps.length+" completed"));wrap.append(top);
    item.steps.forEach((step,i)=>{
      const row=element("label","","workflow-step");
      const check=element("input");check.type="checkbox";check.checked=step.done;
      check.onchange=()=>{try{store.toggle(item.id,i);taskDesk(item.id);}catch(e){note.textContent=e.message;}};
      row.append(check,element("span",step.label));wrap.append(row);
    });
    if(item.sources.length){
      const details=element("details","","session-review");
      details.append(element("summary",item.sources.length+" saved source links"));
      item.sources.forEach(url=>details.append(element("div",url,"workflow-source")));
      wrap.append(details,button("Review and open saved sources",()=>linkBasket(item.sources.join("\n")),"side-link","globe"));
    }
    const next=item.steps.find(s=>!s.done);
    if(next)wrap.append(button("Prepare next step in Ask",()=>prepareReviewedAsk("For the task "+JSON.stringify(item.title)+", help me with this step: "+next.label+". Return a useful draft or checklist. Do not claim you performed any external actions."),"secondary","message-circle"));
    wrap.append(button("All tasks",()=>taskDesk(),"side-link","arrow-left"));
    const remove=button("Remove task",()=>{
      remove.textContent="Confirm removal";
      remove.onclick=()=>{try{store.remove(item.id);taskDesk();}catch(e){note.textContent=e.message;}};
    },"side-link","x");wrap.append(remove);return;
  }
  for(const item of items){
    const row=button(item.title,()=>taskDesk(item.id),"bookmark-link");
    row.append(element("small",item.steps.filter(s=>s.done).length+" / "+item.steps.length+" steps · "+item.sources.length+" sources"));wrap.append(row);
  }
  if(!items.length)wrap.append(element("p","No tasks yet."));
  wrap.append(button("New task",()=>newWorkflow(),"secondary","plus"));
  for(const template of Workflows.templates)wrap.append(button(template.title,()=>newWorkflow(template),"side-link","plus"));
}
function newWorkflow(template={title:"",steps:[""]}){
  if(state.privateMode)return;
  const body=modal("New task"),wrap=element("div","","quick-sensitive");
  const title=element("input","","config-input");title.id="workflow-title";title.placeholder="Task title";title.setAttribute("aria-label","Task title");title.maxLength=80;title.value=template.title;
  const steps=element("textarea","","config-input");steps.id="workflow-steps";steps.placeholder="One step per line";steps.setAttribute("aria-label","Task steps");steps.rows=5;steps.maxLength=3010;steps.value=template.steps.join("\n");
  const status=element("p","Choose optional open tabs to save their addresses locally. No page contents are read.");
  const rows=element("div","","transfer-rows"), choices=[];
  for(const t of state.tabs.filter(t=>Workflows.web(t.url)).slice(0,40)){
    const label=element("label","","bookmark-link"),check=element("input");check.type="checkbox";
    label.append(check,document.createTextNode(" "+(t.title||t.url)),element("small",t.url));rows.append(label);choices.push({id:t.id,url:t.url,check});
  }
  const save=button("Create task",()=>{
    try{
      const labels=steps.value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
      if(labels.some(x=>x.length>300))throw Error("Keep each step at most 300 characters.");
      const selected=choices.filter(x=>x.check.checked);
      if(selected.length>8||selected.some(x=>!state.tabs.some(t=>t.id===x.id&&t.url===x.url)))throw Error("Select up to 8 unchanged source tabs.");
      const item=Workflows.open(localStorage,state.privateMode).add({title:title.value,steps:labels.map(label=>({label})),sources:selected.map(x=>x.url)},Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,"0")).join(""));
      taskDesk(item.id);
    }catch(e){status.textContent=e.message;}
  },"secondary");save.id="workflow-create";
  wrap.append(title,steps,status,rows,save,button("Back",()=>taskDesk(),"side-link","arrow-left"));body.append(wrap);title.focus();
}

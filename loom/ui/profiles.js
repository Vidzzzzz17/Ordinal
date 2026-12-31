async function profilePicker(){
  if(!window.loom||!state.profilesSupported||state.privateMode)return;
  const body=modal("Browser profiles"),status=element("p","Separate cookies, website storage, tabs, notes and browser settings on this device. Profiles are not password-protected accounts.");
  const rows=element("div","", "transfer-rows");
  body.append(status,rows);
  try{
    const result=await call("profiles-list");
    if(!rows.isConnected||$("modal-backdrop").hidden)return;
    if(result?.error){status.textContent=result.error;return;}
    for(const item of result.items){
      const current=item.id===state.profile?.id;
      const row=button(item.name,async()=>{
        row.disabled=true;
        try{
          const r=await call("profile-open",item.id);
          if(r?.error)status.textContent=r.error;
          else if(rows.isConnected&&!$("modal-backdrop").hidden)closeModal();
        }catch{status.textContent="Could not open that profile.";}
        finally{row.disabled=current;}
      },"bookmark-link");
      row.append(element("small",current?"Current profile":item.open?"Open window":"Open separate window"));
      row.disabled=current;rows.append(row);
    }
    if(state.profile?.id&&state.profile.id!=="default"){
      const rename=element("input","","config-input");rename.id="profile-rename-name";rename.maxLength=40;rename.value=state.profile.name;rename.setAttribute("aria-label","Rename current profile");
      const save=button("Rename current profile",async()=>{
        save.disabled=true;
        try{
          const result=await call("profile-rename",rename.value);
          if(result?.error)status.textContent=result.error;
          else if(rows.isConnected&&!$("modal-backdrop").hidden){
            if(result.profile)state.profile=result.profile;
            void profilePicker();
          }
        }catch{status.textContent="Could not rename the profile.";}
        finally{save.disabled=false;}
      },"side-link");save.id="profile-rename";
      body.append(element("div","Current profile","settings-section"),rename,save);
    }
    if(result.items.length>=8)return;
    const name=element("input","","config-input");name.id="profile-name";name.placeholder="New profile name";name.maxLength=40;name.setAttribute("aria-label","New profile name");
    const create=button("Create separate profile",async()=>{
      create.disabled=true;name.disabled=true;
      try{
        const r=await call("profile-create",name.value);
        if(r?.error)status.textContent=r.error;
        else if(rows.isConnected&&!$("modal-backdrop").hidden)closeModal();
      }catch{status.textContent="Could not create the profile.";}
      finally{create.disabled=false;name.disabled=false;}
    },"secondary","plus");create.id="profile-create";
    body.append(element("p","New profiles start empty. Your Personal data stays where it is. Local Search companion is Personal-only."),name,create);
  }catch{status.textContent="Could not load local profiles.";}
}

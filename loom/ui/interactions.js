let searchMode = "web";
window.loomContextTabs = [];
function setMode(mode) {
  searchMode = mode;
  for (const key of ["web", "ask"]) {
    const selected = key === mode;
    $("mode-" + key).classList.toggle("selected", selected);
    $("mode-" + key).setAttribute("aria-pressed", selected);
  }
  $("search-form").classList.toggle("asking", mode === "ask");
  $("search").placeholder =
    mode === "ask" ? "Ask Ordinal" : searchPlaceholder();
  $("search").focus();
}
$("search-once-home").hidden = !(window.loom || isAndroid);
$("search-once-home").onclick = () => searchOnce(searchMode==="web"?$("search").value:"");
$("home-tabs").onclick=()=>showRecent();
$("home-spaces").onclick=showSpaces;
$("home-history").onclick=showHistory;
$("mode-web").onclick = () => setMode("web");
$("mode-ask").onclick = () => setMode("ask");
$("search").onkeydown=e=>{
  if(e.key==="Enter"&&!e.isComposing&&!e.repeat){e.preventDefault();$("search-form").requestSubmit();}
};
$("search").oninput = () =>
  $("search-form").classList.toggle("has-text", !!$("search").value.trim());
$("search-form").onsubmit = async (e) => {
  e.preventDefault();
  const text = $("search").value.trim();
  if (!text) {
    $("search").focus();
    return;
  }
  if (searchMode === "ask" && !state.privateMode) {
    if (aiBusy) {
      toast("Wait for the current reply.");
      return;
    }
    $("ai-question").value = text;
    const connected = await openAI();
    if (connected && aiOpen && $("ai-question").value === text)
      askQuestion(text, false);
  } else { const result=await call("navigate",text); if (result?.error) return; }
  $("search").value = "";
  $("search").blur();
  $("search").oninput();
};
$("toolbar-ai").onclick = () => (aiOpen ? closeAI() : openAI());
$("quick-summary").onclick = () => {
  if (!activeTab()?.url) return;
  attachCurrentPage();
  $("ai-question").value = "Summarize this page in three bullet points.";
  $("ai-question").focus();
};
$("attach-tabs").onclick = () => {
  const body = modal("Attach tabs"),
    options = state.tabs.filter((t) => t.url && !t.sleeping);
  const ids = new Set(window.loomContextTabs);
  body.append(
    element(
      "p",
      options.length
        ? "Share the text of up to three tabs with your model for your next question."
        : "Open a website to attach its text.",
    ),
  );
  for (const tab of options) {
    const label = element("label", null, "context-option"),
      input = element("input");
    input.type = "checkbox";
    input.checked = ids.has(tab.id);
    label.append(input, element("span", tab.title));
    body.append(label);
    input.onchange = () => {
      if (!input.checked) ids.delete(tab.id);
      else if (ids.size === 3) {
        input.checked = false;
        toast("Choose up to three tabs.");
      } else ids.add(tab.id);
    };
  }
  if (options.length)
    body.append(
      button(
        "Done",
        () => {
          window.loomContextTabs = [...ids];
          aiAttachmentUrls.clear();
          for (const tab of options)
            if (ids.has(tab.id)) aiAttachmentUrls.set(tab.id, tab.url);
          aiCurrentPage = null;
          updateAIContext();
          closeModal();
          $("ai-question").focus();
        },
        "secondary",
      ),
    );
};

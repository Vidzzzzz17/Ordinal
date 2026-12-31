package app.loom.browser;

import android.app.*;
import android.os.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.provider.Settings;
import android.graphics.Color;
import android.net.Uri;
import android.view.*;
import android.webkit.*;
import android.widget.*;
import org.json.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;

public class MainActivity extends Activity {
 private FrameLayout root; private WebView shell; private final ArrayList<Tab> tabs=new ArrayList<>();
 private Protection filters;
 private final Map<String,String> siteModes = new java.util.concurrent.ConcurrentHashMap<>();
 private volatile String defaultMode = "standard";
 private Tab active,left,right;
 private int splitSize=50;
 private boolean overlay=false, ready=false, pendingStats=false;
 private int blockedCount=0;
 private boolean pendingWidgetSearch=false;
 private static final String SEARCH_PREFS="ordinal-search", SEARCH_PROVIDER="search-provider";
 private String searchProvider=Navigation.DEFAULT_SEARCH_PROVIDER;
 private void loadSearchProvider(){
  // A private activity is a separate process. Pass only the engine id from
  // the normal window, rather than reading/writing its profile or queries.
  String selected=null;
  if(isPrivate()) selected=getIntent().getStringExtra(SEARCH_PROVIDER);
  else try{selected=getSharedPreferences(SEARCH_PREFS,MODE_PRIVATE).getString(SEARCH_PROVIDER,Navigation.DEFAULT_SEARCH_PROVIDER);}catch(ClassCastException ignored){}
  if(Navigation.validSearchProvider(selected))searchProvider=selected;
 }
 private void changeSearchProvider(Object value){
  if(!(value instanceof String)||!Navigation.validSearchProvider((String)value)){push();return;}
  searchProvider=(String)value;
  if(!isPrivate())getSharedPreferences(SEARCH_PREFS,MODE_PRIVATE).edit().putString(SEARCH_PROVIDER,searchProvider).apply();
  push();
 }
 static final String ACTION_WIDGET_SEARCH="app.loom.browser.WIDGET_SEARCH";
 private boolean widgetIntent(Intent intent){return !isPrivate()&&intent!=null&&ACTION_WIDGET_SEARCH.equals(intent.getAction());}
 @Override protected void onNewIntent(Intent intent){super.onNewIntent(intent);setIntent(intent);if(widgetIntent(intent)){pendingWidgetSearch=true;if(ready){add("");focusWidgetSearch();}}}
 private void focusWidgetSearch(){if(!pendingWidgetSearch||!ready||isPrivate())return;pendingWidgetSearch=false;shell.requestFocus();shell.evaluateJavascript("document.getElementById('address').focus()",null);shell.postDelayed(()->{if(!isFinishing()&&!isDestroyed()&&shell.hasFocus())((android.view.inputmethod.InputMethodManager)getSystemService(INPUT_METHOD_SERVICE)).showSoftInput(shell,android.view.inputmethod.InputMethodManager.SHOW_IMPLICIT);},180);}
 private static final class Page {
  final String site;
  final Map<String,Integer> domains = new LinkedHashMap<>();
  int hits;
  Page(String url){site=Protection.normalize(Uri.parse(url).getHost());}
 }
 private String mode(String site){return siteModes.getOrDefault(site,defaultMode);}
 private void loadProtection(){
  try(InputStream in=getAssets().open("blocked-hosts.json")){
   Scanner input=new Scanner(in,"UTF-8").useDelimiter("\\A");
   JSONArray entries=new JSONArray(input.next());
   Set<String> extra=new HashSet<>();
   for(int i=0;i<entries.length();i++)extra.add(entries.getString(i));
   filters=new Protection(name->getAssets().open("filters/"+name),extra);
  }catch(IOException|JSONException error){throw new IllegalStateException("Missing browser filters",error);}
  if(!isPrivate()){
   SharedPreferences prefs=getPreferences(0);
   defaultMode=prefs.getString("shieldMode","standard");
   for(Map.Entry<String,?> entry:prefs.getAll().entrySet())
    if(entry.getKey().startsWith("shield:"))siteModes.put(entry.getKey().substring(7),entry.getValue().toString());
  }
 }
 private void changeMode(JSONObject choice){
  String site=active==null?"":active.page.site;
  String next=choice.optString("mode");
  if(!site.equals(choice.optString("site")) || !Arrays.asList("default","standard","aggressive","off").contains(next))return;
  if(site.isEmpty()){
   if(next.equals("default"))return;
   defaultMode=next;
   if(!isPrivate())getPreferences(0).edit().putString("shieldMode",next).apply();
  }else{
   if(next.equals("default"))siteModes.remove(site);else siteModes.put(site,next);
   if(!isPrivate())getPreferences(0).edit().putString("shield:"+site,siteModes.get(site)).apply();
   if(active.web!=null)active.web.reload();
  }
  push();
 }
 private JSONObject protectionState()throws JSONException{
  Page page=active==null?new Page(""):active.page;
  JSONArray domains=new JSONArray();
  for(Map.Entry<String,Integer> e:page.domains.entrySet())domains.put(new JSONArray().put(e.getKey()).put(e.getValue()));
  return new JSONObject().put("site",page.site).put("mode",mode(page.site))
   .put("defaultMode",defaultMode).put("overridden",siteModes.containsKey(page.site))
   .put("ruleCount",filters.size()).put("hits",page.hits).put("domains",domains);
 }
 private void recordBlock(Tab tab,Page page,String host){
  if(tab.page!=page || !tabs.contains(tab))return;
  blockedCount++;page.hits++;
  if(page.domains.size()<30 || page.domains.containsKey(host))page.domains.put(host,page.domains.getOrDefault(host,0)+1);
  if(!pendingStats){pendingStats=true;shell.postDelayed(()->{pendingStats=false;if(!isDestroyed())push();},150);}
 }
 private JSONArray bookmarks=new JSONArray(); private boolean collapsed=false, aiPanel=false; private String aiEndpoint="http://127.0.0.1:11434",aiModel="";
 protected boolean isPrivate(){return false;}
 private class Tab { volatile Page page=new Page(""); String id=UUID.randomUUID().toString(),title="New tab",url="",error="",group="",alias=""; boolean loading,pinned,sleeping; WebView web; }
 @Override public void onCreate(Bundle saved){
  super.onCreate(saved);
  pendingWidgetSearch=widgetIntent(getIntent());
  loadSearchProvider();
  if(isPrivate()) {WebView.setDataDirectorySuffix("loom-private"); getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);}
  getWindow().setStatusBarColor(Color.rgb(244,243,238));getWindow().setNavigationBarColor(Color.rgb(244,243,238));
  getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
  root=new FrameLayout(this);setContentView(root);root.addOnLayoutChangeListener((v,l,t,r,b,ol,ot,or,ob)->{if(r-l!=or-ol||b-t!=ob-ot)layout();});
  loadProtection();
  if(!isPrivate())try{bookmarks=new JSONArray(getPreferences(0).getString("bookmarks","[]"));}catch(Exception ignored){}
  aiEndpoint=getPreferences(0).getString("aiEndpoint","http://127.0.0.1:11434");aiModel=getPreferences(0).getString("aiModel","");
  shell=new WebView(this); shell.setBackgroundColor(Color.rgb(244,243,238));shell.getSettings().setJavaScriptEnabled(true);shell.getSettings().setDomStorageEnabled(true);shell.getSettings().setAllowFileAccess(true);shell.getSettings().setAllowContentAccess(false);shell.getSettings().setAllowFileAccessFromFileURLs(false);shell.getSettings().setAllowUniversalAccessFromFileURLs(false);
  shell.addJavascriptInterface(new Bridge(),"LoomAndroid");
  shell.setWebViewClient(new WebViewClient(){@Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return true;} @Override public void onPageFinished(WebView v,String u){ready=true;push();focusWidgetSearch();}});
  root.addView(shell,new FrameLayout.LayoutParams(-1,-1));
  if(isPrivate()){CookieManager.getInstance().removeAllCookies(done-> {CookieManager.getInstance().flush();WebStorage.getInstance().deleteAllData();shell.clearCache(true);startShell();});}else startShell();
 }
 private void startShell(){add("");shell.loadUrl("file:///android_asset/ui/index.html");}
 private int dp(int n){return Math.round(n*getResources().getDisplayMetrics().density);}
 public class Bridge { @JavascriptInterface public void call(String action,String json){runOnUiThread(()->{try{Object value=new JSONTokener(json).nextValue();act(action,value==JSONObject.NULL?null:value);}catch(Exception e){}});} }

 private void add(String url){left=right=null;Tab t=new Tab();tabs.add(t);active=t;overlay=false;if(!url.isEmpty())navigate(t,url);layout();push();}
 private void navigate(Tab t,String raw){String url=Navigation.destination(raw,searchProvider);
  if(url.isEmpty()){Toast.makeText(this,"Enter a valid web address without a username or password.",Toast.LENGTH_SHORT).show();return;}
  if(t.web==null){WebView web=new WebView(this);t.web=web;WebSettings settings=web.getSettings();settings.setJavaScriptEnabled(true);settings.setDomStorageEnabled(true);settings.setAllowFileAccess(false);settings.setAllowContentAccess(false);settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);settings.setSafeBrowsingEnabled(true);settings.setJavaScriptCanOpenWindowsAutomatically(false);settings.setSupportMultipleWindows(true);settings.setMediaPlaybackRequiresUserGesture(true);if(isPrivate())settings.setCacheMode(WebSettings.LOAD_NO_CACHE);CookieManager.getInstance().setAcceptThirdPartyCookies(web,false);
   web.setWebViewClient(new WebViewClient(){
    @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest req){return Navigation.webURL(req.getUrl().toString()).isEmpty();}
    @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest req){
     if(req.isForMainFrame())return null;
     Page page=t.page;
     Uri uri=req.getUrl();
     if(!"https".equals(uri.getScheme()) && !"http".equals(uri.getScheme()))return null;
     String host=Protection.normalize(uri.getHost());
     if(!filters.blocks(host,uri.getEncodedPath(),page.site,mode(page.site)))return null;
     runOnUiThread(()->recordBlock(t,page,host));
     return new WebResourceResponse("text/plain","UTF-8",403,"Blocked",Collections.singletonMap("Cache-Control","no-store"),new ByteArrayInputStream(new byte[0]));
    }
    @Override public void onPageStarted(WebView v,String u,android.graphics.Bitmap b){t.page=new Page(u);t.loading=true;t.url=u;t.error="";layout();push();}
    @Override public void onPageFinished(WebView v,String u){
     if(!u.equals(v.getUrl()))return;
     t.loading=false;t.url=u;
     if(!t.page.site.equals(Protection.normalize(Uri.parse(u).getHost())))t.page=new Page(u);
     String css=filters.css(mode(t.page.site),t.page.site);
     if(!css.isEmpty())v.evaluateJavascript("(()=>{const s=document.createElement('style');s.textContent="+JSONObject.quote(css)+";document.documentElement.appendChild(s)})()",null);
     push();
    }
    @Override public void onReceivedError(WebView v,WebResourceRequest r,WebResourceError e){if(r.isForMainFrame()){t.url=r.getUrl().toString();t.page=new Page(t.url);t.error=e.getDescription().toString();t.loading=false;layout();push();}}
   });
   web.setWebChromeClient(new WebChromeClient(){@Override public void onReceivedTitle(WebView v,String title){t.title=title;push();}@Override public void onPermissionRequest(PermissionRequest r){r.deny();}});
   web.setDownloadListener((u,ua,cd,mime,size)->new AlertDialog.Builder(MainActivity.this).setTitle("Download").setMessage(isPrivate()?"Downloads are disabled in private sessions.":"File downloads are not available in this Android preview.").setPositiveButton("OK",null).show());
   web.setOnTouchListener((v,event)->{
    if(event.getAction()==MotionEvent.ACTION_DOWN && left!=null && active!=t){active=t;push();}
    return false;
   });
   root.addView(web);
  }
  t.page=new Page(url);t.error="";t.url=url;t.title=Uri.parse(url).getHost();overlay=false;t.web.loadUrl(url);layout();push();
 }
 private void layout(){
  int widthDp=getResources().getConfiguration().screenWidthDp;
  boolean narrow=widthDp<=900;
  for(Tab t:tabs) if(t.web!=null){
   FrameLayout.LayoutParams p=new FrameLayout.LayoutParams(-1,-1);
   p.leftMargin=dp(narrow?0:(collapsed?8:232));p.topMargin=dp(56);
   p.rightMargin=dp(narrow?0:8+(aiPanel?(widthDp<=1080?420:360):0));p.bottomMargin=dp(narrow?56:8);
   if(left!=null){
    p.topMargin+=dp(38);
    if(narrow){
     int half=Math.max(1,(root.getHeight()-p.topMargin-p.bottomMargin-dp(6))*splitSize/100);
     if(t==right)p.topMargin+=half+dp(6);else p.height=half;
    }else{
     int half=Math.max(1,(root.getWidth()-p.leftMargin-p.rightMargin-dp(6))*splitSize/100);
     if(t==right)p.leftMargin+=half+dp(6);else p.width=half;
    }
   }
   t.web.setLayoutParams(p);t.web.setVisibility((left!=null||t.error.isEmpty())&&(t==active||t==left||t==right)&&!overlay&&!(aiPanel&&narrow)?View.VISIBLE:View.GONE);
  }
 }
 private JSONObject state()throws JSONException{JSONObject s=new JSONObject();s.put("platform","android");s.put("appLabel",getApplicationInfo().loadLabel(getPackageManager()).toString());s.put("appVersion",BuildConfig.VERSION_NAME);s.put("workspacePreview",BuildConfig.APPLICATION_ID.equals("app.loom.browser.workspacepreview"));JSONArray panes=new JSONArray();if(left!=null){panes.put(left.id);panes.put(right.id);}s.put("panes",panes);s.put("splitSize",splitSize);s.put("privateMode",isPrivate());s.put("searchProvider",searchProvider);s.put("webSearchSupported",true);s.put("searchSupported",false);JSONObject p=protectionState();s.put("protection",p);s.put("blockEnabled",!"off".equals(p.getString("mode")));s.put("count",blockedCount);s.put("active",active==null?"":active.id);s.put("bookmarks",bookmarks);JSONArray list=new JSONArray();for(Tab t:tabs){JSONObject j=new JSONObject();j.put("id",t.id);j.put("title",t.title);j.put("url",t.url);j.put("error",t.error);j.put("loading",t.loading);j.put("pinned",t.pinned);j.put("sleeping",t.sleeping);j.put("group",t.group);j.put("alias",t.alias);j.put("canBack",t.web!=null&&t.web.canGoBack());j.put("canForward",t.web!=null&&t.web.canGoForward());list.put(j);}s.put("tabs",list);return s;}
 private void push(){if(!ready)return;try{shell.evaluateJavascript("window.loomReceive("+state()+")",null);}catch(Exception ignored){}}
 private void aiReply(int id,JSONObject result){try{result.put("requestId",id);runOnUiThread(()->{if(!isFinishing()&&!isDestroyed())shell.evaluateJavascript("window.loomAIReceive("+result+")",null);});}catch(Exception ignored){}}
 private void aiAction(String action,JSONObject payload){int id=payload.optInt("requestId");if(action.equals("ai-config")){try{aiEndpoint=LoomAI.endpoint(payload.optString("endpoint"));aiModel=payload.optString("model");if(!isPrivate())getPreferences(0).edit().putString("aiEndpoint",aiEndpoint).putString("aiModel",aiModel).apply();aiReply(id,new JSONObject().put("ok",true));}catch(Exception e){try{aiReply(id,new JSONObject().put("error",e.getMessage()));}catch(Exception ignored){}}return;}
  if(action.equals("ask")&&isPrivate()){try{aiReply(id,new JSONObject().put("error","AI is disabled in private sessions in this preview."));}catch(Exception ignored){}return;}
  if(action.equals("ask")){Set<String> ids=new HashSet<>();JSONArray selected=payload.optJSONArray("contextTabIds");if(selected!=null)for(int i=0;i<Math.min(3,selected.length());i++)ids.add(selected.optString(i));if(payload.optBoolean("includePage")&&active!=null)ids.add(active.id);ArrayList<Tab> attached=new ArrayList<>();for(Tab t:tabs)if(ids.contains(t.id)&&t.web!=null&&attached.size()<3)attached.add(t);collectContext(attached,0,new StringBuilder(),payload,id);}else aiRun(action,payload,id,"");
 }
 private void attachmentChanged(int id) {
  JSONObject result = new JSONObject();
  try { result.put("error", "An attached page changed or is still loading. Attach it again."); } catch (JSONException ignored) {}
  aiReply(id, result);
 }
 private void collectContext(ArrayList<Tab> attached,int index,StringBuilder text,JSONObject payload,int id) {
  if(index>=attached.size()){aiRun("ask",payload,id,text.toString());return;}
  Tab tab=attached.get(index);
  JSONObject urls=payload.optJSONObject("contextTabUrls");
  String expected=urls==null ? tab.url : urls.optString(tab.id,tab.url);
  Page page=tab.page;
  if(tab.loading || !tab.url.equals(expected) || !tabs.contains(tab)){attachmentChanged(id);return;}
  tab.web.evaluateJavascript("({url: location.href, text: document.body ? document.body.innerText.slice(0,5500) : ''})",raw->{
   try {
    JSONObject snapshot = new JSONObject(raw);
    if(tab.page!=page || !tabs.contains(tab) || tab.loading || !tab.url.equals(expected) || !snapshot.getString("url").equals(expected)){attachmentChanged(id);return;}
    text.append("\nPAGE: ").append(expected).append("\n").append(snapshot.getString("text")).append("\n");
   } catch(Exception ignored){attachmentChanged(id);return;}
   collectContext(attached,index+1,text,payload,id);
  });
 }
 private void aiRun(String action,JSONObject payload,int id,String context){final String base=aiEndpoint,model=aiModel;new Thread(()->{try{JSONObject result=action.equals("ai-status")?LoomAI.status(base,model):LoomAI.ask(base,model,payload,context);if(action.equals("ai-status"))runOnUiThread(()->aiModel=result.optString("model"));aiReply(id,result);}catch(Exception e){try{aiReply(id,new JSONObject().put("endpoint",base).put("model",model).put("models",new JSONArray()).put("error","Could not reach the model. Check Ollama and your server address. "+e.getMessage()));}catch(Exception ignored){}}}).start();}
 private static final int MODEL_ASK=6722;
 private Integer pendingLocalAsk;
 private void localAsk(JSONObject payload){
  int id=payload.optInt("requestId");
  if(isPrivate()){localResult(id,"error","Local model Ask is disabled in private sessions.");return;}
  if(pendingLocalAsk!=null){localResult(id,"error","Finish the outstanding local model request first.");return;}
  Object value=payload.opt("prompt");
  if(!(value instanceof String)){localResult(id,"error","Enter a question.");return;}
  String prompt=((String)value).trim();
  if(prompt.isEmpty()||prompt.length()>1000){localResult(id,"error","Enter 1–1000 characters.");return;}
  Intent intent=new Intent("dev.substrate.localmodel.ASK").setClassName("dev.substrate.localmodel.preview","dev.substrate.localmodel.preview.AskActivity").putExtra("prompt",prompt);
  pendingLocalAsk=id;
  try{startActivityForResult(intent,MODEL_ASK);}
  catch(ActivityNotFoundException|SecurityException e){pendingLocalAsk=null;localResult(id,"error","Install the Substrate Local Model Android app and import its verified model first. No Ollama or online fallback is used.");}
 }
 private void localResult(int id,String key,String value){try{aiReply(id,new JSONObject().put(key,value));}catch(JSONException ignored){}}
 private static final int SPACE_OPEN=6720, SPACE_SAVE=6721, SPACE_LIMIT=6_000_000;
 private boolean spacesFilePending=false;
 private byte[] pendingSpacesExport;
 private void spacesResult(String key,Object value){
  JSONObject result=new JSONObject();
  try {result.put(key,value);} catch(JSONException ignored){return;}
  runOnUiThread(()->{
   spacesFilePending=false;
   if(!isFinishing()&&!isDestroyed()&&shell!=null)
    shell.evaluateJavascript("window.loomSpacesFile("+result+")",null);
  });
 }
 private void importBookmarks(Object value)throws JSONException{
  if(isPrivate()||!(value instanceof JSONArray)||((JSONArray)value).length()>2000){
   spacesResult("error","Invalid bookmark selection.");return;
  }
  JSONArray incoming=(JSONArray)value;
  HashSet<String> seen=new HashSet<>();
  JSONArray updated=new JSONArray();
  for(int i=0;i<bookmarks.length();i++){
   JSONObject row=bookmarks.getJSONObject(i);
   updated.put(row);
   seen.add(Navigation.webURL(row.optString("url")));
  }
  for(int i=0;i<incoming.length();i++){
   JSONObject row=incoming.optJSONObject(i);
   if(row==null)continue;
   String raw=row.optString("url"),title=row.optString("title"),folder=row.optString("folder");
   if(raw.length()>4000||title.length()>180||folder.length()>180)continue;
   String url=Navigation.webURL(raw);
   if(url.isEmpty()||!seen.add(url))continue;
   updated.put(new JSONObject().put("url",url).put("title",title).put("folder",folder));
  }
  int added=updated.length()-bookmarks.length();
  if(added>0){
   bookmarks=updated;
   getPreferences(0).edit().putString("bookmarks",bookmarks.toString()).apply();
   push();
  }
  spacesResult("count",added);
 }
 private void pickSpaces(String action,Object value){
  if(isPrivate()){spacesResult("error","Spaces is unavailable in private browsing.");return;}
  if(spacesFilePending)return;
  boolean exportLinks=action.equals("bookmarks-save");
  boolean save=action.equals("spaces-save")||exportLinks;
  Intent picker=new Intent(save?Intent.ACTION_CREATE_DOCUMENT:Intent.ACTION_OPEN_DOCUMENT);
  picker.addCategory(Intent.CATEGORY_OPENABLE);
  if(save){
   if(!(value instanceof String)||!((String)value).startsWith(exportLinks?"<!DOCTYPE NETSCAPE-Bookmark-file-1>\n":"# Ordinal Spaces Backup v1\n")||((String)value).length()>SPACE_LIMIT){
    spacesResult("error","The backup is invalid or over 6 MB.");return;
   }
   byte[] exported=((String)value).getBytes(StandardCharsets.UTF_8);
   if(exported.length>SPACE_LIMIT){spacesResult("error","The backup is over 6 MB.");return;}
   pendingSpacesExport=exported;
   picker.setType(exportLinks?"text/html":"text/markdown");
   picker.putExtra(Intent.EXTRA_TITLE,exportLinks?"Ordinal Bookmarks.html":"Ordinal Spaces.md");
  }else{
   picker.setType("*/*");
  }
  spacesFilePending=true;
  try {startActivityForResult(picker,save?SPACE_SAVE:SPACE_OPEN);}
  catch(ActivityNotFoundException e){pendingSpacesExport=null;spacesResult("error","No file picker is available.");}
 }
 @Override protected void onActivityResult(int request,int result,Intent data){
  super.onActivityResult(request,result,data);
  if(request==MODEL_ASK){
   Integer id=pendingLocalAsk;pendingLocalAsk=null;
   if(id==null||isPrivate())return;
   if(result!=RESULT_OK||data==null){localResult(id,"error","Local request canceled.");return;}
   String answer;
   try{answer=data.getStringExtra("answer");}catch(Exception e){answer=null;}
   if(answer==null||answer.trim().isEmpty()||answer.length()>12000){localResult(id,"error","No valid local answer returned.");return;}
   localResult(id,"text",answer);return;
  }
  if(request!=SPACE_OPEN&&request!=SPACE_SAVE)return;
  byte[] backup=pendingSpacesExport;
  pendingSpacesExport=null;
  Uri uri=data==null?null:data.getData();
  if(result!=RESULT_OK||uri==null){spacesResult("canceled",true);return;}
  if(isPrivate()||!spacesFilePending||!"content".equals(uri.getScheme())){
   spacesResult("error","No supported file was selected.");return;
  }
  new Thread(()->{
   if(request==SPACE_SAVE){
    if(backup==null){spacesResult("error","Reopen Spaces and try again.");return;}
    try(OutputStream out=getContentResolver().openOutputStream(uri,"wt")){
     if(out==null)throw new IOException();
     out.write(backup);
    }catch(Exception error){spacesResult("error","Could not save backup.");return;}
    spacesResult("ok",true);
   }else try(InputStream in=getContentResolver().openInputStream(uri)){
    if(in==null)throw new IOException();
    ByteArrayOutputStream bytes=new ByteArrayOutputStream();
    byte[] chunk=new byte[8192];
    for(int n;(n=in.read(chunk))!=-1;){
     if(bytes.size()+n>SPACE_LIMIT){spacesResult("error","Choose a file under 6 MB.");return;}
     bytes.write(chunk,0,n);
    }
    String text=StandardCharsets.UTF_8.newDecoder().decode(java.nio.ByteBuffer.wrap(bytes.toByteArray())).toString();
    spacesResult("text",text);
   }catch(Exception error){spacesResult("error","Could not open a UTF-8 file.");}
  }).start();
 }
 private void openVpnSettings(){
  for(String action:new String[]{"android.net.vpn.SETTINGS", Settings.ACTION_WIRELESS_SETTINGS, Settings.ACTION_SETTINGS}){
   Intent intent=new Intent(action);
   android.content.pm.ResolveInfo target=getPackageManager().resolveActivity(intent,PackageManager.MATCH_SYSTEM_ONLY|PackageManager.MATCH_DEFAULT_ONLY);
   if(target==null || target.activityInfo==null)continue;
   intent.setClassName(target.activityInfo.packageName,target.activityInfo.name);
   try{startActivity(intent);return;}catch(ActivityNotFoundException|SecurityException ignored){}
  }
  Toast.makeText(this,"Open Android Settings and search for VPN.",Toast.LENGTH_LONG).show();
 }
 private Tab findTarget;
 private String findText="";
 private void clearFind(){
  if(findTarget!=null&&findTarget.web!=null){
   findTarget.web.setFindListener(null);
   findTarget.web.clearMatches();
  }
  findTarget=null; findText="";
 }
 private void find(JSONObject request){
  final Tab tab=findTarget;
  if(tab==null||!tab.id.equals(request.optString("id")))return;
  String text=request.optString("text");
  if(text.isEmpty()){
   tab.web.setFindListener(null);
   tab.web.clearMatches();
   findText="";
   if(request.optBoolean("close"))findTarget=null;
   return;
  }
  if(active!=tab||text.length()>512)return;
  if(request.optBoolean("next")&&text.equals(findText)){
   tab.web.findNext(!request.optBoolean("reverse"));
   return;
  }
  findText=text;
  tab.web.setFindListener((index,total,done)->{
   if(!done||findTarget!=tab||tab!=active||!text.equals(findText)||isDestroyed())return;
   shell.evaluateJavascript("updateFind({id:"+JSONObject.quote(tab.id)+",nth:"+(index+1)+",total:"+total+"})",null);
  });
  tab.web.findAllAsync(text);
 }
 private String reviewedAddress(String id){
  if(active==null||active.web==null||!active.id.equals(id)||active.loading||!active.error.isEmpty())return "";
  String url=active.web.getUrl();
  if(url==null||url.length()>16384)return "";
  return Navigation.cleanLink(url);
 }
 private void sendLink(JSONObject value,boolean share){
  String url=reviewedAddress(value.optString("id"));
  if(url.isEmpty()||!url.equals(value.optString("url"))){
   Toast.makeText(this,"Page changed. Review the address again.",Toast.LENGTH_SHORT).show();
   return;
  }
  try{
   if(share){
    Intent send=new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT,url);
    startActivity(Intent.createChooser(send,"Share link"));
   }else{
    ClipData clip=ClipData.newPlainText("Link",url);
    PersistableBundle extras=new PersistableBundle();
    extras.putBoolean("android.content.extra.IS_SENSITIVE",true);
    clip.getDescription().setExtras(extras);
    getSystemService(android.content.ClipboardManager.class).setPrimaryClip(clip);
    if(Build.VERSION.SDK_INT<33)Toast.makeText(this,"Link copied",Toast.LENGTH_SHORT).show();
   }
  }catch(RuntimeException unavailable){
   Toast.makeText(this,"Couldn't send the link.",Toast.LENGTH_SHORT).show();
  }
 }
 private void readTabText(JSONObject request){
  int requestId=request.optInt("requestId");
  for(Tab tab:tabs)if(tab.id.equals(request.optString("id"))){
   WebView web=tab.web;
   String url=tab.url;
   if(web==null || tab.loading || !tab.error.isEmpty() || !url.equals(request.optString("url")) ||
      !url.equals(web.getUrl()) || Navigation.webURL(url).isEmpty())break;
   // A constant expression only. The page receives no user search terms.
   web.evaluateJavascript("document.body ? document.body.innerText.slice(0,100000) : ''",encoded->{
    if(isDestroyed()||isFinishing())return;
    String literal="null";
    if(tab.web==web && tabs.contains(tab) && !tab.loading && url.equals(tab.url) && url.equals(web.getUrl())
       && encoded!=null && encoded.length()<=600002){
     try{
      Object value=new JSONTokener(encoded).nextValue();
      if(value instanceof String && ((String)value).length()<=100000)literal=JSONObject.quote((String)value);
     }catch(JSONException ignored){}
    }
    shell.evaluateJavascript("receiveTabText("+requestId+","+literal+")",null);
   });
   return;
  }
  shell.evaluateJavascript("receiveTabText("+requestId+",null)",null);
 }
 private void wake(Tab tab){
  if(tab==null||!tab.sleeping)return;
  tab.sleeping=false;
  navigate(tab,tab.url);
 }
 private boolean protectedTab(Tab tab){
  return tab==active||tab==left||tab==right||tab.pinned||tab.loading||tab.url.isEmpty();
 }
 private void maintainTabs(JSONObject request)throws JSONException{
  boolean sleep="sleep".equals(request.optString("mode"));
  if(!sleep&&!"duplicates".equals(request.optString("mode")))return;
  JSONArray items=request.optJSONArray("items");
  if(items==null||items.length()==0||items.length()>tabs.size())return;
  Map<String,String> chosen=new HashMap<>();
  for(int i=0;i<items.length();i++){
   JSONObject row=items.getJSONObject(i);
   chosen.put(row.getString("id"),row.getString("url"));
  }
  Set<String> staying=new HashSet<>();
  ArrayList<Tab> release=new ArrayList<>();
  for(Tab tab:tabs){
   if(!chosen.containsKey(tab.id)){staying.add(tab.url);continue;}
   if(protectedTab(tab)||!tab.url.equals(chosen.get(tab.id))||
     (sleep&&(tab.web==null||!tab.error.isEmpty()||Navigation.webURL(tab.url).isEmpty())))return;
   release.add(tab);
  }
  if(release.size()!=items.length())return;
  if(!sleep)for(Tab tab:release)if(!staying.contains(tab.url))return;
  for(Tab tab:release){
   if(tab==findTarget)clearFind();
   if(tab.web!=null){
    WebView old=tab.web;
    tab.web=null;
    old.setWebViewClient(new WebViewClient());
    old.setWebChromeClient(null);
    root.removeView(old);
    old.destroy();
   }
   if(sleep){tab.sleeping=true;tab.page=new Page(tab.url);}
   else tabs.remove(tab);
  }
  layout();
  push();
 }
 private void restoreTabs(JSONArray pages)throws JSONException{
  if(isPrivate()||pages.length()>25)return;
  Tab first=null;
  for(int i=0;i<pages.length();i++){
   JSONObject row=pages.getJSONObject(i);
   String url=Navigation.webURL(row.optString("url"));
   if(url.isEmpty())continue;
   Tab tab=new Tab();
   tab.url=url;
   tab.title=row.optString("title","Page");
   tab.alias=row.optString("alias");
   tab.pinned=row.optBoolean("pinned");
   tab.group=tab.pinned?"":row.optString("group");
   tab.sleeping=true;
   tab.page=new Page(url);
   if(first==null)first=tab;
   int index=tabs.size();
   if(!tab.group.isEmpty()){
    for(int j=tabs.size()-1;j>=0;j--)if(tabs.get(j).group.equals(tab.group)){index=j+1;break;}
   }
   tabs.add(index,tab);
  }
  if(first==null)return;
  tabs.sort((a,b)->Boolean.compare(b.pinned,a.pinned));
  active=first;
  left=right=null;
  wake(active);
 }
 private void organizeTabs(Object value) throws JSONException {
  if(!(value instanceof JSONArray))return;
  JSONArray plan=(JSONArray)value;
  if(plan.length()!=tabs.size())return;
  Map<String,Tab> remaining=new HashMap<>();
  for(Tab tab:tabs)remaining.put(tab.id,tab);
  ArrayList<Tab> order=new ArrayList<>();
  boolean regular=false;
  for(int i=0;i<plan.length();i++){
   JSONObject row=plan.getJSONObject(i);
   Tab tab=remaining.remove(row.getString("id"));
   String group=row.getString("group");
   if(tab==null || tab.pinned!=row.getBoolean("pinned") ||
      (tab.pinned && (regular||!group.isEmpty())) || group.length()>40 ||
      row.getString("alias").length()>80){push();return;}
   if(!tab.pinned)regular=true;
   order.add(tab);
  }
  for(int i=0;i<order.size();i++){
   order.get(i).group=plan.getJSONObject(i).getString("group");
   order.get(i).alias=plan.getJSONObject(i).getString("alias");
  }
  tabs.clear();
  tabs.addAll(order);
  push();
 }
 private void editBookmark(JSONObject data)throws JSONException{
  if(isPrivate())return;
  String url=data.optString("url"),title=data.optString("title").trim();
  for(int i=0;i<bookmarks.length();i++){
   JSONObject entry=bookmarks.getJSONObject(i);
   if(!entry.optString("url").equals(url))continue;
   if(data.optBoolean("remove"))bookmarks.remove(i);
   else if(!title.isEmpty()&&title.length()<=180)entry.put("title",title);
   else return;
   getPreferences(0).edit().putString("bookmarks",bookmarks.toString()).apply();
   push();
   return;
  }
 }
 private void act(String action,Object value)throws JSONException{if(action.equals("bookmarks-import")){importBookmarks(value);return;}if(action.equals("spaces-save")||action.equals("spaces-open")||action.equals("bookmarks-open")||action.equals("bookmarks-save")){pickSpaces(action,value);return;}String arg=value==null?"":value.toString();if(action.equals("ai-local-prompt")){localAsk(value instanceof JSONObject?(JSONObject)value:new JSONObject());return;}if(action.equals("ai-status")||action.equals("ai-config")||action.equals("ask")){localResult(value instanceof JSONObject?((JSONObject)value).optInt("requestId"):0,"error","Android Ask uses the local model companion only.");return;}switch(action){
  case "collapse":collapsed=Boolean.TRUE.equals(value);layout();break;
  case "ai-panel":aiPanel=Boolean.TRUE.equals(value);layout();break;
  case "init":push();break;
  case "search-provider":changeSearchProvider(value);break;
  case "vpn-settings":if(value==null)openVpnSettings();break;
  case "find-open":
   clearFind();
   if(active!=null&&active.web!=null&&active.id.equals(arg))findTarget=active;
   break;
  case "find":if(value instanceof JSONObject)find((JSONObject)value);break;
  case "edit-bookmark":if(value instanceof JSONObject)editBookmark((JSONObject)value);break;
  case "review-link":{
   String link=reviewedAddress(arg);
   JSONObject result=new JSONObject().put("url",link).put("id",arg)
     .put("changed",!link.isEmpty()&&!link.equals(active.web.getUrl()));
   shell.evaluateJavascript("window.ordinalLinkReady("+result+")",null);
   break;
  }
  case "share-clean":
  case "copy-clean":
   if(value instanceof JSONObject)sendLink((JSONObject)value,action.equals("share-clean"));
   break;
  case "tab-text":if(value instanceof JSONObject)readTabText((JSONObject)value);break;
  case "maintain-tabs":if(value instanceof JSONObject)maintainTabs((JSONObject)value);break;
  case "restore-tabs":if(value instanceof JSONArray)restoreTabs((JSONArray)value);break;
  case "split-size":
   if(left!=null&&(arg.equals("35")||arg.equals("50")||arg.equals("65"))){
    splitSize=Integer.parseInt(arg);layout();push();
   }
   break;
  case "organize":organizeTabs(value);break;
  case "pin":
   for(Tab tab:tabs)if(tab.id.equals(arg)){tab.pinned=!tab.pinned;tab.group="";break;}
   tabs.sort((a,b)->Boolean.compare(b.pinned,a.pinned));push();break;
  case "new":add(arg);break;
  case "navigate":if(active!=null)navigate(active,arg);break;
  case "split":
   left=right=null;
   for(Tab t:tabs)if(t.id.equals(arg)&&t.sleeping&&active!=null&&active.web!=null)wake(t);
   for(Tab t:tabs)if(t.id.equals(arg)&&t.web!=null&&active!=null&&active.web!=null&&t!=active){left=active;right=t;}
   layout();push();break;
  case "swap":Tab temp=right;right=left;left=temp;layout();push();break;
  case "select":for(Tab t:tabs)if(t.id.equals(arg)){active=t;if(t!=left&&t!=right)left=right=null;overlay=false;wake(t);}layout();push();break;
  case "closeTab":for(int i=0;i<tabs.size();i++)if(tabs.get(i).id.equals(arg)){Tab t=tabs.remove(i);if(t==findTarget)clearFind();if(t==left||t==right){active=t==left?right:left;left=right=null;}if(t.web!=null){root.removeView(t.web);t.web.destroy();}if(t==active)active=tabs.isEmpty()?null:tabs.get(Math.min(i,tabs.size()-1));break;}if(tabs.isEmpty())add("");else wake(active);layout();push();break;
  case "back":if(active!=null&&active.web!=null&&active.web.canGoBack())active.web.goBack();break;
  case "forward":if(active!=null&&active.web!=null&&active.web.canGoForward())active.web.goForward();break;
  case "reload":if(active!=null&&active.web!=null){if(active.error.isEmpty())active.web.reload();else navigate(active,active.url);}break;
  case "stop":if(active!=null&&active.web!=null)active.web.stopLoading();break;
  case "private":startActivity(new Intent(this,PrivateActivity.class).putExtra(SEARCH_PROVIDER,searchProvider));break;
  case "blocking":if(value instanceof JSONObject)changeMode((JSONObject)value);break;
  case "overlay":overlay=Boolean.TRUE.equals(value);layout();break;
  case "bookmark":if(!isPrivate()&&active!=null&&!active.url.isEmpty()){JSONArray updated=new JSONArray();boolean found=false;for(int i=0;i<bookmarks.length();i++){JSONObject b=bookmarks.getJSONObject(i);if(b.getString("url").equals(active.url))found=true;else updated.put(b);}if(!found)updated.put(new JSONObject().put("title",active.title).put("url",active.url));bookmarks=updated;getPreferences(0).edit().putString("bookmarks",bookmarks.toString()).apply();push();}break;
  case "clear":
   CookieManager.getInstance().removeAllCookies(done->{
    if(isFinishing()||isDestroyed())return;
    CookieManager.getInstance().flush();WebStorage.getInstance().deleteAllData();shell.clearCache(true);
    blockedCount=0;for(Tab tab:tabs)tab.page=new Page(tab.url);push();
    Toast.makeText(this,"Website data clearing requested.",Toast.LENGTH_SHORT).show();
   });break;
  case "close":finish();break;
 }}
 @Override public void onConfigurationChanged(android.content.res.Configuration c){super.onConfigurationChanged(c);layout();}
 @Override public void onBackPressed(){if(findTarget!=null){clearFind();shell.evaluateJavascript("closeFind()",null);}else if(overlay){overlay=false;shell.evaluateJavascript("document.getElementById('modal-close').click()",null);layout();}else if(aiPanel){shell.evaluateJavascript("closeAI()",null);}else if(active!=null&&active.web!=null&&active.web.canGoBack())active.web.goBack();else if(active!=null&&!active.url.isEmpty())add("");else super.onBackPressed();}
 @Override protected void onDestroy(){for(Tab t:tabs)if(t.web!=null){root.removeView(t.web);t.web.destroy();}if(isPrivate()){CookieManager.getInstance().removeAllCookies(null);WebStorage.getInstance().deleteAllData();shell.clearCache(true);}shell.removeJavascriptInterface("LoomAndroid");shell.destroy();super.onDestroy();if(isPrivate())android.os.Process.killProcess(android.os.Process.myPid());}
}

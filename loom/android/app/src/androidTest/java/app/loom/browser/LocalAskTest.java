package app.loom.browser;
import android.app.Activity;
import android.content.*;
import android.test.InstrumentationTestCase;
import android.view.accessibility.AccessibilityNodeInfo;
import android.webkit.WebView;
import java.lang.reflect.Field;
import java.util.concurrent.*;
public final class LocalAskTest extends InstrumentationTestCase {
 private Object field(Object obj,String name)throws Exception {Field f=MainActivity.class.getDeclaredField(name);f.setAccessible(true);return f.get(obj);}
 private String js(WebView web,String code)throws Exception{CompletableFuture<String> r=new CompletableFuture<>();getInstrumentation().runOnMainSync(()->web.evaluateJavascript(code,r::complete));return r.get(10,TimeUnit.SECONDS);}
 private AccessibilityNodeInfo find(String label)throws Exception{
  long until=System.currentTimeMillis()+20000;
  while(System.currentTimeMillis()<until){
   AccessibilityNodeInfo root=getInstrumentation().getUiAutomation().getRootInActiveWindow();
   if(root!=null){for(AccessibilityNodeInfo node:root.findAccessibilityNodeInfosByText(label)){if(label.contentEquals(node.getText()))return node;}}
   Thread.sleep(150);
  } throw new AssertionError("Missing fixture control: "+label);
 }
 public void testExplicitLocalRoundTrip()throws Exception{
  Context ctx=getInstrumentation().getTargetContext();
  Activity activity=getInstrumentation().startActivitySync(new Intent(ctx,MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
  try{
   long end=System.currentTimeMillis()+15000;while(!Boolean.TRUE.equals(field(activity,"ready"))&&System.currentTimeMillis()<end)Thread.sleep(100);
   assertEquals(Boolean.TRUE,field(activity,"ready"));
   WebView shell=(WebView)field(activity,"shell");
   assertEquals("true",js(shell,"(function(){openAI();document.getElementById('ai-question').value='Typed only 17 x 19';document.getElementById('ai-send').click();return true})()"));
   assertNotNull(find("Fixture review: Typed only 17 x 19"));
   assertTrue(find("Return simulated answer").performAction(AccessibilityNodeInfo.ACTION_CLICK));
   end=System.currentTimeMillis()+20000;String result="";
   while(System.currentTimeMillis()<end){result=js(shell,"document.getElementById('ai-messages').innerText");if(result.contains("SIMULATED_LOCAL_323"))break;Thread.sleep(150);}
   assertTrue(result,result.contains("SIMULATED_LOCAL_323"));
   assertTrue(js(shell,"JSON.stringify(state.tabs)").contains("New tab"));
   // Return is transient. No persistent bookmark or prompt transfer was performed.
   assertFalse(ctx.getSharedPreferences("MainActivity",0).getAll().toString().contains("SIMULATED_LOCAL_323"));
  } finally {getInstrumentation().runOnMainSync(activity::finish);}
 }
}

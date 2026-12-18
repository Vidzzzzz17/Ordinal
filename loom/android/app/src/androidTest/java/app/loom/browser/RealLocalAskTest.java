package app.loom.browser;
import android.app.Activity;
import android.content.*;
import android.test.InstrumentationTestCase;
import android.view.accessibility.AccessibilityNodeInfo;
import android.webkit.WebView;
import java.lang.reflect.Field;
import java.util.concurrent.*;
public final class RealLocalAskTest extends InstrumentationTestCase {
 private Object field(Object obj,String name)throws Exception{Field f=MainActivity.class.getDeclaredField(name);f.setAccessible(true);return f.get(obj);}
 private String js(WebView web,String code)throws Exception{CompletableFuture<String> r=new CompletableFuture<>();getInstrumentation().runOnMainSync(()->web.evaluateJavascript(code,r::complete));return r.get(10,TimeUnit.SECONDS);}
 private AccessibilityNodeInfo locate(AccessibilityNodeInfo node,String label){
  if(node==null)return null;
  if(node.getText()!=null&&label.equalsIgnoreCase(node.getText().toString()))return node;
  for(int i=0;i<node.getChildCount();i++){AccessibilityNodeInfo child=locate(node.getChild(i),label);if(child!=null)return child;}return null;
 }
 private AccessibilityNodeInfo findScrollable(AccessibilityNodeInfo n){if(n==null)return null;if(n.isScrollable())return n;for(int i=0;i<n.getChildCount();i++){AccessibilityNodeInfo found=findScrollable(n.getChild(i));if(found!=null)return found;}return null;}
 private AccessibilityNodeInfo find(String label,long ms)throws Exception{
  long until=System.currentTimeMillis()+ms;
  int attempts=0;while(System.currentTimeMillis()<until){AccessibilityNodeInfo root=getInstrumentation().getUiAutomation().getRootInActiveWindow();AccessibilityNodeInfo n=locate(root,label);if(n!=null)return n;if(++attempts%5==0){AccessibilityNodeInfo scroll=findScrollable(root);if(scroll!=null)scroll.performAction((attempts/5)%2==0?AccessibilityNodeInfo.ACTION_SCROLL_BACKWARD:AccessibilityNodeInfo.ACTION_SCROLL_FORWARD);}Thread.sleep(250);}
  throw new AssertionError("Missing production runtime UI: "+label);
 }
 public void testRealLocalModelRoundTrip()throws Exception{
  Context ctx=getInstrumentation().getTargetContext();
  Activity a=getInstrumentation().startActivitySync(new Intent(ctx,MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
  try{
   long end=System.currentTimeMillis()+15000;while(!Boolean.TRUE.equals(field(a,"ready"))&&System.currentTimeMillis()<end)Thread.sleep(100);
   assertEquals(Boolean.TRUE,field(a,"ready"));WebView shell=(WebView)field(a,"shell");
   js(shell,"(function(){openAI();document.getElementById('ai-question').value='What is 2+2? Reply with only the number.';document.getElementById('ai-send').click()})()");
   assertNotNull(find("Review or type your prompt (never auto-sent)",20000));
   assertNotNull(find("What is 2+2? Reply with only the number.",10000));
   assertFalse("No early result export",find("Return answer to requesting app",10000).isEnabled());
   AccessibilityNodeInfo generate=find("Generate on this device",10000);assertTrue(generate.isEnabled());assertTrue(generate.performAction(AccessibilityNodeInfo.ACTION_CLICK));
   assertNotNull(find("Generated locally; review before returning.",220000));
   AccessibilityNodeInfo result=find("Return answer to requesting app",20000);assertTrue(result.isEnabled());assertTrue(result.performAction(AccessibilityNodeInfo.ACTION_CLICK));
   end=System.currentTimeMillis()+20000;String output="";
   while(System.currentTimeMillis()<end){
    output=js(shell,"document.querySelector('.ai-message.assistant')?.textContent||''");if(!output.equals("\"\""))break;Thread.sleep(150);
   }
   assertTrue("Expected model-generated 4, got "+output,output.matches("(?s).*\\b4\\b.*"));assertFalse(output.contains("SIMULATED"));
   System.out.println("PASS genuine cross-app local model arithmetic: "+output);
  } finally{getInstrumentation().runOnMainSync(a::finish);}
 }
}

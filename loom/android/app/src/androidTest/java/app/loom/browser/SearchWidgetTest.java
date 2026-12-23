package app.loom.browser;
import android.app.Activity;
import android.appwidget.*;
import android.content.*;
import android.test.InstrumentationTestCase;
import android.view.View;
import android.widget.FrameLayout;
import java.lang.reflect.Field;
import java.util.List;

public final class SearchWidgetTest extends InstrumentationTestCase {
 private Object field(Object target,String key)throws Exception{
  Class<?> type=target.getClass();
  while(type!=null){try{Field f=type.getDeclaredField(key);f.setAccessible(true);return f.get(target);}catch(NoSuchFieldException ignored){type=type.getSuperclass();}}
  throw new NoSuchFieldException(key);
 }
 public void testHostBindsWidgetAndStartsBlankSearch()throws Exception{
  final Context ctx=getInstrumentation().getTargetContext();
  final Intent intent=new Intent(ctx,MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
  final Activity activity=getInstrumentation().startActivitySync(intent);
  long end=System.currentTimeMillis()+15000;
  while(!Boolean.TRUE.equals(field(activity,"ready"))&&System.currentTimeMillis()<end)Thread.sleep(100);
  assertEquals(Boolean.TRUE,field(activity,"ready"));
  AppWidgetManager manager=AppWidgetManager.getInstance(ctx);
  ComponentName component=new ComponentName(ctx,SearchWidgetProvider.class);
  AppWidgetHost host=new AppWidgetHost(ctx,990);
  int id=host.allocateAppWidgetId();
  final AppWidgetHostView[] widget=new AppWidgetHostView[1];
  try{
   assertTrue("registered provider",manager.getInstalledProviders().stream().anyMatch(p->component.equals(p.provider)));
   // Disposable instrumentation only: the real launcher has its own system binding permission.
   boolean bound=manager.bindAppWidgetIdIfAllowed(id,component);
   if(!bound){
    getInstrumentation().getUiAutomation().adoptShellPermissionIdentity("android.permission.BIND_APPWIDGET");
    try { bound=manager.bindAppWidgetIdIfAllowed(id,component); }
    finally { getInstrumentation().getUiAutomation().dropShellPermissionIdentity(); }
   }
   assertTrue("host binding",bound);
   AppWidgetProviderInfo info=manager.getAppWidgetInfo(id);
   assertNotNull(info);
   getInstrumentation().runOnMainSync(()->{
    host.startListening();
    widget[0]=host.createView(activity,id,info);
    ((FrameLayout)activity.findViewById(android.R.id.content)).addView(widget[0],new FrameLayout.LayoutParams(500,120));
   });
   new SearchWidgetProvider().onUpdate(ctx,manager,new int[]{id});
   int before=((List<?>)field(activity,"tabs")).size();
   final View[] button=new View[1];
   end=System.currentTimeMillis()+15000;
   while(button[0]==null&&System.currentTimeMillis()<end){
    getInstrumentation().runOnMainSync(()->{
     View candidate=widget[0].findViewById(R.id.widget_search);
     if(candidate!=null&&candidate.hasOnClickListeners())button[0]=candidate;
    });
    if(button[0]==null)Thread.sleep(100);
   }
   assertNotNull("rendered widget with actual pending intent",button[0]);
   getInstrumentation().runOnMainSync(()->assertTrue(button[0].performClick()));
   end=System.currentTimeMillis()+15000;
   while(((List<?>)field(activity,"tabs")).size()==before&&System.currentTimeMillis()<end)Thread.sleep(100);
   assertEquals(before+1,((List<?>)field(activity,"tabs")).size());
   assertEquals("",field(field(activity,"active"),"url"));
   assertEquals(MainActivity.ACTION_WIDGET_SEARCH,activity.getIntent().getAction());
  }finally{
   getInstrumentation().runOnMainSync(()->{ if(widget[0]!=null)((FrameLayout)activity.findViewById(android.R.id.content)).removeView(widget[0]);host.stopListening();host.deleteAppWidgetId(id);activity.finish();});
  }
 }
}

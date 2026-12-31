package app.loom.browser;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.test.InstrumentationTestCase;
import android.webkit.WebView;
import android.widget.FrameLayout;
import java.lang.reflect.Field;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import org.json.JSONObject;

public final class SearchProviderTest extends InstrumentationTestCase {
    private WebView shell;

    // Exercise the real native navigation path without sending any query to a search service.
    private static final class RecordingWebView extends WebView {
        volatile String lastAddress = "";
        RecordingWebView(Context context) { super(context); }
        @Override public void loadUrl(String url) { lastAddress = url; }
    }

    private Field field(Object target, String name) throws Exception {
        Field result = target.getClass().getDeclaredField(name);
        result.setAccessible(true);
        return result;
    }

    private String js(String source) throws Exception {
        CompletableFuture<String> result = new CompletableFuture<>();
        getInstrumentation().runOnMainSync(() -> shell.evaluateJavascript(source, result::complete));
        return result.get(10, TimeUnit.SECONDS);
    }

    private void waitFor(String expression) throws Exception {
        for (int n=0;n<100;n++) {
            if ("true".equals(js(expression))) return;
            Thread.sleep(150);
        }
        fail("Condition not reached: "+expression);
    }

    private Activity launch(Context context) throws Exception {
        Activity activity = getInstrumentation().startActivitySync(
            new Intent(context,MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        shell = (WebView)field(activity,"shell").get(activity);
        waitFor("typeof state !== 'undefined' && state.tabs.length===1 && typeof state.searchProvider === 'string'");
        return activity;
    }

    public void testSelectedEngineRoutesAndPersistsWithoutNetwork() throws Exception {
        Context context = getInstrumentation().getTargetContext();
        SharedPreferences preference = context.getSharedPreferences("ordinal-search",Context.MODE_PRIVATE);
        String old = preference.getString("search-provider",null);
        assertTrue(preference.edit().remove("search-provider").commit());
        Activity activity = null;
        try {
            activity = launch(context);
            assertEquals("true",js("state.searchProvider==='duckduckgo' && state.webSearchSupported && !state.searchSupported"));
            final Activity first = activity;
            final Object tab = field(activity,"active").get(activity);
            final RecordingWebView[] page = {null};
            final CompletableFuture<Boolean> attached = new CompletableFuture<>();
            getInstrumentation().runOnMainSync(() -> {
                try {
                    page[0] = new RecordingWebView(first);
                    field(tab,"web").set(tab,page[0]);
                    ((FrameLayout)field(first,"root").get(first)).addView(page[0]);
                    attached.complete(true);
                } catch(Exception e) { attached.completeExceptionally(e); }
            });
            assertTrue(attached.get(10,TimeUnit.SECONDS));

            js("call('search-provider','bing')");
            waitFor("state.searchProvider==='bing'");
            js("$('search-once-home').click();$('once-query').value='one time & café';$('once-engine').value='google';$('once-submit').click()");
            String oneTime = "https://www.google.com/search?q=one%20time%20%26%20caf%C3%A9";
            waitFor("activeTab().url==="+JSONObject.quote(oneTime));
            assertEquals(oneTime,page[0].lastAddress);
            assertEquals("bing",preference.getString("search-provider",null));
            js("call('navigate','a & café')");
            String expected = "https://www.bing.com/search?q=a+%26+caf%C3%A9";
            waitFor("activeTab().url==="+JSONObject.quote(expected));
            assertEquals(expected,page[0].lastAddress);
            assertEquals("bing",preference.getString("search-provider",null));

            js("call('search-provider','https://example.invalid/?q=')");
            js("call('navigate','example.org:8443/path')");
            waitFor("activeTab().url==='https://example.org:8443/path'");
            assertEquals("https://example.org:8443/path",page[0].lastAddress);
            assertEquals("true",js("state.searchProvider==='bing'"));

            js("call('search-provider','startpage')");
            waitFor("state.searchProvider==='startpage'");
            js("call('navigate','search again')");
            expected = "https://www.startpage.com/sp/search?query=search+again";
            waitFor("activeTab().url==="+JSONObject.quote(expected));
            assertEquals(expected,page[0].lastAddress);

            js("linkBasket();$('batch-input').value='http://127.0.0.1:1/batch-first\\nhttp://127.0.0.1:1/batch-second\\ninvalid';$('batch-review').click()");
            assertEquals("2",js("document.querySelectorAll('#modal-body .transfer-rows input').length"));
            js("$('batch-open').click()");
            waitFor("state.tabs.length===3 && activeTab().url.endsWith('/batch-first') && state.tabs.some(t=>t.url.endsWith('/batch-second') && t.sleeping)");
            getInstrumentation().runOnMainSync(first::finish);
            getInstrumentation().waitForIdleSync();
            activity = null;
            activity = launch(context);
            assertEquals("true",js("state.searchProvider==='startpage' && !activeTab().url"));
        } finally {
            if (activity!=null) {
                final Activity current = activity;
                getInstrumentation().runOnMainSync(current::finish);
            }
            SharedPreferences.Editor edit = preference.edit();
            if (old==null) edit.remove("search-provider"); else edit.putString("search-provider",old);
            assertTrue(edit.commit());
        }
    }
}

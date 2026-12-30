package app.loom.browser;

import android.app.Activity;
import android.content.Intent;
import android.test.InstrumentationTestCase;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import java.lang.reflect.Field;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;

public final class PageToolsTest extends InstrumentationTestCase {
    private WebView shell;

    private Field field(Object target, String name) throws Exception {
        Field field = target.getClass().getDeclaredField(name);
        field.setAccessible(true);
        return field;
    }

    private String js(String code) throws Exception {
        CompletableFuture<String> result = new CompletableFuture<>();
        getInstrumentation().runOnMainSync(() -> shell.evaluateJavascript(code, result::complete));
        return result.get(10, TimeUnit.SECONDS);
    }

    private void waitFor(String code) throws Exception {
        for (int i = 0; i < 100; i++) {
            if ("true".equals(js(code))) return;
            Thread.sleep(150);
        }
        fail(code + " failed. Controls " + js("[$('find-count').textContent,$('modal-title').textContent,$('modal-body').innerText.slice(0,300)]"));
    }

    public void testFindAndPreviewCleanAddress() throws Exception {
        Intent intent = new Intent(getInstrumentation().getTargetContext(), MainActivity.class);
        Activity activity = getInstrumentation().startActivitySync(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        try {
            shell = (WebView)field(activity,"shell").get(activity);
            waitFor("typeof state !== 'undefined' && state.tabs.length === 1");
            Object tab = field(activity,"active").get(activity);
            String url = "https://example.org/notes?utm_source=test&chapter=2";
            // Attach an offline page to the real WebView host. No server, clipboard or external app needed.
            CompletableFuture<Boolean> loaded = new CompletableFuture<>();
            getInstrumentation().runOnMainSync(() -> {
                try {
                    WebView page = new WebView(activity);
                    field(tab,"web").set(tab,page);
                    field(tab,"url").set(tab,url);
                    ((FrameLayout)field(activity,"root").get(activity)).addView(page);
                    page.setWebViewClient(new WebViewClient() {
                        @Override public void onPageFinished(WebView view, String address) { loaded.complete(true); }
                    });
                    page.loadDataWithBaseURL(url,"<p>Orchid</p><p>Orchid</p>","text/html","UTF-8",url);
                } catch (Exception e) { loaded.completeExceptionally(e); }
            });
            assertTrue(loaded.get(15,TimeUnit.SECONDS));
            js("call('overlay',false);call('init')");
            waitFor("activeTab().url.includes('utm_source')");
            js("$('mobile-tools').click()");
            assertEquals("true",js("Array.from($('modal-body').querySelectorAll('button')).some(b=>b.textContent.trim()==='Find in page')"));
            js("Array.from($('modal-body').querySelectorAll('button')).find(b=>b.textContent.trim()==='Find in page').click()");
            waitFor("!$('find-form').hidden");
            getInstrumentation().waitForIdleSync();
            js("$('find-text').value='Orchid';findMatch(false)");
            waitFor("$('find-count').textContent==='1 / 2'");
            js("findMatch(true)");
            waitFor("$('find-count').textContent==='2 / 2'");
            js("$('find-prev').click()");
            waitFor("$('find-count').textContent==='1 / 2'");
            js("$('find-close').click();reviewLink(true)");
            waitFor("$('modal-body').querySelector('p')?.textContent==='https://example.org/notes?chapter=2'");
            assertEquals("true", js("activeTab().url.includes('utm_source') && $('find-form').hidden"));
            js("closeModal();call('navigate','@tabs example.org')");
            waitFor("$('modal-title').textContent==='Tab Library' && $('modal-body').querySelectorAll('.bookmark-link').length===1");
            assertEquals("true",js("activeTab().url.includes('utm_source')"));
        } finally {
            getInstrumentation().runOnMainSync(activity::finish);
        }
    }
}

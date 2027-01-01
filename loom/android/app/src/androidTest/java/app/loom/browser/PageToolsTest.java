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
            waitFor("!$('home').hidden && $('home-engine-name').textContent.length>0");
            assertEquals("true",js("(()=>{const r=$('search-form').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight})()"));
            js("$('home-desk').click();$('focus-15').click();$('desk').click();$('session-toggle').click()");
            waitFor("deskTimer.status().paused && $('session-toggle').textContent==='Resume'");
            js("$('session-stop').click();closeModal()");
            waitFor("!deskTimer.status().active");
            js("$('home-tabs').click()");
            waitFor("$('modal-title').textContent==='Tab switcher' && document.querySelector('.main').inert");
            js("closeModal();$('mobile-tabs').click();$('tab-filter-toggle').click();$('tab-filter-input').value='no-match';$('tab-filter-input').dispatchEvent(new Event('input'))");
            waitFor("$('tab-filter-status').textContent==='0 of 1 tabs' && $('tabs').querySelectorAll('.tab').length===0");
            js("$('tab-filter-close').click();drawer(false)");
            waitFor("$('tab-filter').hidden && !document.querySelector('.main').inert && state.tabs.length===1");
            Object tab = field(activity,"active").get(activity);
            String url = "https://example.org/notes?utm_source=test&chapter=2";
            // Attach an offline page to the real WebView host. No server, clipboard or external app needed.
            CompletableFuture<Boolean> loaded = new CompletableFuture<>();
            getInstrumentation().runOnMainSync(() -> {
                try {
                    WebView page = new WebView(activity);
                    page.getSettings().setJavaScriptEnabled(true);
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
            js("evidenceDesk();$('evidence-query').value='Orchid';$('evidence-run').click()");
            waitFor("document.querySelector('.evidence-quote')?.textContent==='Orchid' && $('modal-body').innerText.includes('1 of 1 sources matched')");
            assertEquals("true",js("document.querySelector('.evidence-results textarea').value.includes('example.org/notes') && activeTab().url.includes('utm_source')"));
            js("closeModal()");
            assertEquals("true",js("document.querySelector('.evidence-results')===null && $('profile-switch').hidden"));
            js("peekTab(activeTab())");
            waitFor("document.querySelector('.peek-copy')?.textContent.includes('Orchid')");
            js("closeModal();buildBrief();$('brief-topic').value='Orchid';$('brief-read').click()");
            waitFor("document.querySelector('.desk-quote')?.textContent.includes('Orchid') && $('modal-body').innerText.includes('Nothing sent')");
            js("closeModal()");
            assertEquals("true",js("!document.querySelector('.desk-results') && activeTab().url.includes('utm_source')"));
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
            js("closeModal();migrationHome();$('modal-body').querySelector('textarea').value='https://example.org/book | Guide';Array.from($('modal-body').querySelectorAll('button')).find(b=>b.textContent.trim()==='Preview pasted links').click()");
            waitFor("$('modal-title').textContent==='Review import'");
            js("document.querySelector('#modal-body .secondary').click()");
            waitFor("$('modal-title').textContent==='Import complete' && state.bookmarks.some(b=>b.title==='Guide')");
            assertEquals("true",js("state.tabs.length===1 && activeTab().url.includes('utm_source')"));
            js("closeModal();organizeTabs(state.active);const inputs=$('modal-body').querySelectorAll('input');inputs[0].value='Flowers';inputs[1].value='Study';document.querySelector('#modal-body .secondary').click()");
            waitFor("activeTab().alias==='Flowers' && activeTab().group==='Study'");
            js("document.querySelector('.group-toggle').click()");
            waitFor("document.querySelectorAll('#tabs .tab').length===0");
            js("document.querySelector('.group-toggle').click();editNote(activeTab());document.querySelector('.note-editor').value='Garden detail';document.querySelector('#modal-body .secondary').click()");
            waitFor("$('modal-title').textContent==='Page notes' && $('modal-body').innerText.includes('Garden detail')");
            js("closeModal();call('navigate','@find Orchid')");
            waitFor("document.querySelector('.text-matches mark')?.textContent==='Orchid'");
            js("document.querySelector('.text-matches .bookmark-link').click()");
            waitFor("!$('find-form').hidden && $('find-count').textContent==='1 / 2'");
            js("closeFind();call('new')");
            waitFor("state.tabs.length===2 && !activeTab().url");
            js("showRecent();document.querySelector('.switch-results .bookmark-link').click()");
            waitFor("activeTab().alias==='Flowers'");
            js("jumpBack()");
            waitFor("!activeTab().url");
            js("reviewTabs('sleep');document.querySelector('.transfer-rows input').click();document.querySelector('#modal-body .secondary').click()");
            waitFor("state.tabs.some(t=>t.sleeping && t.alias==='Flowers') && $('modal-backdrop').hidden");
            assertNull(field(tab,"web").get(tab));
            js("call('closeTab',state.tabs.find(t=>t.sleeping).id)");
            waitFor("state.tabs.length===1 && closedTabs.length===1");
            js("call('navigate','@closed Flowers')");
            waitFor("document.querySelector('.switch-results .bookmark-link')?.textContent.includes('Flowers')");
            js("closeModal();newWorkflow();$('workflow-title').value='Study';$('workflow-steps').value='Read\\nReview';$('workflow-create').click()");
            waitFor("$('modal-title').textContent==='Task Desk' && $('modal-body').innerText.includes('0 / 2 completed')");
            js("document.querySelector('.workflow-step input').click()");
            waitFor("$('modal-body').innerText.includes('1 / 2 completed')");
            assertEquals("true",js("Workflows.open(localStorage,false).list()[0].steps[0].done"));
            js("closeModal();prompts();$('skill-search').value='Study guide';$('skill-search').dispatchEvent(new Event('input'))");
            waitFor("document.querySelectorAll('.prompt-row:not([hidden])').length===1");

        } finally {
            getInstrumentation().runOnMainSync(activity::finish);
        }
    }
}

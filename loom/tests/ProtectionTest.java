package app.loom.browser;

import java.io.FileInputStream;
import java.util.Collections;

public class ProtectionTest {
    public static void main(String[] args) throws Exception {
        Protection rules = new Protection(name -> new FileInputStream("shared/filters/" + name),
            Collections.singleton("doubleclick.net"));
        assert Navigation.destination("example.com?key=value").equals("https://example.com?key=value");
        assert Navigation.destination("localhost:8443/path").equals("https://localhost:8443/path");
        assert Navigation.destination("[::1]:4000").equals("https://[::1]:4000");
        assert Navigation.destination("example.org:99999").isEmpty();
        assert Navigation.destination("https://a:b@site.example").isEmpty();
        assert Navigation.destination("file:///private").isEmpty();
        assert Navigation.cleanLink("https://example.org/a?utm_source=m&ref=1%2B2&gclid=9#go").equals("https://example.org/a?ref=1%2B2#go");
        assert Navigation.cleanLink("https://example.org/?fbclid=1#part").equals("https://example.org/#part");
        assert Navigation.cleanLink("https://example.org/?sig=42&utm_source=s").endsWith("sig=42&utm_source=s");
        assert Navigation.cleanLink("https://example.org/?%73ig=42&utm_source=s").endsWith("utm_source=s");
        assert Navigation.cleanLink("https://user:pass@example.org/").isEmpty();
        assert Navigation.cleanLink("file:///private").isEmpty();
        assert Navigation.destination("test query").equals("https://duckduckgo.com/?q=test+query");
        String[][] searchCases = {
            {"duckduckgo","https://duckduckgo.com/?q="},
            {"google","https://www.google.com/search?q="},
            {"bing","https://www.bing.com/search?q="},
            {"brave","https://search.brave.com/search?q="},
            {"ecosia","https://www.ecosia.org/search?q="},
            {"startpage","https://www.startpage.com/sp/search?query="},
            {"yahoo","https://search.yahoo.com/search?p="}
        };
        for (String[] provider : searchCases) {
            assert Navigation.validSearchProvider(provider[0]);
            assert Navigation.destination("a & café", provider[0]).equals(provider[1]+"a+%26+caf%C3%A9");
            assert Navigation.destination("example.org:8443/path", provider[0]).equals("https://example.org:8443/path");
            assert Navigation.destination("https://example.org/a?q=literal", provider[0]).equals("https://example.org/a?q=literal");
            assert Navigation.destination("https://user:pass@example.org/", provider[0]).isEmpty();
            assert Navigation.destination("javascript:alert(1)", provider[0]).isEmpty();
        }
        for (String invalid : new String[]{null,"","web","substrate","https://example.org/?q=","GOOGLE"}) {
            assert !Navigation.validSearchProvider(invalid);
            assert Navigation.destination("search term", invalid).isEmpty();
        }
        assert Navigation.destination(null).isEmpty();
        assert rules.blocks("cdn.example.org", "/ads/banner.js", "news.example.com", "standard");
        assert !rules.blocks("cdn.example.org", "/ads/banner.js", "news.example.org", "standard");
        assert rules.size() > 90000;
        assert rules.key("a.shop.co.uk").equals("shop.co.uk");
        assert rules.key("a.user.github.io").equals("user.github.io");
        assert rules.key("a.b.c.ck").equals("b.c.ck");
        assert rules.key("www.city.kawasaki.jp").equals("city.kawasaki.jp");
        assert rules.key("127.0.0.1").equals("127.0.0.1");
        assert rules.blocks("sub.telemetry.001-studio.com", "/", "example.org", "standard");
        assert !rules.blocks("doubleclick.net", "/", "example.org", "off");
        assert !rules.blocks("doubleclick.net", "/", "sub.doubleclick.net", "standard");
        assert rules.blocks("doubleclick.net", "/", "sub.doubleclick.net", "aggressive");
        assert !rules.blocks("doubleclick.net.example.org", "/", "example.net", "standard");
        assert !rules.blocks("example.org", "/ads/banner.js", "example.org", "standard");
        assert rules.blocks("example.org", "/ads/banner.js", "example.org", "aggressive");
        assert !rules.blocks("example.org", "/news/ads-today", "example.org", "aggressive");
        for (String mode : new String[]{"standard", "aggressive"}) {
            for (String path : new String[]{"/api/stats/ads", "/pagead/ads", "/pagead/adview", "/pagead/paralleladview/"})
                assert rules.blocks("m.youtube.com", path, "www.youtube.com", mode) : path;
            for (String path : new String[]{"/watch", "/youtubei/v1/player", "/api/stats/playback", "/api/stats/ads-note"})
                assert !rules.blocks("www.youtube.com", path, "www.youtube.com", mode) : path;
            assert !rules.blocks("r1.example.googlevideo.com", "/videoplayback", "www.youtube.com", mode);
        }
        assert !rules.blocks("www.youtube.com", "/api/stats/ads", "www.youtube.com", "off");
        assert !rules.blocks("www.youtube.com", "/api/stats/ads", "", "standard");
        assert !rules.blocks("www.youtube.com", "/api/stats/ads", "youtube.com.example.org", "standard");
        assert !rules.blocks("youtube.com.example.org", "/api/stats/ads", "www.youtube.com", "standard");
        assert rules.css("standard", "www.youtube.com").contains("ytd-ad-slot-renderer");
        assert !rules.css("standard", "www.youtube.com.example.org").contains("ytd-ad-slot-renderer");
        assert rules.css("off", "www.youtube.com").isEmpty();
        assert rules.css("off").isEmpty();
        assert rules.css("aggressive").contains(".ad-slot");
        System.out.println("Android rule, suffix, mode and CSS tests passed");
    }
}

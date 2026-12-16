package app.loom.browser;

import java.io.FileInputStream;
import java.util.Collections;

public class ProtectionTest {
    public static void main(String[] args) throws Exception {
        Protection rules = new Protection(name -> new FileInputStream("shared/filters/" + name),
            Collections.singleton("doubleclick.net"));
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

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
        assert rules.css("off").isEmpty();
        assert rules.css("aggressive").contains(".ad-slot");
        System.out.println("Android rule, suffix, mode and CSS tests passed");
    }
}

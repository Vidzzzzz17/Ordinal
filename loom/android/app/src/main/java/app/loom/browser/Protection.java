package app.loom.browser;

import java.io.*;
import java.net.IDN;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.regex.Pattern;

final class Protection {
    interface Assets { InputStream open(String name) throws IOException; }
    private final Set<String> hosts = new HashSet<>(130000);
    private final Set<String> suffixes = new HashSet<>();
    private final Pattern paths, youtubeAdPaths;
    private final String standard, aggressive, youtubeCards;

    Protection(Assets assets, Collection<String> extra) throws IOException {
        hosts.addAll(extra);
        try (BufferedReader reader = reader(assets, "light.txt")) {
            for (String line; (line = reader.readLine()) != null;) {
                if (line.startsWith("||") && line.endsWith("^") && line.length() > 3)
                    hosts.add(line.substring(2, line.length()-1));
            }
        }
        try (BufferedReader reader = reader(assets, "public_suffix_list.dat")) {
            for (String line; (line = reader.readLine()) != null;) {
                if (line.isEmpty() || line.startsWith("//")) continue;
                String prefix = line.startsWith("!") ? "!" : line.startsWith("*.") ? "*." : "";
                try { suffixes.add(prefix + IDN.toASCII(line.substring(prefix.length()))); }
                catch (IllegalArgumentException unsupported) { suffixes.add(line); }
            }
        }
        standard = text(assets, "standard.css");
        aggressive = standard + text(assets, "aggressive.css");
        youtubeCards = text(assets, "youtube-cards.css");
        paths = Pattern.compile(text(assets, "paths.txt").trim(), Pattern.CASE_INSENSITIVE);
        youtubeAdPaths = Pattern.compile(text(assets, "youtube-ad-paths.txt").trim());
    }
    private static BufferedReader reader(Assets assets, String name) throws IOException {
        return new BufferedReader(new InputStreamReader(assets.open(name), StandardCharsets.UTF_8));
    }
    private static String text(Assets assets, String name) throws IOException {
        StringBuilder out = new StringBuilder();
        try (BufferedReader reader = reader(assets, name)) {
            for (String line; (line = reader.readLine()) != null;) out.append(line).append('\n');
        }
        return out.toString();
    }
    static String normalize(String host) {
        if (host == null) return "";
        host = host.toLowerCase(Locale.ROOT);
        while (host.endsWith(".")) host = host.substring(0, host.length()-1);
        return host;
    }
    String key(String host) {
        if (host.indexOf(':') >= 0 || host.matches("[0-9.]+")) return host;
        String parent = host, tail = host;
        while (tail.contains(".")) {
            String next = tail.substring(tail.indexOf('.')+1);
            if (suffixes.contains("!" + tail)) return tail;
            if (suffixes.contains(tail) || suffixes.contains("*." + next)) return parent;
            parent = tail;
            tail = next;
        }
        return parent;
    }
    private static boolean youtubeHost(String host) {
        return "youtube.com".equals(host) || "www.youtube.com".equals(host) || "m.youtube.com".equals(host);
    }
    boolean blocks(String host, String path, String site, String mode) {
        if ("off".equals(mode) || host.isEmpty()) return false;
        boolean strict = "aggressive".equals(mode);
        // Block only named ad endpoints during a top-level YouTube visit.
        if (path != null && youtubeHost(site) && youtubeHost(host) && youtubeAdPaths.matcher(path).matches())
            return true;
        if (path != null && paths.matcher(path).find() && (strict || (!site.isEmpty() && !key(host).equals(key(site))))) return true;
        for (String tail = host; ; tail = tail.substring(tail.indexOf('.')+1)) {
            if (hosts.contains(tail)) return strict || site.isEmpty() || !key(host).equals(key(site));
            if (!tail.contains(".")) return false;
        }
    }
    int size() { return hosts.size(); }
    String css(String mode, String site) {
        String base = css(mode);
        return base.isEmpty() || !youtubeHost(site) ? base : base + "\n" + youtubeCards;
    }
    String css(String mode) {
        return "off".equals(mode) ? "" : "aggressive".equals(mode) ? aggressive : standard;
    }
}

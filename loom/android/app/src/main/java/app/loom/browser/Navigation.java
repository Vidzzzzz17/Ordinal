package app.loom.browser;

import java.net.IDN;
import java.net.URI;
import java.net.URLEncoder;
import java.util.Locale;
import java.util.regex.Pattern;

final class Navigation {
    private static final Pattern ADDRESS = Pattern.compile(
        "(?i)(?:localhost|(?:[\\p{L}\\p{N}_-]+\\.)+[\\p{L}\\p{N}_-]+\\.?|\\[[a-f0-9:.]+\\])(?::\\d+)?");

    static String webURL(String text) {
        if (text.indexOf('\\') >= 0 || text.matches("(?s).*\\p{Cntrl}.*")) return "";
        try {
            URI uri = new URI(text.replace(" ", "%20"));
            String scheme = uri.getScheme().toLowerCase(Locale.ROOT);
            if (!scheme.equals("https") && !scheme.equals("http")) return "";
            String authority = uri.getRawAuthority();
            if (authority == null || authority.contains("@") || authority.contains("%")) return "";
            int colon = authority.lastIndexOf(':');
            String ascii = authority.startsWith("[") ? authority : colon < 0 ? IDN.toASCII(authority)
                : IDN.toASCII(authority.substring(0, colon)) + authority.substring(colon);
            String normalized = scheme + "://" + ascii + uri.getRawPath()
                + (uri.getRawQuery() == null ? "" : "?" + uri.getRawQuery())
                + (uri.getRawFragment() == null ? "" : "#" + uri.getRawFragment());
            URI checked = new URI(normalized).parseServerAuthority();
            if (checked.getHost() == null || checked.getPort() > 65535) return "";
            return checked.toASCIIString();
        } catch (Exception invalid) { return ""; }
    }

    // Keep query encoding, order and fragments. Never rebuild signed queries.
    static String cleanLink(String address) {
        String url = webURL(address);
        int fragment = url.indexOf('#');
        String base = fragment < 0 ? url : url.substring(0, fragment);
        int query = base.indexOf('?');
        if (query < 0) return url;
        java.util.List<String> kept = new java.util.ArrayList<>();
        for (String part : base.substring(query + 1).split("&", -1)) {
            String key = part.split("=", 2)[0].toLowerCase(Locale.ROOT);
            if (key.contains("%") || key.matches("sig|signature|token|code|state|access_token|x-amz-.+|x-goog-.+"))
                return url;
            if (!key.matches("utm_[a-z_]+|fbclid|gclid|dclid|msclkid|igshid|mc_cid|mc_eid|twclid|gbraid|wbraid|ttclid"))
                kept.add(part);
        }
        return base.substring(0, query) + (kept.isEmpty() ? "" : "?" + String.join("&", kept)) + url.substring(base.length());
    }

    static String destination(String input) {
        String text = input.trim();
        if (text.isEmpty()) return "";
        if (text.matches("(?is)^https?://.*")) return webURL(text);
        String authority = text.split("[/?#]", 2)[0];
        if (ADDRESS.matcher(authority).matches()) return webURL("https://" + text);
        if (text.matches("(?is)^(?:[a-z][a-z0-9+.-]*:|\\[[^\\]]*:|[^\\s/]+:[^\\s/]*@|[^\\s/]+\\.[^\\s/]+:|//).*")) return "";
        try { return "https://duckduckgo.com/?q=" + URLEncoder.encode(text, "UTF-8"); }
        catch (Exception invalid) { return ""; }
    }
}

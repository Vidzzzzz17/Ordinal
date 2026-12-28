package com.ordinal.browser

import android.app.DownloadManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.IntentFilter
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.net.Uri
import android.os.Bundle
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.Environment
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputMethodManager
import android.webkit.CookieManager
import android.webkit.DownloadListener
import android.webkit.SafeBrowsingResponse
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.content.pm.PackageInfoCompat
import org.json.JSONArray
import java.net.HttpURLConnection
import java.net.URL

private data class BrowserTab(val id: Int, var url: String, var title: String)
private data class OrdinalUpdate(val versionCode: Long, val versionName: String, val downloadUrl: String)

class MainActivity : AppCompatActivity() {
    private val ink = Color.rgb(36, 35, 38)
    private val paper = Color.rgb(244, 242, 237)
    private val accent = Color.rgb(121, 100, 140)
    private val muted = Color.rgb(125, 120, 128)
    private lateinit var root: LinearLayout
    private lateinit var address: EditText
    private lateinit var browserArea: LinearLayout
    private lateinit var tabStrip: LinearLayout
    private val tabs = mutableListOf<BrowserTab>()
    private val views = mutableMapOf<Int, WebView>()
    private var activeId = 0
    private var nextId = 1

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = ink
        window.navigationBarColor = ink
        window.decorView.systemUiVisibility = 0
        ContextCompat.registerReceiver(this, updateDownloadReceiver, IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE), ContextCompat.RECEIVER_NOT_EXPORTED)
        buildShell()
        addTab("https://www.google.com")
        mainHandler.postDelayed({ checkForUpdates(silent = true) }, 2500)
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                val web = views[activeId]
                if (web?.canGoBack() == true) web.goBack() else if (tabs.size > 1) closeTab(activeId) else finish()
            }
        })
    }

    private fun buildShell() {
        root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(paper)
            setPadding(dp(12), dp(8), dp(12), dp(8))
        }
        val brandRow = LinearLayout(this).apply {
            gravity = Gravity.CENTER_VERTICAL
            orientation = LinearLayout.HORIZONTAL
        }
        val brand = label("ordinal", 17f, ink, true).apply {
            letterSpacing = .16f
            setPadding(dp(3), dp(4), dp(12), dp(8))
        }
        brandRow.addView(brand, LinearLayout.LayoutParams(0, dp(42), 1f))
        brandRow.addView(smallButton("Updates") { checkForUpdates() })
        brandRow.addView(smallButton("Clear data") { clearBrowsingData() })
        root.addView(brandRow)

        val addressRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setBackgroundColor(Color.WHITE)
            background = rounded(Color.WHITE, 14)
            setPadding(dp(10), 0, dp(6), 0)
        }
        address = EditText(this).apply {
            textSize = 14f
            setSingleLine(true)
            setTextColor(ink)
            setHintTextColor(muted)
            hint = "Search or enter address"
            setBackgroundColor(Color.TRANSPARENT)
            imeOptions = EditorInfo.IME_ACTION_GO
            inputType = android.text.InputType.TYPE_CLASS_TEXT or android.text.InputType.TYPE_TEXT_VARIATION_URI
            setOnEditorActionListener { _, action, event ->
                if (action == EditorInfo.IME_ACTION_GO || event?.keyCode == KeyEvent.KEYCODE_ENTER) {
                    navigate(text.toString()); clearFocus()
                    (getSystemService(INPUT_METHOD_SERVICE) as InputMethodManager).hideSoftInputFromWindow(windowToken, 0)
                    true
                } else false
            }
        }
        addressRow.addView(address, LinearLayout.LayoutParams(0, dp(48), 1f))
        addressRow.addView(smallButton("Go") { navigate(address.text.toString()) })
        root.addView(addressRow)

        val controls = LinearLayout(this).apply {
            gravity = Gravity.CENTER_VERTICAL
            setPadding(0, dp(8), 0, dp(8))
        }
        val actions: List<Pair<String, () -> Unit>> = listOf(
            "‹" to { goBack() },
            "›" to { views[activeId]?.goForward(); Unit },
            "↻" to { views[activeId]?.reload(); Unit },
            "☆" to { toggleBookmark() },
            "+" to { addTab("https://www.google.com") },
            "Tabs" to { showTabs() }
        )
        actions.forEach { (text, action) ->
            controls.addView(smallButton(text, action), LinearLayout.LayoutParams(0, dp(38), 1f).apply { marginEnd = dp(5) })
        }
        root.addView(controls)

        tabStrip = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; setPadding(0, 0, 0, dp(6)) }
        root.addView(tabStrip)
        browserArea = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setBackgroundColor(Color.WHITE) }
        root.addView(browserArea, LinearLayout.LayoutParams(-1, 0, 1f))
        val bottom = label("Ordinal  ·  A little more room to think", 10f, muted, false).apply {
            gravity = Gravity.CENTER
            setPadding(0, dp(8), 0, dp(2))
        }
        root.addView(bottom)
        setContentView(root)
    }


    private var pendingUpdate: OrdinalUpdate? = null
    private var activeUpdateDownloadId = -1L
    private val mainHandler = Handler(Looper.getMainLooper())
    private val updateDownloadReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            if (intent?.action != DownloadManager.ACTION_DOWNLOAD_COMPLETE) return
            val id = intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1L)
            if (id != activeUpdateDownloadId) return
            val manager = getSystemService(DOWNLOAD_SERVICE) as DownloadManager
            manager.query(DownloadManager.Query().setFilterById(id)).use { cursor ->
                if (!cursor.moveToFirst() || cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS)) != DownloadManager.STATUS_SUCCESSFUL) {
                    Toast.makeText(this@MainActivity, "Ordinal update download failed", Toast.LENGTH_LONG).show()
                    return
                }
            }
            val apk = manager.getUriForDownloadedFile(id) ?: return
            val install = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(apk, "application/vnd.android.package-archive")
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            try { startActivity(install) } catch (_: Exception) {
                Toast.makeText(this@MainActivity, "Android could not open the installer", Toast.LENGTH_LONG).show()
            }
        }
    }

    private fun checkForUpdates(silent: Boolean = false) {
        if (!silent) Toast.makeText(this, "Checking for Ordinal updates…", Toast.LENGTH_SHORT).show()
        Thread {
            var found: OrdinalUpdate? = null
            var error: String? = null
            try {
                val connection = URL("https://api.github.com/repos/Vidzzzzz17/Ordinal/releases?per_page=30").openConnection() as HttpURLConnection
                connection.connectTimeout = 10000
                connection.readTimeout = 15000
                connection.setRequestProperty("Accept", "application/vnd.github+json")
                connection.setRequestProperty("User-Agent", "Ordinal-Android-Updater")
                try {
                    if (connection.responseCode != 200) throw IllegalStateException("Update service HTTP " + connection.responseCode)
                    val releases = JSONArray(connection.inputStream.bufferedReader().use { it.readText() })
                    val current = PackageInfoCompat.getLongVersionCode(packageManager.getPackageInfo(packageName, 0))
                    for (i in 0 until releases.length()) {
                        val release = releases.getJSONObject(i)
                        if (release.optBoolean("draft", false)) continue
                        val tag = release.optString("tag_name")
                        val code = Regex("^android-preview-([0-9]+)$").matchEntire(tag)?.groupValues?.get(1)?.toLongOrNull() ?: continue
                        val assets = release.optJSONArray("assets") ?: continue
                        for (a in 0 until assets.length()) {
                            val asset = assets.getJSONObject(a)
                            if (asset.optString("name") != "Ordinal-Android.apk") continue
                            val url = asset.optString("browser_download_url")
                            val host = Uri.parse(url).host
                            if (!url.startsWith("https://") || host !in setOf("github.com", "objects.githubusercontent.com", "release-assets.githubusercontent.com")) continue
                            if (code > current && (found == null || code > found!!.versionCode)) found = OrdinalUpdate(code, tag, url)
                        }
                    }
                } finally { connection.disconnect() }
            } catch (e: Exception) { error = e.message ?: "Update check failed" }
            mainHandler.post {
                val update = found
                if (update == null) {
                    if (!silent) Toast.makeText(this, error ?: "Ordinal is up to date", Toast.LENGTH_LONG).show()
                } else {
                    androidx.appcompat.app.AlertDialog.Builder(this)
                        .setTitle("Ordinal " + update.versionName + " is available")
                        .setMessage("Download this update? Android will ask you to confirm installation.")
                        .setNegativeButton("Later", null)
                        .setPositiveButton("Download and install") { _, _ -> startUpdateDownload(update) }
                        .show()
                }
            }
        }.start()
    }

    private fun startUpdateDownload(update: OrdinalUpdate) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !packageManager.canRequestPackageInstalls()) {
            pendingUpdate = update
            Toast.makeText(this, "Allow Ordinal to install updates, then return", Toast.LENGTH_LONG).show()
            startActivity(Intent(android.provider.Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + packageName)))
            return
        }
        enqueueUpdate(update)
    }

    private fun enqueueUpdate(update: OrdinalUpdate) {
        try {
            val request = DownloadManager.Request(Uri.parse(update.downloadUrl))
                .setTitle("Ordinal " + update.versionName)
                .setDescription("Downloading Ordinal update")
                .setMimeType("application/vnd.android.package-archive")
                .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                .setDestinationInExternalFilesDir(this, Environment.DIRECTORY_DOWNLOADS, "Ordinal-" + update.versionCode + ".apk")
            activeUpdateDownloadId = (getSystemService(DOWNLOAD_SERVICE) as DownloadManager).enqueue(request)
            pendingUpdate = null
            Toast.makeText(this, "Update downloading. Installer opens when complete.", Toast.LENGTH_LONG).show()
        } catch (_: Exception) {
            Toast.makeText(this, "Could not download the update", Toast.LENGTH_LONG).show()
        }
    }

    override fun onResume() {
        super.onResume()
        val update = pendingUpdate ?: return
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O || packageManager.canRequestPackageInstalls()) enqueueUpdate(update)
        else pendingUpdate = null
    }

    private fun addTab(url: String) {
        val id = nextId++
        val web = WebView(this)
        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            loadsImagesAutomatically = true
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            javaScriptCanOpenWindowsAutomatically = false
            setSupportMultipleWindows(false)
            allowFileAccess = false
            allowContentAccess = false
            safeBrowsingEnabled = true
            cacheMode = WebSettings.LOAD_DEFAULT
        }
        web.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val scheme = request.url.scheme ?: return true
                if (scheme == "http" || scheme == "https") return false
                return try { startActivity(Intent(Intent.ACTION_VIEW, request.url)); true } catch (_: Exception) { true }
            }
            override fun onPageFinished(view: WebView, url: String) {
                val tab = tabs.find { it.id == id } ?: return
                tab.url = url
                tab.title = view.title ?: url
                if (activeId == id) address.setText(url)
                refreshTabs()
            }
        }
        web.webChromeClient = object : WebChromeClient() {
            override fun onReceivedTitle(view: WebView, title: String?) {
                tabs.find { it.id == id }?.title = title ?: "New tab"
                refreshTabs()
            }
        }
        web.setDownloadListener(DownloadListener { downloadUrl, userAgent, contentDisposition, mimeType, _ ->
            try {
                val request = DownloadManager.Request(Uri.parse(downloadUrl))
                    .setMimeType(mimeType)
                    .addRequestHeader("User-Agent", userAgent)
                    .setTitle(android.webkit.URLUtil.guessFileName(downloadUrl, contentDisposition, mimeType))
                    .setDescription("Downloading with Ordinal")
                    .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                    .setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, android.webkit.URLUtil.guessFileName(downloadUrl, contentDisposition, mimeType))
                (getSystemService(DOWNLOAD_SERVICE) as DownloadManager).enqueue(request)
                Toast.makeText(this, "Download started", Toast.LENGTH_SHORT).show()
            } catch (_: Exception) { Toast.makeText(this, "Could not start download", Toast.LENGTH_SHORT).show() }
        })
        tabs.add(BrowserTab(id, url, "New tab"))
        views[id] = web
        activeId = id
        browserArea.removeAllViews()
        browserArea.addView(web, LinearLayout.LayoutParams(-1, -1))
        web.loadUrl(url)
        refreshTabs()
        address.setText(url)
    }

    private fun navigate(input: String) {
        val value = input.trim()
        if (value.isEmpty()) return
        val target = when {
            value.matches(Regex("^[a-zA-Z][a-zA-Z0-9+.-]*://.*")) -> value
            value.contains(".") && !value.contains(" ") -> "https://$value"
            else -> "https://www.google.com/search?q=" + Uri.encode(value)
        }
        views[activeId]?.loadUrl(target)
    }

    private fun goBack() {
        val web = views[activeId] ?: return
        if (web.canGoBack()) web.goBack()
    }

    private fun toggleBookmark() {
        val url = views[activeId]?.url ?: return
        val prefs = getSharedPreferences("ordinal-bookmarks", MODE_PRIVATE)
        val saved = prefs.getStringSet("urls", emptySet())?.toMutableSet() ?: mutableSetOf()
        if (saved.contains(url)) { saved.remove(url); Toast.makeText(this, "Bookmark removed", Toast.LENGTH_SHORT).show() }
        else { saved.add(url); Toast.makeText(this, "Bookmark saved", Toast.LENGTH_SHORT).show() }
        prefs.edit().putStringSet("urls", saved).apply()
    }

    private fun clearBrowsingData() {
        CookieManager.getInstance().removeAllCookies {
            CookieManager.getInstance().flush()
        }
        views.values.forEach { it.clearCache(true); it.clearHistory(); it.clearFormData() }
        android.webkit.WebStorage.getInstance().deleteAllData()
        Toast.makeText(this, "Cookies, site data and cache cleared. Bookmarks are kept.", Toast.LENGTH_LONG).show()
    }

    private fun showTabs() {
        val names = tabs.map { it.title.ifBlank { it.url } }.toTypedArray()
        androidx.appcompat.app.AlertDialog.Builder(this)
            .setTitle("Your tabs")
            .setItems(names) { _, which -> switchTab(tabs[which].id) }
            .setNegativeButton("Close active tab") { _, _ -> closeTab(activeId) }
            .setPositiveButton("Done", null)
            .show()
    }

    private fun switchTab(id: Int) {
        activeId = id
        browserArea.removeAllViews()
        views[id]?.let { browserArea.addView(it, LinearLayout.LayoutParams(-1, -1)); address.setText(it.url ?: "") }
        refreshTabs()
    }

    private fun closeTab(id: Int) {
        val tab = tabs.find { it.id == id } ?: return
        views.remove(id)?.let { browserArea.removeView(it); it.stopLoading(); it.destroy() }
        tabs.remove(tab)
        if (tabs.isEmpty()) { addTab("https://www.google.com"); return }
        switchTab(tabs.last().id)
    }

    private fun refreshTabs() {
        tabStrip.removeAllViews()
        tabs.takeLast(4).forEach { tab ->
            val active = tab.id == activeId
            val chip = TextView(this).apply {
                text = (tab.title.ifBlank { "New tab" }).take(13)
                textSize = 11f
                setTextColor(if (active) Color.WHITE else ink)
                setPadding(dp(10), dp(7), dp(10), dp(7))
                background = rounded(if (active) accent else Color.WHITE, 10)
                setOnClickListener { switchTab(tab.id) }
            }
            tabStrip.addView(chip, LinearLayout.LayoutParams(0, dp(34), 1f).apply { marginEnd = dp(5) })
        }
    }

    private fun smallButton(text: String, action: () -> Unit): TextView =
        TextView(this).apply {
            this.text = text
            textSize = 13f
            gravity = Gravity.CENTER
            setTextColor(ink)
            background = rounded(Color.WHITE, 10)
            setOnClickListener { action() }
            isFocusable = true
        }

    private fun label(text: String, size: Float, color: Int, bold: Boolean) =
        TextView(this).apply {
            this.text = text
            textSize = size
            setTextColor(color)
            typeface = if (bold) Typeface.create("sans-serif-medium", Typeface.NORMAL) else Typeface.create("sans-serif", Typeface.NORMAL)
        }

    private fun rounded(color: Int, radius: Int) = android.graphics.drawable.GradientDrawable().apply {
        setColor(color); cornerRadius = dp(radius).toFloat()
    }

    private fun dp(value: Int) = (value * resources.displayMetrics.density).toInt()

    override fun onDestroy() {
        views.values.forEach { it.stopLoading(); it.destroy() }
        views.clear()
        try { unregisterReceiver(updateDownloadReceiver) } catch (_: IllegalArgumentException) { }
        super.onDestroy()
    }
}

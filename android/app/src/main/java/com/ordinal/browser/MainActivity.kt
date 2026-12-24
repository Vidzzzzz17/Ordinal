package com.ordinal.browser

import android.app.DownloadManager
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.net.Uri
import android.os.Bundle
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

private data class BrowserTab(val id: Int, var url: String, var title: String, val private: Boolean)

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
    private var privateMode = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = ink
        window.navigationBarColor = ink
        window.decorView.systemUiVisibility = 0
        buildShell()
        addTab("https://www.google.com", false)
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
        val brand = label("ordinal", 17f, paper, true).apply {
            letterSpacing = .16f
            setPadding(dp(3), dp(4), dp(12), dp(8))
        }
        brandRow.addView(brand, LinearLayout.LayoutParams(0, dp(42), 1f))
        val privateButton = smallButton("Private") { togglePrivate() }
        brandRow.addView(privateButton)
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
            singleLine = true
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
        listOf("‹" to { goBack() }, "›" to { views[activeId]?.goForward() }, "↻" to { views[activeId]?.reload() },
            "☆" to { toggleBookmark() }, "+" to { addTab("https://www.google.com", privateMode) },
            "Tabs" to { showTabs() }).forEach { (text, action) ->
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

    private fun addTab(url: String, isPrivate: Boolean) {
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
            cacheMode = if (isPrivate) WebSettings.LOAD_NO_CACHE else WebSettings.LOAD_DEFAULT
        }
        if (isPrivate) {
            CookieManager.getInstance().removeAllCookies(null)
            CookieManager.getInstance().flush()
            web.clearCache(true)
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
        tabs.add(BrowserTab(id, url, "New tab", isPrivate))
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

    private fun togglePrivate() {
        privateMode = !privateMode
        if (privateMode) addTab("https://www.google.com", true)
        else addTab("https://www.google.com", false)
        Toast.makeText(this, if (privateMode) "Private tab opened" else "Regular tab opened", Toast.LENGTH_SHORT).show()
    }

    private fun showTabs() {
        val names = tabs.map { (if (it.private) "Private · " else "") + (it.title.ifBlank { it.url }) }.toTypedArray()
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
        if (tab.private && tabs.none { it.private }) {
            CookieManager.getInstance().removeAllCookies(null)
            CookieManager.getInstance().flush()
            Toast.makeText(this, "Private browsing data cleared", Toast.LENGTH_SHORT).show()
        }
        if (tabs.isEmpty()) { addTab("https://www.google.com", false); return }
        switchTab(tabs.last().id)
    }

    private fun refreshTabs() {
        tabStrip.removeAllViews()
        tabs.takeLast(4).forEach { tab ->
            val active = tab.id == activeId
            val chip = TextView(this).apply {
                text = (if (tab.private) "◉ " else "") + (tab.title.ifBlank { "New tab" }).take(13)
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
        super.onDestroy()
    }
}

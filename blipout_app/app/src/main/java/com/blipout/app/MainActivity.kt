package com.blipout.app

import android.Manifest
import android.annotation.SuppressLint
import android.app.DownloadManager
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.MediaStore
import android.view.View
import android.view.Window
import android.webkit.ConsoleMessage
import android.webkit.CookieManager
import android.webkit.GeolocationPermissions
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.URLUtil
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.ProgressBar
import android.widget.RelativeLayout
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import com.google.firebase.messaging.FirebaseMessaging
import java.io.File

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private lateinit var progressBar: ProgressBar
    private var filePathCallback: ValueCallback<Array<Uri>>? = null
    private lateinit var tempImageUri: Uri
    private var pendingGeolocationOrigin: String? = null
    private var pendingGeolocationCallback: GeolocationPermissions.Callback? = null
    private var pendingWebPermissionRequest: PermissionRequest? = null
    private var pendingFileChooserAfterCameraPermission = false

    companion object {
        const val APP_URL = "https://www.blipout.com"
        const val EXTRA_OPEN_URL = "com.blipout.app.OPEN_URL"

        private val INTERNAL_HOSTS = setOf("www.blipout.com", "blipout.com")

        fun isInternalHttpUrl(uri: Uri): Boolean {
            val scheme = uri.scheme?.lowercase()
            val host = uri.host?.lowercase()
            return scheme in setOf("http", "https") && host in INTERNAL_HOSTS
        }

        fun resolveTrustedBlipOutUrl(value: String?): String {
            val trimmed = value?.trim().orEmpty()
            if (trimmed.isBlank()) return APP_URL

            if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
                return APP_URL + trimmed
            }

            val uri = runCatching { Uri.parse(trimmed) }.getOrNull() ?: return APP_URL
            return if (isInternalHttpUrl(uri)) uri.toString() else APP_URL
        }
    }

    private val fileChooserLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val uris: Array<Uri>? = if (result.resultCode == RESULT_OK) {
            result.data?.data?.let { arrayOf(it) } ?: run {
                if (::tempImageUri.isInitialized) arrayOf(tempImageUri) else null
            }
        } else {
            null
        }
        filePathCallback?.onReceiveValue(uris)
        filePathCallback = null
    }

    private val permissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { results ->
        resolvePendingGeolocation(results)
        resolvePendingWebPermission(results)
        resolvePendingFileChooser(results)
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        configureEdgeToEdge(window)

        val root = RelativeLayout(this)

        webView = WebView(this).apply {
            id = View.generateViewId()
        }

        progressBar = ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal).apply {
            id = View.generateViewId()
            max = 100
            isIndeterminate = false
            progressTintList = android.content.res.ColorStateList.valueOf(
                android.graphics.Color.parseColor("#6C5CE7")
            )
        }

        root.addView(
            webView,
            RelativeLayout.LayoutParams(
                RelativeLayout.LayoutParams.MATCH_PARENT,
                RelativeLayout.LayoutParams.MATCH_PARENT
            )
        )
        root.addView(
            progressBar,
            RelativeLayout.LayoutParams(
                RelativeLayout.LayoutParams.MATCH_PARENT,
                12
            ).also { it.addRule(RelativeLayout.ALIGN_PARENT_TOP) }
        )
        ViewCompat.setOnApplyWindowInsetsListener(root) { view, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars())
            view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            insets
        }

        setContentView(root)
        BlipOutMessagingService.ensureNotificationChannel(this)
        setupWebView()
        setupBackHandler()
        requestInitialPermissions()
        refreshFcmToken()

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState)
        } else {
            webView.loadUrl(resolveLaunchUrl(intent))
        }
    }

    private fun configureEdgeToEdge(window: Window) {
        WindowCompat.setDecorFitsSystemWindows(window, false)
        WindowInsetsControllerCompat(window, window.decorView).apply {
            isAppearanceLightStatusBars = false
            isAppearanceLightNavigationBars = false
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        webView.loadUrl(resolveLaunchUrl(intent))
    }

    @SuppressLint("SetJavaScriptEnabled")
    @Suppress("DEPRECATION")
    private fun setupWebView() {
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            allowFileAccess = false
            allowContentAccess = true
            allowFileAccessFromFileURLs = false
            allowUniversalAccessFromFileURLs = false
            mediaPlaybackRequiresUserGesture = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            setSupportZoom(true)
            builtInZoomControls = true
            displayZoomControls = false
            useWideViewPort = true
            loadWithOverviewMode = true
            cacheMode = WebSettings.LOAD_DEFAULT
            userAgentString = "$userAgentString BlipOutApp/1.0"
        }

        CookieManager.getInstance().setAcceptCookie(true)
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true)
        webView.addJavascriptInterface(NativeBridge(), "BlipOutNative")

        webView.setDownloadListener { url, userAgent, contentDisposition, mimeType, _ ->
            startDownload(url, userAgent, contentDisposition, mimeType)
        }

        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(
                view: WebView?,
                request: WebResourceRequest?
            ): Boolean {
                val uri = request?.url ?: return false
                return handleNavigation(uri)
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                progressBar.visibility = View.GONE
                CookieManager.getInstance().flush()
                refreshFcmToken()
            }

            override fun onReceivedError(
                view: WebView?,
                request: WebResourceRequest?,
                error: WebResourceError?
            ) {
                if (request?.isForMainFrame != true) return
                progressBar.visibility = View.GONE
                view?.loadDataWithBaseURL(
                    null,
                    """
                    <!DOCTYPE html>
                    <html>
                    <head>
                      <meta name="viewport" content="width=device-width,initial-scale=1">
                      <style>
                        * { box-sizing: border-box; margin: 0; padding: 0; }
                        body {
                          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
                          background: #f5f6fa;
                          color: #1e1633;
                          display: flex;
                          flex-direction: column;
                          align-items: center;
                          justify-content: center;
                          min-height: 100vh;
                          padding: 32px;
                          text-align: center;
                        }
                        .logo { font-size: 28px; font-weight: 700; color: #6c5ce7; margin-bottom: 24px; }
                        h2 { font-size: 22px; font-weight: 600; margin-bottom: 12px; }
                        p { color: #6f7291; font-size: 15px; margin-bottom: 32px; line-height: 1.6; }
                        button {
                          background: #6c5ce7;
                          color: #fff;
                          border: none;
                          padding: 16px 40px;
                          border-radius: 999px;
                          font-size: 16px;
                          font-weight: 600;
                          cursor: pointer;
                        }
                      </style>
                    </head>
                    <body>
                      <div class="logo">BlipOut</div>
                      <h2>No connection</h2>
                      <p>Check your internet and try again.</p>
                      <button onclick="window.location.href='$APP_URL'">Retry</button>
                    </body>
                    </html>
                    """.trimIndent(),
                    "text/html",
                    "UTF-8",
                    null
                )
            }
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onConsoleMessage(consoleMessage: ConsoleMessage?): Boolean {
                return BuildConfig.DEBUG && super.onConsoleMessage(consoleMessage)
            }

            override fun onProgressChanged(view: WebView?, newProgress: Int) {
                progressBar.progress = newProgress
                progressBar.visibility = if (newProgress < 100) View.VISIBLE else View.GONE
            }

            override fun onPermissionRequest(request: PermissionRequest?) {
                request ?: return
                runOnUiThread {
                    handleWebPermissionRequest(request)
                }
            }

            override fun onGeolocationPermissionsShowPrompt(
                origin: String?,
                callback: GeolocationPermissions.Callback?
            ) {
                if (origin == null || callback == null || !isTrustedOrigin(origin)) {
                    callback?.invoke(origin, false, false)
                    return
                }

                if (hasFineLocationPermission()) {
                    callback.invoke(origin, true, false)
                    return
                }

                pendingGeolocationOrigin = origin
                pendingGeolocationCallback = callback
                permissionLauncher.launch(
                    arrayOf(
                        Manifest.permission.ACCESS_FINE_LOCATION,
                        Manifest.permission.ACCESS_COARSE_LOCATION
                    )
                )
            }

            override fun onShowFileChooser(
                webView: WebView?,
                callback: ValueCallback<Array<Uri>>?,
                params: FileChooserParams?
            ): Boolean {
                filePathCallback?.onReceiveValue(null)
                filePathCallback = callback

                if (!hasPermission(Manifest.permission.CAMERA)) {
                    pendingFileChooserAfterCameraPermission = true
                    permissionLauncher.launch(arrayOf(Manifest.permission.CAMERA))
                    return true
                }

                launchFileChooser(includeCamera = true)
                return true
            }
        }
    }

    private fun launchFileChooser(includeCamera: Boolean) {
        val photoFile = try {
            File.createTempFile("BLIPOUT_PHOTO_", ".jpg", cacheDir)
        } catch (e: Exception) {
            filePathCallback?.onReceiveValue(null)
            filePathCallback = null
            return
        }

        tempImageUri = FileProvider.getUriForFile(
            this@MainActivity,
            "${packageName}.provider",
            photoFile
        )

        val cameraIntent = Intent(MediaStore.ACTION_IMAGE_CAPTURE).apply {
            putExtra(MediaStore.EXTRA_OUTPUT, tempImageUri)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
        }
        val galleryIntent = Intent(Intent.ACTION_GET_CONTENT).apply {
            type = "image/*"
            addCategory(Intent.CATEGORY_OPENABLE)
        }
        val chooser = Intent.createChooser(galleryIntent, "Select or take a photo").apply {
            val initialIntents = buildList {
                if (includeCamera && cameraIntent.resolveActivity(packageManager) != null) {
                    add(cameraIntent)
                }
            }
            if (initialIntents.isNotEmpty()) {
                putExtra(Intent.EXTRA_INITIAL_INTENTS, initialIntents.toTypedArray())
            }
            putExtra(Intent.EXTRA_MIME_TYPES, arrayOf("image/jpeg", "image/png", "image/webp"))
        }
        try {
            fileChooserLauncher.launch(chooser)
        } catch (e: ActivityNotFoundException) {
            filePathCallback?.onReceiveValue(null)
            filePathCallback = null
        }
    }

    private fun resolveLaunchUrl(intent: Intent?): String {
        val fromNotification = resolveTrustedBlipOutUrl(intent?.getStringExtra(EXTRA_OPEN_URL))
        if (fromNotification != APP_URL) return fromNotification

        val fromFcmPayload = resolveTrustedBlipOutUrl(intent?.extras?.getString("url"))
        if (fromFcmPayload != APP_URL) return fromFcmPayload

        val fromAppLink = intent?.data
        if (fromAppLink != null && isInternalHttpUrl(fromAppLink)) {
            return fromAppLink.toString()
        }

        return APP_URL
    }

    private fun handleNavigation(uri: Uri): Boolean {
        if (isInternalHttpUrl(uri)) return false

        val scheme = uri.scheme?.lowercase()
        if (scheme in setOf("http", "https", "tel", "mailto", "sms", "geo", "upi", "market")) {
            openExternal(uri)
            return true
        }

        if (scheme != null && scheme != "about" && scheme != "data" && scheme != "blob") {
            openExternal(uri)
            return true
        }

        return false
    }

    private fun isTrustedOrigin(origin: String): Boolean =
        runCatching { isInternalHttpUrl(Uri.parse(origin)) }.getOrDefault(false)

    private fun openExternal(uri: Uri) {
        val intent = Intent(Intent.ACTION_VIEW, uri).apply {
            addCategory(Intent.CATEGORY_BROWSABLE)
        }

        try {
            startActivity(intent)
        } catch (e: ActivityNotFoundException) {
            if (uri.scheme == "intent") {
                runCatching {
                    val parsed = Intent.parseUri(uri.toString(), Intent.URI_INTENT_SCHEME)
                    val fallbackUrl = parsed.getStringExtra("browser_fallback_url")
                    if (fallbackUrl != null) {
                        startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(fallbackUrl)))
                    }
                }
            }
        }
    }

    private fun startDownload(
        url: String,
        userAgent: String,
        contentDisposition: String,
        mimeType: String
    ) {
        val uri = Uri.parse(url)
        if (!isInternalHttpUrl(uri)) {
            openExternal(uri)
            return
        }

        val fileName = URLUtil.guessFileName(url, contentDisposition, mimeType)
        val request = DownloadManager.Request(uri).apply {
            setMimeType(mimeType)
            addRequestHeader("User-Agent", userAgent)
            addRequestHeader("Cookie", CookieManager.getInstance().getCookie(url).orEmpty())
            setTitle(fileName)
            setDescription("Downloading from BlipOut")
            setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
            setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, fileName)
        }

        val downloadManager = getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
        downloadManager.enqueue(request)
    }

    private fun setupBackHandler() {
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (webView.canGoBack()) {
                    webView.goBack()
                } else {
                    finish()
                }
            }
        })
    }

    private fun requestInitialPermissions() {
        val toRequest = buildList {
            if (
                Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
                !hasPermission(Manifest.permission.POST_NOTIFICATIONS)
            ) {
                add(Manifest.permission.POST_NOTIFICATIONS)
            }
        }
        if (toRequest.isNotEmpty()) {
            permissionLauncher.launch(toRequest.toTypedArray())
        }
    }

    private fun hasPermission(permission: String): Boolean =
        ContextCompat.checkSelfPermission(this, permission) == PackageManager.PERMISSION_GRANTED

    private fun hasFineLocationPermission(): Boolean =
        hasPermission(Manifest.permission.ACCESS_FINE_LOCATION)

    private fun handleWebPermissionRequest(request: PermissionRequest) {
        val origin = request.origin?.toString()
        if (origin == null || !isTrustedOrigin(origin)) {
            request.deny()
            return
        }

        val supportedResources = request.resources.filter { resource ->
            resource == PermissionRequest.RESOURCE_VIDEO_CAPTURE
        }.toTypedArray()

        if (supportedResources.isEmpty()) {
            request.deny()
            return
        }

        val neededPermissions = supportedResources.mapNotNull { resource ->
            when (resource) {
                PermissionRequest.RESOURCE_VIDEO_CAPTURE -> Manifest.permission.CAMERA
                else -> null
            }
        }.filterNot(::hasPermission).distinct()

        if (neededPermissions.isEmpty()) {
            request.grant(supportedResources)
            return
        }

        pendingWebPermissionRequest?.deny()
        pendingWebPermissionRequest = request
        permissionLauncher.launch(neededPermissions.toTypedArray())
    }

    private fun resolvePendingGeolocation(results: Map<String, Boolean>) {
        val callback = pendingGeolocationCallback ?: return
        val origin = pendingGeolocationOrigin
        val granted = results[Manifest.permission.ACCESS_FINE_LOCATION] == true ||
            results[Manifest.permission.ACCESS_COARSE_LOCATION] == true ||
            hasFineLocationPermission()

        callback.invoke(origin, granted, false)
        pendingGeolocationOrigin = null
        pendingGeolocationCallback = null
    }

    private fun resolvePendingWebPermission(results: Map<String, Boolean>) {
        val request = pendingWebPermissionRequest ?: return
        val supportedResources = request.resources.filter { resource ->
            resource == PermissionRequest.RESOURCE_VIDEO_CAPTURE
        }.toTypedArray()
        val granted = supportedResources.isNotEmpty() && supportedResources.all { resource ->
            when (resource) {
                PermissionRequest.RESOURCE_VIDEO_CAPTURE ->
                    results[Manifest.permission.CAMERA] == true || hasPermission(Manifest.permission.CAMERA)
                else -> true
            }
        }

        if (granted) {
            request.grant(supportedResources)
        } else {
            request.deny()
        }
        pendingWebPermissionRequest = null
    }

    private fun resolvePendingFileChooser(results: Map<String, Boolean>) {
        if (!pendingFileChooserAfterCameraPermission) return

        pendingFileChooserAfterCameraPermission = false
        launchFileChooser(
            includeCamera = results[Manifest.permission.CAMERA] == true ||
                hasPermission(Manifest.permission.CAMERA)
        )
    }

    private fun refreshFcmToken() {
        FirebaseMessaging.getInstance().token.addOnSuccessListener { token ->
            BlipOutMessagingService.saveToken(this, token)
            webView.evaluateJavascript(
                """
                window.dispatchEvent(new CustomEvent('blipout:fcm-token', {
                  detail: { token: ${jsString(token)} }
                }));
                """.trimIndent(),
                null
            )
        }
    }

    private fun jsString(value: String): String =
        "\"" + value.replace("\\", "\\\\").replace("\"", "\\\"") + "\""

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        webView.saveState(outState)
    }

    inner class NativeBridge {
        @JavascriptInterface
        fun getPlatform(): String = "android"

        @JavascriptInterface
        fun getAppVersion(): String = BuildConfig.VERSION_NAME

        @JavascriptInterface
        fun getFcmToken(): String = BlipOutMessagingService.getSavedToken(this@MainActivity)

        @JavascriptInterface
        fun requestNotificationPermission() {
            runOnUiThread {
                if (
                    Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
                    !hasPermission(Manifest.permission.POST_NOTIFICATIONS)
                ) {
                    permissionLauncher.launch(arrayOf(Manifest.permission.POST_NOTIFICATIONS))
                }
            }
        }

        @JavascriptInterface
        fun requestLocationPermission() {
            runOnUiThread {
                if (!hasFineLocationPermission()) {
                    permissionLauncher.launch(
                        arrayOf(
                            Manifest.permission.ACCESS_FINE_LOCATION,
                            Manifest.permission.ACCESS_COARSE_LOCATION
                        )
                    )
                }
            }
        }

        @JavascriptInterface
        fun hasLocationPermission(): Boolean = hasFineLocationPermission()

        @JavascriptInterface
        fun openExternalUrl(url: String) {
            runOnUiThread {
                runCatching { openExternal(Uri.parse(url)) }
            }
        }
    }
}

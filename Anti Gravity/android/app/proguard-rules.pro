# Keep WebView JS bridge interface methods intact
-keepclassmembers class com.pocketledger.app.MainActivity$AndroidBridge {
    @android.webkit.JavascriptInterface <methods>;
}

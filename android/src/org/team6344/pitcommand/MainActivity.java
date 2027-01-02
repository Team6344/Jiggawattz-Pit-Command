/*
 * SPDX-License-Identifier: GPL-3.0-only
 * Team 6344 / Yale Jiggawattz, 2026-12-22.
 * See LICENSE and NOTICE.md.
 */
package org.team6344.pitcommand;

import android.app.Activity;
import android.app.AlertDialog;
import android.text.TextUtils;
import android.content.Intent;
import android.content.res.Configuration;
import android.view.View;
import android.view.ViewGroup;
import android.net.Uri;
import android.os.Bundle;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.content.SharedPreferences;
import android.provider.Settings;
import android.view.MotionEvent;
import android.view.WindowInsets;
import android.graphics.Insets;
import android.graphics.Rect;
import android.view.WindowManager;
import android.webkit.*;
import android.widget.*;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.view.Gravity;
import java.io.*;
import java.nio.charset.StandardCharsets;
import org.json.*;

public class MainActivity extends Activity {
    private static final String HOST="appassets.androidplatform.net";
    private static final String ROOT="https://"+HOST+"/app/";
    private static final int EXPORT=100, IMPORT=101, PICK=102, BATTERY_EXPORT=103, SCHEDULE_PICK=104, CONNECTION_EXPORT=105, SCOUT_PICK=106, INVENTORY_PICK=107, INVENTORY_EXPORT=108, BATTERY_HEALTH_EXPORT=109;
    private static final int MAX_INVENTORY_FILE=2*1024*1024;
    private static final int MAX_FILE=8*1024*1024;
    private WebView web;
    private InternetMonitor internet;
    private LinearLayout bar,base;
    private GridLayout toolbar;
    private Button[] toolbarButtons;
    private TextView toolbarStatus;
    private int touchTarget=48;
    private WebMessagePort touchSizePort;
    private String roleBorderState="idle";
    private boolean keyboardVisible=false, crewFullscreen=false, settingsVisible=false, integratedToolbar=false, resettingLabTablet=false;
    private BluetoothSync bluetoothSync;
    private String pendingExport;
    private ValueCallback<Uri[]> chooser;
    private final Handler idleHandler=new Handler(Looper.getMainLooper());
    private final Runnable idleAction=this::dimWindow;
    private SharedPreferences dimPrefs;
    private boolean foreground,dimmed,wakeGesture,touchActive;
    private float restoreBrightness=WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE;

    // Report Android's existing validation result, not Bluetooth state or a new probe.
    private void publishInternetStatus(){
        if(!foreground||internet==null||web==null)return;
        String url=web.getUrl();
        if(!ROOT.equals(url)&&!(ROOT+"index.html").equals(url))return;
        String state=internet.state();
        web.evaluateJavascript("window.JiggaInternetNativeState="+JSONObject.quote(state)+";if(window.JiggaInternetStatus)window.JiggaInternetStatus(window.JiggaInternetNativeState);",null);
    }
    private boolean dimEnabled(){return dimPrefs!=null&&dimPrefs.getBoolean("enabled",IdleDimming.DEFAULT_ENABLED);}
    private void resetIdle(){
        idleHandler.removeCallbacks(idleAction);
        if(foreground&&hasWindowFocus()&&!touchActive&&!keyboardVisible&&!dimmed&&dimEnabled())
            idleHandler.postDelayed(idleAction,IdleDimming.delayMillis(dimPrefs.getInt("seconds",IdleDimming.DEFAULT_DELAY)));
    }
    private void dimWindow(){
        if(!foreground||!hasWindowFocus()||touchActive||keyboardVisible||!dimEnabled()||dimmed)return;
        WindowManager.LayoutParams attrs=getWindow().getAttributes();
        restoreBrightness=attrs.screenBrightness;
        int system=Settings.System.getInt(getContentResolver(),Settings.System.SCREEN_BRIGHTNESS,128);
        attrs.screenBrightness=IdleDimming.reducedBrightness(restoreBrightness,system,dimPrefs.getInt("drop",IdleDimming.DEFAULT_DROP));
        getWindow().setAttributes(attrs);
        dimmed=true;
    }
    private void restoreWindow(){
        if(!dimmed)return;
        WindowManager.LayoutParams attrs=getWindow().getAttributes();
        attrs.screenBrightness=restoreBrightness;
        getWindow().setAttributes(attrs);
        dimmed=false;
    }
    @Override public boolean dispatchTouchEvent(MotionEvent e){
        int action=e.getActionMasked();
        if(action==MotionEvent.ACTION_DOWN){
            touchActive=true;
            idleHandler.removeCallbacks(idleAction);
            if(dimmed){restoreWindow();wakeGesture=true;}
        }
        // Consume the entire wake gesture; never activate a hidden pit action.
        boolean consume=wakeGesture;
        boolean handled=consume||super.dispatchTouchEvent(e);
        if(action==MotionEvent.ACTION_UP||action==MotionEvent.ACTION_CANCEL){
            wakeGesture=false;touchActive=false;resetIdle();
        }
        return handled;
    }
    @Override public void onUserInteraction(){
        super.onUserInteraction();
        // Hardware keyboard interaction may restore brightness without a touch.
        if(dimmed)restoreWindow();
        resetIdle();
    }
    @Override public void onWindowFocusChanged(boolean focused){
        super.onWindowFocusChanged(focused);
        if(!focused){idleHandler.removeCallbacks(idleAction);restoreWindow();touchActive=false;wakeGesture=false;}
        else resetIdle();
    }
    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        internet=new InternetMonitor(this,this::publishInternetStatus);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        dimPrefs=getSharedPreferences("idle_dimming",MODE_PRIVATE);
        base=new LinearLayout(this); base.setOrientation(LinearLayout.VERTICAL);
        base.setBackgroundColor(Color.rgb(16,19,36));
        // Android 15+ draws edge-to-edge by default. Apply safe system-bar insets
        // to the native shell, so the toolbar is not behind the status bar.
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            base.setOnApplyWindowInsetsListener((v, insets) -> {
                Insets safe=insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                Insets ime=insets.getInsets(WindowInsets.Type.ime());
                v.setPadding(safe.left,safe.top,safe.right,Math.max(safe.bottom,ime.bottom));
                boolean shown=insets.isVisible(WindowInsets.Type.ime());
                setKeyboardVisible(shown);
                return WindowInsets.CONSUMED;
            });
        }
        bar=new LinearLayout(this); bar.setOrientation(LinearLayout.VERTICAL); bar.setBackgroundColor(Color.rgb(24,29,50));
        bar.setPadding(dp(6),dp(1),dp(6),dp(1));
        toolbar=new GridLayout(this);
        TextView note=new TextView(this); note.setText("Not synced"); note.setTextColor(Color.rgb(193,203,224)); note.setTextSize(13); note.setGravity(Gravity.START|Gravity.CENTER_VERTICAL); note.setPadding(dp(5),dp(1),dp(5),dp(1)); note.setEllipsize(TextUtils.TruncateAt.END); toolbarStatus=note;
        note.setOnClickListener(v->openWebSettings("connections"));
        note.setTooltipText("Tablet identity and connection details");
        Button sync=backupButton("Sync"); sync.setOnClickListener(v->{if(bluetoothSync!=null)bluetoothSync.open();});
        sync.setTooltipText("Sync now or view/start the Central Junction. Stop Junction in Settings.");
        sync.setOnLongClickListener(v->{openWebSettings("connections");return true;});
        Button syncSettings=backupButton("Settings");
        syncSettings.setOnClickListener(v->showSettings());
        toolbarButtons=new Button[]{sync,syncSettings};
        layoutToolbar();
        bar.addView(toolbar,new LinearLayout.LayoutParams(-1,-2));
        base.addView(bar);
        web=new WebView(this);
        web.setBackgroundColor(Color.rgb(16,19,36));
        bluetoothSync=new BluetoothSync(this,web,note,sync);
        WebSettings settings=web.getSettings(); settings.setJavaScriptEnabled(true); settings.setDomStorageEnabled(true); settings.setUserAgentString(settings.getUserAgentString()+" JiggaGrid/2.1.0-beta.16");
        settings.setAllowFileAccess(false); settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.setWebViewClient(new WebViewClient(){
            @Override public void onPageStarted(WebView view,String url,android.graphics.Bitmap favicon){settingsVisible=false;integratedToolbar=false;updateBarVisibility();if(touchSizePort!=null){touchSizePort.close();touchSizePort=null;}if(bluetoothSync!=null)bluetoothSync.documentLoading();setRoleBorder("idle");}
            @Override public void onPageFinished(WebView view,String url) {
                sendNativeLayout();
                publishInternetStatus();
                connectTouchSize(url);
                if(url.startsWith(ROOT)&&bluetoothSync!=null)bluetoothSync.publishClock();
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri u=request.getUrl(); return request.isForMainFrame() && !(HOST.equals(u.getHost()) && "https".equals(u.getScheme()));
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri u=request.getUrl();
                if ("https".equals(u.getScheme()) && HOST.equals(u.getHost())) {
                    String path=u.getPath();
                    if(path==null || !path.startsWith("/app/") || path.contains("..") || path.contains("\\")) return blocked(404);
                    String asset=path.substring(5); if(asset.isEmpty()) asset="index.html";
                    try {String mime=guess(asset); return new WebResourceResponse(mime, mime.startsWith("text/")||mime.contains("javascript")?"UTF-8":null,getAssets().open("www/"+asset));}
                    catch(IOException e){return blocked(404);}
                }
                // Optional public-event reference APIs only; no scouting records or credentials sent to Statbotics.
                if ("https".equals(u.getScheme()) && "www.thebluealliance.com".equals(u.getHost()) && u.getPath()!=null && u.getPath().startsWith("/api/v3/") && "GET".equals(request.getMethod())) return null;
                if ("https".equals(u.getScheme()) && "www.thebluealliance.com".equals(u.getHost()) && "OPTIONS".equals(request.getMethod())) return null;
                if ("https".equals(u.getScheme()) && "api-statbotics.popcornpenguins.com".equals(u.getHost()) &&
                    "/v3/team_events".equals(u.getPath()) && u.getEncodedQuery()!=null &&
                    u.getEncodedQuery().matches("event=20[0-9]{2}[a-z0-9]{1,36}&metric=team&ascending=true&limit=250&offset=(0|250|500|750|1000)") &&
                    "GET".equals(request.getMethod())) return null;
                if ("https".equals(u.getScheme()) && "frc.agameserver.org".equals(u.getHost()) && u.getPort()==-1 && u.getUserInfo()==null &&
                    u.getEncodedPath()!=null && u.getEncodedPath().matches("/api/team/[1-9][0-9]{0,4}/rating") && u.getEncodedQuery()!=null &&
                    u.getEncodedQuery().matches("year=20[0-9]{2}") && "GET".equals(request.getMethod()) && !request.isForMainFrame()) return fetchFrcRating(u);
                return blocked(403);
            }
        });
        web.setWebChromeClient(new WebChromeClient(){
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params){
                if(chooser!=null){chooser.onReceiveValue(null);chooser=null;}
                if(isScoutingChooser(params.getAcceptTypes())){
                    callback.onReceiveValue(null);
                    chooseScoutingFile();
                    return true;
                }
                if(isInventoryChooser(params.getAcceptTypes())){
                    callback.onReceiveValue(null);chooseInventoryFile();return true;
                }
                if(isScheduleChooser(params.getAcceptTypes())){
                    // The system may classify a CSV as text/plain, octet-stream,
                    // or a vendor spreadsheet MIME. Do not filter it out.
                    callback.onReceiveValue(null);
                    chooseSchedule();
                    return true;
                }
                chooser=callback;
                try {
                    if(isModelChooser(params.getAcceptTypes())){
                        Intent pick=new Intent(Intent.ACTION_OPEN_DOCUMENT);
                        pick.addCategory(Intent.CATEGORY_OPENABLE);pick.setType("*/*");
                        pick.putExtra(Intent.EXTRA_ALLOW_MULTIPLE,params.getMode()==FileChooserParams.MODE_OPEN_MULTIPLE);
                        pick.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        startActivityForResult(pick,PICK);
                    }else startActivityForResult(params.createIntent(),PICK);
                    return true;
                }
                catch(Exception ex){chooser.onReceiveValue(null); chooser=null; return false;}
            }
        });
        base.addView(web,new LinearLayout.LayoutParams(-1,0,1));
        setContentView(base);
        if (Build.VERSION.SDK_INT < 30) {
            // Legacy Android uses adjustResize; detect the visible display
            // frame rather than applying a second keyboard inset.
            base.getViewTreeObserver().addOnGlobalLayoutListener(() -> {
                Rect visible=new Rect();
                base.getWindowVisibleDisplayFrame(visible);
                int screenHeight=base.getRootView().getHeight();
                if(screenHeight>0) setKeyboardVisible(screenHeight-visible.bottom>dp(120));
            });
        }
        base.requestApplyInsets(); web.loadUrl(ROOT+"index.html");
    }
    @Override public void onConfigurationChanged(Configuration configuration) {
        super.onConfigurationChanged(configuration);
        layoutToolbar();
        sendNativeLayout();
    }

    private void setKeyboardVisible(boolean shown) {
        if(keyboardVisible==shown) return;
        keyboardVisible=shown;
        if(shown)restoreWindow();
        resetIdle();
        updateBarVisibility();
        sendNativeLayout();
    }

    private void updateBarVisibility(){if(bar!=null)bar.setVisibility(keyboardVisible||crewFullscreen||integratedToolbar?View.GONE:View.VISIBLE);}
    @Override public void onBackPressed(){
        if(crewFullscreen&&web!=null){crewFullscreen=false;updateBarVisibility();web.evaluateJavascript("if(window.PitCommandCloseFullscreen)window.PitCommandCloseFullscreen()",null);return;}
        if(settingsVisible&&web!=null){settingsVisible=false;web.evaluateJavascript("window.JiggaGridCloseSettings&&window.JiggaGridCloseSettings()",null);return;}
        super.onBackPressed();
    }

    private void sendNativeLayout() {
        if (web==null) return;
        boolean portrait=getResources().getConfiguration().orientation==Configuration.ORIENTATION_PORTRAIT;
        String script="if(window.PitCommandNativeLayout)window.PitCommandNativeLayout({portrait:"+portrait+",keyboard:"+keyboardVisible+"})";
        web.post(() -> { if(web!=null) web.evaluateJavascript(script,null); });
    }

    private void setRoleBorder(String state){
        if(base==null||roleBorderState.equals(state))return;
        roleBorderState=state;
        int color="signed".equals(state)?Color.rgb(54,212,106):"crew-ready".equals(state)?Color.rgb(66,165,255):"pending".equals(state)?Color.rgb(244,119,33):Color.TRANSPARENT;
        if(color==Color.TRANSPARENT){base.setForeground(null);return;}
        GradientDrawable border=new GradientDrawable();border.setColor(Color.TRANSPARENT);border.setStroke(dp(6),color);
        base.setForeground(border);
    }
    // Message channel delivered to the bundled, exact origin. The wake hint
    // only asks the existing scheduler to inspect saved revisions; it cannot
    // enable sync, change peers, bypass backoff or supply records.
    private boolean settingsDocument(String url){return ROOT.equals(url)||(ROOT+"index.html").equals(url);}
    private void connectTouchSize(String url) {
        if(!settingsDocument(url))return;
        if(touchSizePort!=null)touchSizePort.close();
        WebMessagePort[] ports=web.createWebMessageChannel();
        touchSizePort=ports[0];
        touchSizePort.setWebMessageCallback(new WebMessagePort.WebMessageCallback(){
            @Override public void onMessage(WebMessagePort port,WebMessage message){
                if(resettingLabTablet||port!=touchSizePort||web==null||!settingsDocument(web.getUrl()))return;
                String size=message.getData();
                if("settings:open".equals(size)){showSettings();return;}
                if(size!=null&&size.length()<=1024&&size.startsWith("{")){handleNativeSettings(size);return;}
                if(size!=null&&size.startsWith("crew-role:")&&bluetoothSync!=null){bluetoothSync.setLocalCrewRole(size.substring(10));return;}
                if("records:changed".equals(size)){if(bluetoothSync!=null)bluetoothSync.wakeForLocalChange();return;}
                if("signoff:pending".equals(size)||"signoff:crew-ready".equals(size)||"signoff:signed".equals(size)||"signoff:idle".equals(size)){setRoleBorder(size.substring(8));return;}
                if("fullscreen:on".equals(size)||"fullscreen:off".equals(size)){crewFullscreen="fullscreen:on".equals(size);updateBarVisibility();return;}
                int target="extra-large".equals(size)?64:"large".equals(size)?56:"standard".equals(size)?48:0;
                if(target!=0&&target!=touchTarget){touchTarget=target;layoutToolbar();}
            }
        });
        web.postWebMessage(new WebMessage("jiggagrid:touch-size",new WebMessagePort[]{ports[1]}),Uri.parse("https://"+HOST));
    }

    private void layoutToolbar() {
        if(toolbar==null||toolbarButtons==null)return;
        // Compact fallback toolbar: status is the Sync button; verbose detail stays in Settings.
        int columns=2;
        // Reset old explicit row/column specs before changing column count.
        toolbar.removeAllViews();
        toolbar.setColumnCount(columns);
        for(int i=0;i<toolbarButtons.length;i++){
            Button button=toolbarButtons[i];
            button.setMinimumHeight(dp(touchTarget));
            button.setMinHeight(dp(touchTarget));
            button.setSingleLine(false);
            GridLayout.LayoutParams params=new GridLayout.LayoutParams(
                GridLayout.spec(i/columns,1),GridLayout.spec(i%columns,1,1f));
            params.width=0;
            params.height=ViewGroup.LayoutParams.WRAP_CONTENT;
            params.setGravity(Gravity.FILL);
            params.setMargins(dp(2),dp(2),dp(2),dp(2));
            toolbar.addView(button,params);
        }

    }

    private void openWebSettings(String group){
        if(web!=null&&settingsDocument(web.getUrl())){
            web.evaluateJavascript("window.JiggaGridOpenSettings&&window.JiggaGridOpenSettings("+JSONObject.quote(group)+")",null);
        }
    }
    void openConnectionSettings(){openWebSettings("connections");}
    private void showSettings(){openWebSettings("identity");}
    void publishNativeSettings(String notice){publishNativeSettings(notice,-1,false);}
    private void publishNativeSettings(String notice,long requestId,boolean saveOk){
        if(touchSizePort==null||bluetoothSync==null)return;
        try{
            JSONObject data=new JSONObject().put("kind","settings-state").put("notice",notice)
                .put("syncLabel",toolbarButtons[0].getText().toString()).put("labResetAvailable",LabTabletResetPolicy.availableForPackage(getPackageName())).put("dimEnabled",dimEnabled()).put("dimDelay",IdleDimming.delaySeconds(dimPrefs.getInt("seconds",IdleDimming.DEFAULT_DELAY)))
                .put("dimDrop",IdleDimming.dropPercent(dimPrefs.getInt("drop",IdleDimming.DEFAULT_DROP)));
            bluetoothSync.settingsState(data);
            if(requestId>=0)data.put("requestId",requestId).put("saveOk",saveOk);
            touchSizePort.postMessage(new WebMessage(data.toString()));
        }catch(Exception ignored){}
    }
    private void resetLabTablet(String confirmation){
        if(!LabTabletResetPolicy.allowed(getPackageName(),foreground,settingsVisible,web!=null&&settingsDocument(web.getUrl()),resettingLabTablet,confirmation))
            throw new IllegalArgumentException("Bluetooth role reset requires typed confirmation in Settings.");
        resettingLabTablet=true;
        try{
            bluetoothSync.beginLabReset();
        }catch(RuntimeException error){
            resettingLabTablet=false;throw error;
        }
        toast("Bluetooth roles reset. Configure the new role.");
        // New native controller, fresh diagnostics, no abandoned sessions.
        // WebView localStorage and IndexedDB are deliberately not touched.
        if(!isFinishing()&&!isDestroyed())recreate();
    }
    private void resetApplication(String confirmation){
        if(!ApplicationResetPolicy.allowed(foreground,settingsVisible,web!=null&&settingsDocument(web.getUrl()),resettingLabTablet,confirmation))
            throw new IllegalArgumentException("Application reset requires typed confirmation in Settings.");
        resettingLabTablet=true;
        boolean requested=false;
        try{
            requested=ApplicationResetPolicy.request(()->{
                idleHandler.removeCallbacks(idleAction);restoreWindow();
                if(bluetoothSync!=null)bluetoothSync.cancel();
            },()->{
                android.app.ActivityManager manager=(android.app.ActivityManager)getSystemService(ACTIVITY_SERVICE);
                return manager!=null&&manager.clearApplicationUserData();
            });
        }catch(RuntimeException ignored){}
        // Android stops the process and erases this package on success. Never
        // send a reset journal or target any other package/device.
        if(!requested){Toast.makeText(this,"Android could not reset this app. Data was not cleared. Reopen Settings to retry.",Toast.LENGTH_LONG).show();if(!isFinishing()&&!isDestroyed())recreate();}
    }
    private void handleNativeSettings(String message){
        long requestId=-1;
        try{
            JSONObject data=new JSONObject(message);if(!"settings".equals(data.getString("kind")))return;
            String action=data.getString("action");
            if(java.util.Arrays.asList("rename","dimming","auto").contains(action))requestId=data.optLong("requestId",-1);
            if("toolbar-ready".equals(action)){integratedToolbar=true;updateBarVisibility();if(bluetoothSync!=null)bluetoothSync.documentReady();publishToolbarStatus();return;}
            if("sync-now".equals(action)){if(foreground&&bluetoothSync!=null)bluetoothSync.open();return;}
            if("visible".equals(action)){settingsVisible=data.getBoolean("value");return;}
            if("state".equals(action)){publishNativeSettings("");return;}
            if("battery-health-export".equals(action)){if(foreground&&settingsDocument(web.getUrl()))exportBatteryHealth();return;}
            if("inventory-export".equals(action)){if(foreground&&settingsDocument(web.getUrl()))exportInventory(data.optString("mode","stock"));return;}
            if("scout-start".equals(action)||"scout-stop".equals(action)){publishNativeSettings("Live Scout connection is unavailable. Import a Scout JSON file instead.");return;}
            if(!foreground||!settingsVisible){if(requestId>=0)publishNativeSettings("Reopen Settings to save.",requestId,false);return;}
            if("reset-lab".equals(action)){resetLabTablet(data.optString("confirmation",""));return;}
            if("reset-app".equals(action)){resetApplication(data.optString("confirmation",""));return;}
            String notice="";
            if("backup-export".equals(action))exportBackup();
            else if("backup-import".equals(action)){if(bluetoothSync.isConduit())notice="Restore backups on the Junction after reviewing pending records.";else importBackup();}
            else if("battery-export".equals(action))exportBatteryHistory();
            else if("schedule-import".equals(action)){if(bluetoothSync.isConduit())notice="The Junction owns the schedule.";else chooseSchedule();}
            else if("android-bluetooth".equals(action))startActivity(new Intent(Settings.ACTION_BLUETOOTH_SETTINGS));
            else if("dimming".equals(action)){
                int delay=data.getInt("seconds"),drop=data.getInt("drop");
                if(delay!=IdleDimming.delaySeconds(delay)||drop!=IdleDimming.dropPercent(drop))throw new IllegalArgumentException("Invalid dimming.");
                if(dimPrefs.edit().putBoolean("enabled",data.getBoolean("enabled")).putInt("seconds",delay).putInt("drop",drop).commit()){restoreWindow();resetIdle();notice="Dimming saved.";}else notice="Could not save dimming.";
            }
            else if(java.util.Arrays.asList("rename","permission","mode","auto","approval","log-toggle","log-export","junction-start","junction-stop").contains(action))notice=bluetoothSync.settingsAction(action,data);
            else return;
            boolean saved=java.util.Arrays.asList("Tablet name saved.","Dimming saved.","Automatic sync on.","Automatic sync off.").contains(notice);
            publishNativeSettings(notice,requestId,saved);
        }catch(Exception ignored){publishNativeSettings("Unable to apply this setting.",requestId,false);}
    }
    void publishToolbarStatus(){
        if(touchSizePort==null||toolbarStatus==null||toolbarButtons==null||bluetoothSync==null)return;
        try{JSONObject data=new JSONObject().put("kind","toolbar-status");bluetoothSync.toolbarState(data);touchSizePort.postMessage(new WebMessage(data.toString()));}catch(Exception ignored){}
    }
    private Button backupButton(String label) {
        Button button=new Button(this); button.setText(label); button.setAllCaps(false);
        button.setTextSize(14); button.setTextColor(Color.rgb(239,242,250));
        button.setMinWidth(0); button.setMinimumWidth(0); button.setPadding(dp(6),0,dp(6),0);
        GradientDrawable shape=new GradientDrawable(); shape.setColor(Color.rgb(36,43,69));
        shape.setCornerRadius(dp(8)); shape.setStroke(dp(1),Color.rgb(55,65,93));
        button.setBackground(new android.graphics.drawable.RippleDrawable(
            android.content.res.ColorStateList.valueOf(Color.argb(44,255,255,255)),shape,null));
        button.setElevation(0); return button;
    }
    private int dp(int value){return Math.round(value*getResources().getDisplayMetrics().density);}
    // Fixed, read-only public analytics route. Android retrieves the JSON because
    // this provider does not advertise CORS. Never forward browser headers or credentials.
    private static WebResourceResponse fetchFrcRating(Uri uri){
        javax.net.ssl.HttpsURLConnection c=null;
        int status=503; byte[] data=new byte[0];
        try{
            c=(javax.net.ssl.HttpsURLConnection)new java.net.URL(uri.toString()).openConnection();
            c.setInstanceFollowRedirects(false);c.setRequestMethod("GET");c.setConnectTimeout(10000);c.setReadTimeout(10000);c.setUseCaches(false);
            c.setRequestProperty("Accept","application/json");c.setRequestProperty("User-Agent","JiggaGrid/2.1.0-beta.16 (Android)");
            status=c.getResponseCode();if(status>=300&&status<400)status=502;
            if(status==200){final int max=512*1024;if(c.getContentLengthLong()>max)throw new IOException("Response limit");
                long deadline=android.os.SystemClock.elapsedRealtime()+15000;
                try(InputStream in=c.getInputStream();ByteArrayOutputStream out=new ByteArrayOutputStream()){
                    byte[] buf=new byte[8192];int n;while((n=in.read(buf))!=-1){if(out.size()+n>max||android.os.SystemClock.elapsedRealtime()>deadline)throw new IOException("Response limit");out.write(buf,0,n);}data=out.toByteArray();
                }
            }
        }catch(Exception ignored){status=503;data=new byte[0];}finally{if(c!=null)c.disconnect();}
        if(status<200||status>599)status=503;
        java.util.Map<String,String> headers=new java.util.HashMap<>();headers.put("Access-Control-Allow-Origin","https://"+HOST);headers.put("Cache-Control","no-store");
        return new WebResourceResponse("application/json","UTF-8",status,status==200?"OK":"Public data unavailable",headers,new ByteArrayInputStream(data));
    }
    private static WebResourceResponse blocked(int status){
        return new WebResourceResponse("text/plain","UTF-8",status,status==404?"Not Found":"Forbidden",java.util.Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));
    }
    private static String guess(String path){
        String p=path.toLowerCase(java.util.Locale.ROOT);
        if(p.endsWith(".js")||p.endsWith(".mjs"))return "text/javascript";
        if(p.endsWith(".css"))return "text/css";
        if(p.endsWith(".html"))return "text/html";
        if(p.endsWith(".json")||p.endsWith(".gltf")||p.endsWith(".webmanifest"))return "application/json";
        if(p.endsWith(".svg"))return "image/svg+xml";
        if(p.endsWith(".webp"))return "image/webp";
        if(p.endsWith(".wasm"))return "application/wasm";
        if(p.endsWith(".woff2"))return "font/woff2";
        if(p.endsWith(".glb"))return "model/gltf-binary";
        String mime=MimeTypeMap.getSingleton().getMimeTypeFromExtension(MimeTypeMap.getFileExtensionFromUrl(p));
        return mime==null?"application/octet-stream":mime;
    }
    private void toast(String m){Toast.makeText(this,m,Toast.LENGTH_LONG).show();}
    private void exportBackup(){
        web.evaluateJavascript("window.PitCommandBackup ? JSON.stringify(window.PitCommandBackup()) : null", value->{
            try {Object parsed=new JSONTokener(value).nextValue(); if(!(parsed instanceof String))throw new Exception(); pendingExport=(String)parsed;
                Intent i=new Intent(Intent.ACTION_CREATE_DOCUMENT); i.addCategory(Intent.CATEGORY_OPENABLE); i.setType("application/json"); i.putExtra(Intent.EXTRA_TITLE,"pit-command-backup.json"); startActivityForResult(i,EXPORT);
            } catch(Exception e){toast("App not ready for export");}
        });
    }
    void exportConnectionLog(String csv){
        if(csv==null||csv.isEmpty()||csv.getBytes(StandardCharsets.UTF_8).length>MAX_FILE){toast("Could not prepare connection log");return;}
        try{
            pendingExport=csv;
            Intent i=new Intent(Intent.ACTION_CREATE_DOCUMENT);i.addCategory(Intent.CATEGORY_OPENABLE);i.setType("text/csv");
            String stamp=new java.text.SimpleDateFormat("yyyy-MM-dd_HHmmss",java.util.Locale.US).format(new java.util.Date());
            i.putExtra(Intent.EXTRA_TITLE,"jiggagrid-connection-test-"+stamp+".csv");startActivityForResult(i,CONNECTION_EXPORT);
        }catch(Exception e){pendingExport=null;toast("Could not open the log export picker");}
    }
    private void exportBatteryHistory(){
        // Read-only bundled app API; the user chooses a local document through SAF.
        web.evaluateJavascript("window.PitCommandBatteryCsv ? window.PitCommandBatteryCsv() : null", value->{
            try {
                Object parsed=new JSONTokener(value).nextValue();
                if(!(parsed instanceof String)||((String)parsed).isEmpty())throw new IOException();
                pendingExport=(String)parsed;
                if(pendingExport.getBytes(StandardCharsets.UTF_8).length>MAX_FILE)throw new IOException();
                String stamp=new java.text.SimpleDateFormat("yyyy-MM-dd_HHmmss",java.util.Locale.US).format(new java.util.Date());
                Intent i=new Intent(Intent.ACTION_CREATE_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);i.setType("text/csv");
                i.putExtra(Intent.EXTRA_TITLE,"jiggagrid-battery-history-"+stamp+".csv");
                startActivityForResult(i,BATTERY_EXPORT);
            } catch(Exception e){pendingExport=null;toast("Could not prepare battery history CSV");}
        });
    }
    private static boolean isModelChooser(String[] acceptTypes){
        if(acceptTypes!=null)for(String type:acceptTypes){
            String t=type==null?"":type.toLowerCase(java.util.Locale.ROOT);
            if(t.contains("gltf")||t.contains("glb")||t.contains("urdf"))return true;
        }
        return false;
    }
    private static boolean isScoutingChooser(String[] acceptTypes){
        if(acceptTypes!=null)for(String type:acceptTypes){
            if(type!=null&&type.toLowerCase(java.util.Locale.ROOT).contains("application/vnd.team6344.scouting+json"))return true;
        }
        return false;
    }
    private void chooseScoutingFile(){
        try {
            Intent pick=new Intent(Intent.ACTION_OPEN_DOCUMENT);
            pick.addCategory(Intent.CATEGORY_OPENABLE);pick.setType("*/*");
            pick.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            startActivityForResult(pick,SCOUT_PICK);
        }catch(Exception e){toast("Could not open the Scout document picker");}
    }
    private void readScoutingFile(Uri uri){
        // A selected document is the only input. Never grant broad WebView
        // file/content access. Read bounded bytes off the UI thread.
        new Thread(()->{
            try {
                if(!"content".equals(uri.getScheme()))throw new IOException();
                String name=null;
                try(android.database.Cursor cursor=getContentResolver().query(uri,
                    new String[]{android.provider.OpenableColumns.DISPLAY_NAME},null,null,null)){
                    if(cursor!=null&&cursor.moveToFirst())name=cursor.getString(0);
                }
                if(name==null||!name.toLowerCase(java.util.Locale.ROOT).endsWith(".json"))throw new IOException();
                ByteArrayOutputStream bytes=new ByteArrayOutputStream();
                try(InputStream in=getContentResolver().openInputStream(uri)){
                    if(in==null)throw new IOException();
                    byte[] buffer=new byte[8192];int n;
                    while((n=in.read(buffer))!=-1){
                        if(bytes.size()+n>MAX_FILE){runOnUiThread(()->toast("Scouting transfer exceeds 8 MiB"));return;}
                        bytes.write(buffer,0,n);
                    }
                }
                if(bytes.size()==0)throw new IOException();
                final String filename=name;
                final byte[] payload=bytes.toByteArray();
                runOnUiThread(()->deliverScoutingFile(filename,payload));
            }catch(Exception e){runOnUiThread(()->toast("Could not read the selected Scout JSON"));}
        },"scout-file-reader").start();
    }
    private void deliverScoutingFile(String name,byte[] data){
        if(isFinishing()||isDestroyed()||web==null||!settingsDocument(web.getUrl()))return;
        // Bound each evaluateJavascript argument to 64 KiB and require an
        // acknowledgement before sending the next chunk. Closing the view,
        // switching role/event or reloading cancels the transfer.
        final String id=java.util.UUID.randomUUID().toString();
        final String call="window.PitCommandScoutFileTransfer&&window.PitCommandScoutFileTransfer(";
        web.evaluateJavascript(call+"\"start\","+JSONObject.quote(id)+","+JSONObject.quote(name)+","+data.length+")",result->{
            if(!"true".equals(result)){toast("Open Match scouting on the Drive/Admin Junction");return;}
            deliverScoutingChunk(id,data,0);
        });
    }
    private void deliverScoutingChunk(String id,byte[] data,int offset){
        if(isFinishing()||isDestroyed()||web==null||!settingsDocument(web.getUrl()))return;
        final String call="window.PitCommandScoutFileTransfer&&window.PitCommandScoutFileTransfer(";
        if(offset==data.length){
            web.evaluateJavascript(call+"\"finish\","+JSONObject.quote(id)+")",result->{
                if(!"true".equals(result))toast("Scout import canceled; retry from Match scouting");
            });
            return;
        }
        final int count=Math.min(48*1024,data.length-offset);
        String chunk=android.util.Base64.encodeToString(data,offset,count,android.util.Base64.NO_WRAP);
        web.evaluateJavascript(call+"\"chunk\","+JSONObject.quote(id)+","+JSONObject.quote(chunk)+","+offset+")",result->{
            if("true".equals(result))deliverScoutingChunk(id,data,offset+count);
            else toast("Scout import canceled; retry from Match scouting");
        });
    }
    private static boolean isInventoryChooser(String[] types){
        if(types!=null)for(String type:types){
            String t=type==null?"":type.toLowerCase(java.util.Locale.ROOT);
            if(t.contains("application/vnd.team6344.inventory+spreadsheet")||t.contains("xlsx")||t.contains("spreadsheetml.sheet"))return true;
        }
        return false;
    }
    private void chooseInventoryFile(){
        try{
            Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT);i.addCategory(Intent.CATEGORY_OPENABLE);i.setType("*/*");
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);startActivityForResult(i,INVENTORY_PICK);
        }catch(Exception e){toast("Could not open inventory spreadsheet picker");}
    }
    private void readInventoryFile(Uri uri){
        // Only the explicitly selected content URI; do not enable broad WebView access.
        new Thread(()->{
            try{
                if(!"content".equals(uri.getScheme()))throw new IOException();
                String name=null;
                try(android.database.Cursor cursor=getContentResolver().query(uri,new String[]{android.provider.OpenableColumns.DISPLAY_NAME},null,null,null)){
                    if(cursor!=null&&cursor.moveToFirst())name=cursor.getString(0);
                }
                if(name==null||name.length()>200||!name.toLowerCase(java.util.Locale.ROOT).matches(".*\\.(csv|xlsx)$"))throw new IOException();
                ByteArrayOutputStream bytes=new ByteArrayOutputStream();
                try(InputStream in=getContentResolver().openInputStream(uri)){
                    if(in==null)throw new IOException();byte[] buffer=new byte[8192];int n;
                    while((n=in.read(buffer))!=-1){if(bytes.size()+n>MAX_INVENTORY_FILE){runOnUiThread(()->toast("Inventory spreadsheet exceeds 2 MiB"));return;}bytes.write(buffer,0,n);}
                }
                if(bytes.size()==0)throw new IOException();
                final byte[] payload=bytes.toByteArray();final String filename=name;
                runOnUiThread(()->deliverInventoryFile(filename,payload));
            }catch(Exception e){runOnUiThread(()->toast("Could not read the selected CSV or Excel spreadsheet"));}
        },"inventory-file-reader").start();
    }
    private void deliverInventoryFile(String name,byte[] data){
        if(isFinishing()||isDestroyed()||web==null||!settingsDocument(web.getUrl()))return;
        final String id=java.util.UUID.randomUUID().toString();
        final String call="window.PitCommandInventoryFileTransfer&&window.PitCommandInventoryFileTransfer(";
        web.evaluateJavascript(call+"\"start\","+JSONObject.quote(id)+","+JSONObject.quote(name)+","+data.length+")",result->{
            if(!"true".equals(result)){toast("Open Pit Inventory as Admin on the Junction");return;}deliverInventoryChunk(id,data,0);
        });
    }
    private void deliverInventoryChunk(String id,byte[] data,int offset){
        if(isFinishing()||isDestroyed()||web==null||!settingsDocument(web.getUrl()))return;
        final String call="window.PitCommandInventoryFileTransfer&&window.PitCommandInventoryFileTransfer(";
        if(offset==data.length){
            web.evaluateJavascript(call+"\"finish\","+JSONObject.quote(id)+")",result->{if(!"true".equals(result))toast("Inventory import canceled; reopen Pit Inventory");});return;
        }
        final int count=Math.min(48*1024,data.length-offset);
        String chunk=android.util.Base64.encodeToString(data,offset,count,android.util.Base64.NO_WRAP);
        web.evaluateJavascript(call+"\"chunk\","+JSONObject.quote(id)+","+JSONObject.quote(chunk)+","+offset+")",result->{
            if("true".equals(result))deliverInventoryChunk(id,data,offset+count);else toast("Inventory import canceled; retry from Pit Inventory");
        });
    }
    private void exportBatteryHealth(){
        web.evaluateJavascript("window.PitCommandBatteryHealthCsv ? window.PitCommandBatteryHealthCsv() : null",value->{
            try{
                Object parsed=new JSONTokener(value).nextValue();
                if(!(parsed instanceof String)||((String)parsed).isEmpty())throw new IOException();
                pendingExport=(String)parsed;
                if(pendingExport.getBytes(StandardCharsets.UTF_8).length>MAX_FILE)throw new IOException();
                Intent i=new Intent(Intent.ACTION_CREATE_DOCUMENT);i.addCategory(Intent.CATEGORY_OPENABLE);i.setType("text/csv");
                i.putExtra(Intent.EXTRA_TITLE,"jiggagrid-battery-health.csv");startActivityForResult(i,BATTERY_HEALTH_EXPORT);
            }catch(Exception e){pendingExport=null;toast("Could not prepare battery health CSV");}
        });
    }
    private void exportInventory(String mode){
        if(!"stock".equals(mode)&&!"history".equals(mode))return;
        web.evaluateJavascript("window.PitCommandInventoryCsv ? window.PitCommandInventoryCsv("+JSONObject.quote(mode)+") : null",value->{
            try{
                Object parsed=new JSONTokener(value).nextValue();
                if(!(parsed instanceof String)||((String)parsed).isEmpty())throw new IOException();
                pendingExport=(String)parsed;
                if(pendingExport.getBytes(StandardCharsets.UTF_8).length>MAX_FILE)throw new IOException();
                Intent i=new Intent(Intent.ACTION_CREATE_DOCUMENT);i.addCategory(Intent.CATEGORY_OPENABLE);i.setType("text/csv");
                i.putExtra(Intent.EXTRA_TITLE,"jiggagrid-inventory-"+mode+".csv");startActivityForResult(i,INVENTORY_EXPORT);
            }catch(Exception e){pendingExport=null;toast("Could not prepare inventory CSV");}
        });
    }
    private static boolean isScheduleChooser(String[] acceptTypes){
        if(acceptTypes!=null)for(String type:acceptTypes){
            if(type!=null&&type.toLowerCase(java.util.Locale.ROOT).contains("csv"))return true;
        }
        return false;
    }
    private void chooseSchedule(){
        try{
            Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT);
            i.addCategory(Intent.CATEGORY_OPENABLE);
            i.setType("*/*");
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            startActivityForResult(i,SCHEDULE_PICK);
        }catch(Exception e){toast("Could not open the document picker");}
    }
    private void readSchedule(Uri uri){
        // Only read the explicit document granted by Android's picker. No
        // storage permission or broad WebView content access is required.
        try{
            if(!"content".equals(uri.getScheme()))throw new IOException();
            String name=null;
            try(android.database.Cursor cursor=getContentResolver().query(uri,
                new String[]{android.provider.OpenableColumns.DISPLAY_NAME},null,null,null)){
                if(cursor!=null&&cursor.moveToFirst())name=cursor.getString(0);
            }
            if(name==null)throw new IOException();
            String lower=name.toLowerCase(java.util.Locale.ROOT);
            if(!lower.endsWith(".csv")&&!lower.endsWith(".json")){toast("Choose a .csv or .json schedule file");return;}
            ByteArrayOutputStream bytes=new ByteArrayOutputStream();
            try(InputStream in=getContentResolver().openInputStream(uri)){
                if(in==null)throw new IOException();
                byte[] buffer=new byte[8192];int n;
                while((n=in.read(buffer))!=-1){
                    if(bytes.size()+n>2*1024*1024){toast("Schedule file too large");return;}
                    bytes.write(buffer,0,n);
                }
            }
            String text=bytes.toString("UTF-8");
            web.evaluateJavascript("window.PitCommandImportSchedule ? window.PitCommandImportSchedule("+JSONObject.quote(name)+","+JSONObject.quote(text)+") : null",
                response->{if("null".equals(response))toast("Open Event Desk before importing a schedule");});
        }catch(Exception e){toast("Could not read the selected schedule");}
    }
    private void importBackup(){
        new android.app.AlertDialog.Builder(this).setTitle("Restore backup").setMessage("The chosen backup replaces the current event and pit notes. Export your current records first if you need them.")
        .setNegativeButton("Cancel",null).setPositiveButton("Choose backup",(d,w)->{
            Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT); i.addCategory(Intent.CATEGORY_OPENABLE); i.setType("application/json"); startActivityForResult(i,IMPORT);
        }).show();
    }
    @Override protected void onActivityResult(int request,int result,Intent data){
        super.onActivityResult(request,result,data);
        if(request==SCOUT_PICK){if(result==RESULT_OK&&data!=null&&data.getData()!=null)readScoutingFile(data.getData());return;}
        if(request==INVENTORY_PICK){if(result==RESULT_OK&&data!=null&&data.getData()!=null)readInventoryFile(data.getData());return;}
        if(request==SCHEDULE_PICK){if(result==RESULT_OK&&data!=null&&data.getData()!=null)readSchedule(data.getData());return;}
        if(request==PICK && chooser!=null){
            Uri[] selected=null;
            if(result==RESULT_OK&&data!=null&&data.getClipData()!=null){
                android.content.ClipData clips=data.getClipData();selected=new Uri[clips.getItemCount()];
                for(int i=0;i<selected.length;i++)selected[i]=clips.getItemAt(i).getUri();
            }else selected=WebChromeClient.FileChooserParams.parseResult(result,data);
            chooser.onReceiveValue(selected);chooser=null;return;
        }
        if(result!=RESULT_OK || data==null || data.getData()==null){pendingExport=null;return;}
        Uri uri=data.getData();
        try{
            if((request==EXPORT||request==BATTERY_EXPORT||request==CONNECTION_EXPORT||request==INVENTORY_EXPORT||request==BATTERY_HEALTH_EXPORT) && pendingExport!=null){
                try(OutputStream out=getContentResolver().openOutputStream(uri,"wt")){if(out==null)throw new IOException();out.write(pendingExport.getBytes(StandardCharsets.UTF_8));} pendingExport=null;toast(request==CONNECTION_EXPORT?"Connection test CSV saved":request==BATTERY_EXPORT?"Battery history CSV saved":request==INVENTORY_EXPORT?"Inventory CSV saved":request==BATTERY_HEALTH_EXPORT?"Battery health CSV saved":"Backup saved");
            } else if(request==IMPORT) {
                ByteArrayOutputStream bytes=new ByteArrayOutputStream();
                try(InputStream in=getContentResolver().openInputStream(uri)){if(in==null)throw new IOException();byte[] buf=new byte[8192];int n;while((n=in.read(buf))!=-1){if(bytes.size()+n>MAX_FILE)throw new IOException("Backup too large");bytes.write(buf,0,n);}}
                String json=bytes.toString("UTF-8");
                new JSONObject(json); // validate before invoking the app, and quote as a JS string
                web.evaluateJavascript("window.PitCommandRestore ? window.PitCommandRestore(JSON.parse("+JSONObject.quote(json)+")) : false", response->{if("true".equals(response)){toast("Backup restored");web.reload();}else toast("Invalid or incompatible backup");});
            }
        } catch(Exception e){pendingExport=null;toast(request==CONNECTION_EXPORT?"Could not save connection log":request==BATTERY_EXPORT?"Could not save battery history CSV":request==INVENTORY_EXPORT?"Could not save inventory CSV":request==BATTERY_HEALTH_EXPORT?"Could not save battery health CSV":"Could not read or write backup");}
    }
    @Override public void onRequestPermissionsResult(int request,String[] permissions,int[] results){
        super.onRequestPermissionsResult(request,permissions,results);
        if(request==BluetoothSync.REQUEST&&bluetoothSync!=null)bluetoothSync.permissionResult();
    }
    @Override protected void onResume(){super.onResume();if(resettingLabTablet)return;foreground=true;if(internet!=null)internet.start();publishInternetStatus();resetIdle();if(bluetoothSync!=null)bluetoothSync.resume();}
    @Override protected void onPause(){foreground=false;if(internet!=null)internet.stop();idleHandler.removeCallbacks(idleAction);restoreWindow();touchActive=false;wakeGesture=false;if(bluetoothSync!=null)bluetoothSync.pause();super.onPause();}
    @Override protected void onStop(){super.onStop();}
    @Override protected void onDestroy(){if(internet!=null)internet.stop();idleHandler.removeCallbacks(idleAction);if(bluetoothSync!=null)bluetoothSync.cancel();if(chooser!=null)chooser.onReceiveValue(null); if(touchSizePort!=null)touchSizePort.close();if(web!=null)web.destroy();super.onDestroy();}
}

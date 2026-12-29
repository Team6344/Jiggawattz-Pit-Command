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
    private static final int EXPORT=100, IMPORT=101, PICK=102, BATTERY_EXPORT=103, SCHEDULE_PICK=104, CONNECTION_EXPORT=105;
    private static final int MAX_FILE=8*1024*1024;
    private WebView web;
    private LinearLayout bar,base;
    private GridLayout toolbar;
    private Button[] toolbarButtons;
    private TextView toolbarStatus;
    private int touchTarget=48;
    private WebMessagePort touchSizePort;
    private String roleBorderState="idle";
    private boolean keyboardVisible=false, crewFullscreen=false;
    private BluetoothSync bluetoothSync;
    private String pendingExport;
    private ValueCallback<Uri[]> chooser;
    private final Handler idleHandler=new Handler(Looper.getMainLooper());
    private final Runnable idleAction=this::dimWindow;
    private SharedPreferences dimPrefs;
    private boolean foreground,dimmed,wakeGesture,touchActive;
    private float restoreBrightness=WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE;

    private boolean dimEnabled(){return dimPrefs!=null&&dimPrefs.getBoolean("enabled",false);}
    private void resetIdle(){
        idleHandler.removeCallbacks(idleAction);
        if(foreground&&hasWindowFocus()&&!touchActive&&!keyboardVisible&&!dimmed&&dimEnabled())
            idleHandler.postDelayed(idleAction,IdleDimming.delayMillis(dimPrefs.getInt("seconds",60)));
    }
    private void dimWindow(){
        if(!foreground||!hasWindowFocus()||touchActive||keyboardVisible||!dimEnabled()||dimmed)return;
        WindowManager.LayoutParams attrs=getWindow().getAttributes();
        restoreBrightness=attrs.screenBrightness;
        int system=Settings.System.getInt(getContentResolver(),Settings.System.SCREEN_BRIGHTNESS,128);
        attrs.screenBrightness=IdleDimming.reducedBrightness(restoreBrightness,system,dimPrefs.getInt("drop",50));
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
    private void configureIdleDimming(){
        LinearLayout form=new LinearLayout(this);form.setOrientation(LinearLayout.VERTICAL);
        form.setPadding(dp(22),dp(8),dp(22),dp(8));
        CheckBox enabled=new CheckBox(this);enabled.setText("Dim while idle");enabled.setChecked(dimEnabled());form.addView(enabled);
        TextView delayLabel=new TextView(this);form.addView(delayLabel);
        SeekBar delay=new SeekBar(this);delay.setMax(39);delay.setProgress((IdleDimming.delaySeconds(dimPrefs.getInt("seconds",60))-15)/15);form.addView(delay);
        TextView dropLabel=new TextView(this);form.addView(dropLabel);
        SeekBar drop=new SeekBar(this);drop.setMax(7);drop.setProgress((IdleDimming.dropPercent(dimPrefs.getInt("drop",50))-10)/10);form.addView(drop);
        Runnable labels=()->{delayLabel.setText("Idle delay: "+(15+delay.getProgress()*15)+" seconds");dropLabel.setText("Brightness reduction: "+(10+drop.getProgress()*10)+"%");};
        SeekBar.OnSeekBarChangeListener listener=new SeekBar.OnSeekBarChangeListener(){
            public void onProgressChanged(SeekBar bar,int progress,boolean fromUser){labels.run();}
            public void onStartTrackingTouch(SeekBar bar){}
            public void onStopTrackingTouch(SeekBar bar){}
        };
        delay.setOnSeekBarChangeListener(listener);drop.setOnSeekBarChangeListener(listener);labels.run();
        TextView note=new TextView(this);note.setText("Only this app dims. The screen stays awake and Bluetooth sync continues. First tap restores brightness without activating any task. Automatic brightness uses Android's reported brightness setting.");form.addView(note);
        new AlertDialog.Builder(this).setTitle("Idle screen dimming").setView(form)
            .setNegativeButton("Cancel",null).setPositiveButton("Save",(dialog,which)->{
                dimPrefs.edit().putBoolean("enabled",enabled.isChecked()).putInt("seconds",15+delay.getProgress()*15).putInt("drop",10+drop.getProgress()*10).apply();
                restoreWindow();resetIdle();
            }).show();
    }

    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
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
        Button sync=backupButton("Sync"); sync.setOnClickListener(v->{if(bluetoothSync!=null)bluetoothSync.open();});
        sync.setTooltipText("Sync now or start/stop the Central Junction.");
        sync.setOnLongClickListener(v->{if(bluetoothSync!=null)bluetoothSync.configure();return true;});
        Button syncSettings=backupButton("Sync Settings");
        syncSettings.setOnClickListener(v->{if(bluetoothSync!=null)bluetoothSync.configure();});
        Button more=backupButton("More");
        more.setContentDescription("More: backups, battery history, and sync details");
        more.setOnClickListener(v->showMore());
        toolbarButtons=new Button[]{sync,syncSettings,more};
        layoutToolbar();
        bar.addView(toolbar,new LinearLayout.LayoutParams(-1,-2));
        base.addView(bar);
        web=new WebView(this);
        web.setBackgroundColor(Color.rgb(16,19,36));
        bluetoothSync=new BluetoothSync(this,web,note,sync);
        WebSettings settings=web.getSettings(); settings.setJavaScriptEnabled(true); settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false); settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.setWebViewClient(new WebViewClient(){
            @Override public void onPageStarted(WebView view,String url,android.graphics.Bitmap favicon){if(touchSizePort!=null){touchSizePort.close();touchSizePort=null;}setRoleBorder("idle");}
            @Override public void onPageFinished(WebView view,String url) {
                sendNativeLayout();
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
                // All third-party services are blocked. Only the optional Blue Alliance data API can be reached.
                if ("https".equals(u.getScheme()) && "www.thebluealliance.com".equals(u.getHost()) && u.getPath()!=null && u.getPath().startsWith("/api/v3/") && "GET".equals(request.getMethod())) return null;
                if ("https".equals(u.getScheme()) && "www.thebluealliance.com".equals(u.getHost()) && "OPTIONS".equals(request.getMethod())) return null;
                return blocked(403);
            }
        });
        web.setWebChromeClient(new WebChromeClient(){
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params){
                if(chooser!=null){chooser.onReceiveValue(null);chooser=null;}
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

    private void updateBarVisibility(){if(bar!=null)bar.setVisibility(keyboardVisible||crewFullscreen?View.GONE:View.VISIBLE);}
    @Override public void onBackPressed(){
        if(crewFullscreen&&web!=null){crewFullscreen=false;updateBarVisibility();web.evaluateJavascript("if(window.PitCommandCloseFullscreen)window.PitCommandCloseFullscreen()",null);return;}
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
        int color="signed".equals(state)?Color.rgb(54,212,106):"pending".equals(state)?Color.rgb(244,119,33):Color.TRANSPARENT;
        if(color==Color.TRANSPARENT){base.setForeground(null);return;}
        GradientDrawable border=new GradientDrawable();border.setColor(Color.TRANSPARENT);border.setStroke(dp(6),color);
        base.setForeground(border);
    }
    // Message channel delivered to the bundled, exact origin. The wake hint
    // only asks the existing scheduler to inspect saved revisions; it cannot
    // enable sync, change peers, bypass backoff or supply records.
    private void connectTouchSize(String url) {
        if(!url.startsWith(ROOT))return;
        if(touchSizePort!=null)touchSizePort.close();
        WebMessagePort[] ports=web.createWebMessageChannel();
        touchSizePort=ports[0];
        touchSizePort.setWebMessageCallback(new WebMessagePort.WebMessageCallback(){
            @Override public void onMessage(WebMessagePort port,WebMessage message){
                if(port!=touchSizePort)return;
                String size=message.getData();
                if("records:changed".equals(size)){if(bluetoothSync!=null)bluetoothSync.wakeForLocalChange();return;}
                if("signoff:pending".equals(size)||"signoff:signed".equals(size)||"signoff:idle".equals(size)){setRoleBorder(size.substring(8));return;}
                if("fullscreen:on".equals(size)||"fullscreen:off".equals(size)){crewFullscreen="fullscreen:on".equals(size);updateBarVisibility();return;}
                int target="extra-large".equals(size)?64:"large".equals(size)?56:"standard".equals(size)?48:0;
                if(target!=0&&target!=touchTarget){touchTarget=target;layoutToolbar();}
            }
        });
        web.postWebMessage(new WebMessage("jiggagrid:touch-size",new WebMessagePort[]{ports[1]}),Uri.parse("https://"+HOST));
    }

    private void layoutToolbar() {
        if(toolbar==null||toolbarButtons==null)return;
        // Always keep primary Sync, Sync Settings and More reachable.
        // On wide tablets place status alongside; on narrower tablets
        // it is one compact row below. Full details are in More.
        Configuration cfg=getResources().getConfiguration();
        boolean inline=cfg.screenWidthDp>=Math.round(900*Math.max(1f,cfg.fontScale));
        int columns=inline?4:3;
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
        GridLayout.LayoutParams statusParams=new GridLayout.LayoutParams(
            GridLayout.spec(inline?0:1,1),GridLayout.spec(inline?3:0,inline?1:3,inline?2f:1f));
        statusParams.width=0;
        statusParams.height=ViewGroup.LayoutParams.WRAP_CONTENT;
        statusParams.setGravity(Gravity.FILL);
        toolbarStatus.setMaxLines(inline?2:1);
        toolbar.addView(toolbarStatus,statusParams);
    }

    private void showMore(){
        new AlertDialog.Builder(this).setTitle("More")
            .setItems(new String[]{"Export backup","Import backup","Export battery history (CSV)","Import match schedule","Sync details","Idle screen dimming"},(dialog,which)->{
                if(which==0)exportBackup();
                else if(which==1)importBackup();
                else if(which==2)exportBatteryHistory();
                else if(which==3)chooseSchedule();
                else if(which==4&&bluetoothSync!=null)bluetoothSync.diagnostics();
                else if(which==5)configureIdleDimming();
            }).setNegativeButton("Close",null).show();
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
            if((request==EXPORT||request==BATTERY_EXPORT||request==CONNECTION_EXPORT) && pendingExport!=null){
                try(OutputStream out=getContentResolver().openOutputStream(uri,"wt")){if(out==null)throw new IOException();out.write(pendingExport.getBytes(StandardCharsets.UTF_8));} pendingExport=null;toast(request==CONNECTION_EXPORT?"Connection test CSV saved":request==BATTERY_EXPORT?"Battery history CSV saved":"Backup saved");
            } else if(request==IMPORT) {
                ByteArrayOutputStream bytes=new ByteArrayOutputStream();
                try(InputStream in=getContentResolver().openInputStream(uri)){if(in==null)throw new IOException();byte[] buf=new byte[8192];int n;while((n=in.read(buf))!=-1){if(bytes.size()+n>MAX_FILE)throw new IOException("Backup too large");bytes.write(buf,0,n);}}
                String json=bytes.toString("UTF-8");
                new JSONObject(json); // validate before invoking the app, and quote as a JS string
                web.evaluateJavascript("window.PitCommandRestore ? window.PitCommandRestore(JSON.parse("+JSONObject.quote(json)+")) : false", response->{if("true".equals(response)){toast("Backup restored");web.reload();}else toast("Invalid or incompatible backup");});
            }
        } catch(Exception e){pendingExport=null;toast(request==CONNECTION_EXPORT?"Could not save connection log":request==BATTERY_EXPORT?"Could not save battery history CSV":"Could not read or write backup");}
    }
    @Override public void onRequestPermissionsResult(int request,String[] permissions,int[] results){
        super.onRequestPermissionsResult(request,permissions,results);
        if(request==BluetoothSync.REQUEST&&bluetoothSync!=null)bluetoothSync.permissionResult();
    }
    @Override protected void onResume(){super.onResume();foreground=true;resetIdle();if(bluetoothSync!=null)bluetoothSync.resume();}
    @Override protected void onPause(){foreground=false;idleHandler.removeCallbacks(idleAction);restoreWindow();touchActive=false;wakeGesture=false;super.onPause();}
    @Override protected void onStop(){if(bluetoothSync!=null)bluetoothSync.pause();super.onStop();}
    @Override protected void onDestroy(){idleHandler.removeCallbacks(idleAction);if(bluetoothSync!=null)bluetoothSync.cancel();if(chooser!=null)chooser.onReceiveValue(null); if(touchSizePort!=null)touchSizePort.close();if(web!=null)web.destroy();super.onDestroy();}
}

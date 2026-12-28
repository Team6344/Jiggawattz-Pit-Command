/*
 * SPDX-License-Identifier: GPL-3.0-only
 * Team 6344 / Yale Jiggawattz, 2026-12-23.
 * Direct paired Bluetooth RFCOMM; no discovery, server, account, or Internet.
 */
package org.team6344.pitcommand;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.ProgressDialog;
import android.bluetooth.*;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.webkit.WebView;
import android.widget.TextView;
import android.widget.Button;
import android.widget.Toast;
import org.json.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.text.DateFormat;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicReference;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.locks.ReentrantLock;

final class BluetoothSync {
    static final int REQUEST=6344;
    private static final UUID SERVICE=UUID.fromString("c6344012-89fa-4da3-a6ab-571e61f06344");
    private static final UUID LAB_SERVICE=UUID.fromString("c6344013-89fa-4da3-a6ab-571e61f06344");
    private static final int MAX_FRAME=2*1024*1024;
    private final Activity activity;
    private final WebView web;
    private final TextView status;
    private final Button syncButton;
    private final Handler main=new Handler(Looper.getMainLooper());
    private final SyncCadence cadence=new SyncCadence();
    private final ConnectionDiagnostics connectionLog=new ConnectionDiagnostics();
    private final JunctionClock junctionClock=new JunctionClock();
    private volatile Session running;
    private volatile HubLoop hub;
    private boolean configureAfterPermission,pollInFlight=false,wakePending=false;
    private volatile boolean foreground=false,autoPausedForConflict=false;
    private volatile PersistentLink spokeLink;
    private boolean pendingManual=false;
    private int reconnectFailures=0;
    private long reconnectAt=0,lastFailureAt=0,lastFullDuration=-1;
    private String lastFailure="";
    private int generation=0;
    private String lastRevision="", stateHint="", lastError="", pollHint="Waiting for app";
    private long lastAttempt=0,lastAuthorityPublish=0;
    private final String localId;
    private final Runnable pollTask=this::poll;
    BluetoothSync(Activity activity,WebView web,TextView status,Button syncButton){
        this.activity=activity;this.web=web;this.status=status;this.syncButton=syncButton;
        String savedId=prefs().getString("peerDisplayId","");
        if(savedId.isEmpty()){savedId=UUID.randomUUID().toString().substring(0,4).toUpperCase(Locale.ROOT);prefs().edit().putString("peerDisplayId",savedId).apply();}
        localId=savedId;
        cadence.reset(prefs().getString("peerAckRevision",""),SystemClock.elapsedRealtime());
        autoPausedForConflict=prefs().getBoolean("peerConflictPending",false);
        updateStatus();
    }
    private SharedPreferences prefs(){return activity.getPreferences(Context.MODE_PRIVATE);}
    private UUID service(){return activity.getPackageName().endsWith(".lab.v2")?LAB_SERVICE:SERVICE;}
    boolean hubMode(){return prefs().getBoolean("peerHubMode",false);}
    private boolean autoMode(){return !hubMode()&&prefs().getBoolean("peerSpoke",false)&&prefs().getBoolean("peerAuto",false);}
    private Set<String> approved(){return new HashSet<>(prefs().getStringSet("peerHubApproved",Collections.emptySet()));}
    private boolean spokeMode(){return !hubMode()&&prefs().getBoolean("peerSpoke",false);}
    private long appTime(){return spokeMode()?junctionClock.now(SystemClock.elapsedRealtime(),System.currentTimeMillis()):System.currentTimeMillis();}
    private String clockDetails(){
        if(hubMode())return "Clock: Junction authority (Android clock). Set correct date, time and time zone before the event.";
        if(!spokeMode())return "Clock: local tablet (no Junction configured).";
        if(!junctionClock.known())return "Clock: awaiting Junction; using local tablet time until first valid sample.";
        long now=SystemClock.elapsedRealtime(),offset=appTime()-System.currentTimeMillis();
        return "Clock: Junction"+(junctionClock.stale(now)?" (holdover; no recent sample)":" (synchronized)")+
            "\nOffset from Android: "+String.format(Locale.ROOT,"%+.1f s",offset/1000.0)+
            "\nLast valid sample: "+junctionClock.age(now)/1000+" s ago";
    }
    void publishClock(){
        if(activity.isFinishing()||activity.isDestroyed())return;
        String url=web.getUrl();
        if(url==null||!url.startsWith("https://appassets.androidplatform.net/app/"))return;
        long elapsed=SystemClock.elapsedRealtime();
        boolean known=spokeMode()&&junctionClock.known();
        String source=hubMode()?"junction":spokeMode()?(known?"conduit":"waiting"):"local";
        String data="{epoch:"+appTime()+",source:"+JSONObject.quote(source)+",age:"+(known?junctionClock.age(elapsed):0)+"}";
        lastAuthorityPublish=elapsed;
        web.evaluateJavascript("window.PitCommandNativeClockSample="+data+";if(window.PitCommandClock)window.PitCommandClock(window.PitCommandNativeClockSample)",null);
    }
    private void acceptClock(BluetoothDevice peer,JSONObject frame,long sent,long received){
        long hubReceived=frame.optLong("junctionReceivedMs",-1),hubSent=frame.optLong("junctionSentMs",-1);
        main.post(()->{
            if(!foreground||!spokeMode()||!peer.getAddress().equals(prefs().getString("peerAddress","")))return;
            if(junctionClock.sample(sent,received,hubReceived,hubSent))publishClock();
        });
    }
    private String syncTime(long time){return time==0?"Never synced":DateFormat.getDateTimeInstance(DateFormat.SHORT,DateFormat.MEDIUM).format(new Date(time));}
    private String role(){
        if(hubMode())return "CENTRAL JUNCTION TABLET";
        if(prefs().getBoolean("peerSpoke",false))return "ENERGY CONDUIT TABLET";
        if(prefs().contains("peerAddress"))return prefs().getBoolean("peerListens",false)?"TABLET A":"TABLET B";
        return "UNCONFIGURED";
    }
    private String localName(){
        try{BluetoothAdapter a=adapter();String name=a!=null&&permitted()?a.getName():null;
            if(name!=null&&!name.trim().isEmpty())return name;
        }catch(SecurityException ignored){}
        return Build.MODEL;
    }
    private String peerName(){
        String address=prefs().getString("peerAddress","");
        if(address.isEmpty())return "None";
        String suffix=address.length()>=5?address.substring(address.length()-5):address;
        try{BluetoothAdapter a=adapter();BluetoothDevice d=a!=null&&permitted()?selected(a):null;
            if(d!=null){String name=d.getName();return (name==null||name.trim().isEmpty()?"Paired tablet":name)+" ["+suffix+"]";}
        }catch(SecurityException ignored){}
        return "Remembered tablet ["+suffix+"]";
    }
    private String lastSync(){return syncTime(prefs().getLong("lastPeerSync",0));}
    private String lastCheck(){long time=prefs().getLong("lastPeerCheck",0);return time==0?"None":DateFormat.getTimeInstance(DateFormat.MEDIUM).format(new Date(time));}
    private void updateStatus(){
        String text;
        if(hubMode()){
            syncButton.setText(hub==null?"Start Junction":hub.stopped?"Stopping Junction…":"Stop Junction");
            text=hub==null?"Junction paused":hub.stopped?"Junction stopping":hub.listener.retrying()?hub.listenerHint():hub.active!=null?"Junction syncing":!hub.listener.listening()?"Junction starting":"Junction ready";
            text+=" · "+approved().size()+"/3 approved"+(hub!=null?" · "+hub.connectedCount()+" connected":"");
            if(!stateHint.isEmpty())text+=" · "+stateHint;
        }else{
            syncButton.setText(spokeMode()?"Sync":running!=null&&running.automatic?"Cancel sync":"Sync");
            text=prefs().getBoolean("peerSpoke",false)?(autoMode()?"Auto ON":"Auto OFF")+" · Junction: "+peerName():"Partner: "+peerName();
            if(running!=null||spokeLink!=null&&spokeLink.transaction!=null)text+=" · Syncing…";
            else if(autoPausedForConflict)text+=" · Conflict: tap Sync";
            else if(autoMode())text+=" · "+pollHint;
            else if(!stateHint.isEmpty())text+=" · "+stateHint;
        }
        String full=role()+" · "+localName()+" #"+localId+"\n"+text+" · Check: "+lastCheck()+" · Sync: "+lastSync();
        status.setText(role()+" · "+text+" · Sync: "+lastSync());status.setContentDescription(full);
    }
    void diagnostics(){
        String bluetooth="Unavailable";
        try{BluetoothAdapter a=adapter();if(a!=null)bluetooth=!permitted()?"Permission needed":a.isEnabled()?"On":"Off";}catch(SecurityException ignored){}
        String details="This tablet: "+localName()+" #"+localId+"\nRole: "+role()+"\nBluetooth: "+bluetooth+"\n";
        if(hubMode()){
            details+="Listener: "+(hub==null?"Stopped":hub.stopped?"Stopping":hub.listener.retrying()?hub.listenerHint():hub.listener.listening()?"Ready":"Starting")+"\nApproved: "+approved().size()+"\n";
            details+=connectionLog.listenerSummary(SystemClock.elapsedRealtime())+"\n";
            try{BluetoothAdapter a=adapter();if(a!=null&&permitted())for(BluetoothDevice d:bonded(a))if(approved().contains(d.getAddress()))details+=label(d)+" · "+syncTime(prefs().getLong("peerLast:"+d.getAddress(),0))+"\n";}catch(SecurityException ignored){}
        }else details+="Partner: "+peerName()+"\nAutomatic sync: "+(autoMode()?"Enabled":"Disabled")+"\nScheduler: "+pollHint+"\n";
        details+=clockDetails()+"\n";
        details+="Last check: "+lastCheck()+"\nLast sync: "+lastSync()+"\nLast attempt: "+(lastAttempt==0?"None since opening":syncTime(lastAttempt))+"\nLast error: "+(lastError.isEmpty()?"None since opening":lastError);
        if(spokeMode())details+="\nPersistent link: "+(spokeLink==null?"Disconnected":spokeLink.connected?"Connected":"Connecting")+"\nHeartbeat: 7 s (reconcile every 60 s)";
        details+="\nLast full session: "+(lastFullDuration<0?"None since opening":String.format(Locale.ROOT,"%.2f s",lastFullDuration/1000.0))+"\nMost recent failure: "+(lastFailure.isEmpty()?"None since opening":syncTime(lastFailureAt)+" · "+lastFailure);
        new AlertDialog.Builder(activity).setTitle("Bluetooth sync details").setMessage(details)
            .setPositiveButton("Settings",(d,w)->configure()).setNegativeButton("Close",null).show();
    }
    private BluetoothAdapter adapter(){
        BluetoothManager manager=(BluetoothManager)activity.getSystemService(Context.BLUETOOTH_SERVICE);
        return manager==null?null:manager.getAdapter();
    }
    private boolean permitted(){return Build.VERSION.SDK_INT<31||activity.checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT)==PackageManager.PERMISSION_GRANTED;}
    private ArrayList<BluetoothDevice> bonded(BluetoothAdapter adapter){
        ArrayList<BluetoothDevice> devices=new ArrayList<>(adapter.getBondedDevices());
        devices.sort(Comparator.comparing(BluetoothSync::label));return devices;
    }
    private BluetoothDevice selected(BluetoothAdapter adapter){
        String address=prefs().getString("peerAddress","");
        for(BluetoothDevice d:adapter.getBondedDevices())if(address.equals(d.getAddress()))return d;
        return null;
    }
    void open(){open(false);}
    void configure(){open(true);}
    private void open(boolean configure){
        if(!configure&&hubMode()&&hub!=null){stopHub();return;}
        if(running!=null){
            if(running.automatic){
                if(configure){message("Sync in progress","Wait for the current exchange to finish, then open Sync settings again.");return;}
                running.cancel();
            }
            return;
        }
        if(!permitted()){
            configureAfterPermission=configure;
            activity.requestPermissions(new String[]{Manifest.permission.BLUETOOTH_CONNECT},REQUEST);return;
        }
        try{
            BluetoothAdapter a=adapter();
            if(a==null||!a.isEnabled()){message("Bluetooth unavailable","Turn on Bluetooth in Android settings, then pair the tablets. No Wi-Fi is required.");return;}
            if(configure){
                if(hub!=null){
                    new AlertDialog.Builder(activity).setTitle("Central Junction running")
                        .setMessage("The Central Junction remains available while viewing connection activity. Stop it to change approved Energy Conduit Tablets.\n\n"+clockDetails())
                        .setPositiveButton("Connection test / log",(d,w)->showConnectionTest())
                        .setNeutralButton("Stop Junction",(d,w)->stopHub()).setNegativeButton("Close",null).show();
                    return;
                }
                setup(a);return;
            }
            if(hubMode()){startHub(a);return;}
            BluetoothDevice peer=selected(a);
            if(peer!=null){if(spokeMode())requestManual();else start(a,peer,prefs().getBoolean("peerListens",false),false);return;}
            choosePeer(a,false);
        }catch(SecurityException e){message("Bluetooth permission","Allow Nearby devices access for JiggaGrid in Android settings.");}
    }
    void permissionResult(){if(permitted())open(configureAfterPermission);else message("Sync not enabled","Nearby devices permission was not granted. Your local records are unchanged.");}
    private static String label(BluetoothDevice device){
        String name=device.getName();
        return (name==null||name.trim().isEmpty()?"Paired device":name)+" · "+device.getAddress();
    }
    private void setup(BluetoothAdapter a){
        String auto=autoMode()?"Turn auto-sync off":"Turn auto-sync on";
        CharSequence[] choices=hubMode()?new CharSequence[]{"Manual two-tablet sync","Set up Central Junction Tablet","Set up Energy Conduit Tablet",auto,"View Junction sync history","Clock status","Connection test / log"}:new CharSequence[]{"Manual two-tablet sync","Set up Central Junction Tablet","Set up Energy Conduit Tablet",auto,"View Junction sync history","Clock status"};
        new AlertDialog.Builder(activity).setTitle("Sync settings").setItems(choices,(d,i)->{
            if(i==0)choosePeer(a,false);
            else if(i==1)configureHub(a);
            else if(i==2)choosePeer(a,true);
            else if(i==3){
                if(autoMode()){prefs().edit().putBoolean("peerAuto",false).apply();stopSpoke();stateHint="Automatic sync paused";updateStatus();}
                else if(!hubMode()&&selected(a)!=null&&prefs().getBoolean("peerSpoke",false))confirmAuto();
                else message("Set up Energy Conduit first","Choose Set up Energy Conduit Tablet in Sync Settings, then enable auto-sync.");
            }else if(i==4)showHistory(a);else if(i==6&&hubMode())showConnectionTest();else message("Clock status",clockDetails());
        }).setNegativeButton("Close",null).show();
    }
    private void choosePeer(BluetoothAdapter a,boolean spoke){
        ArrayList<BluetoothDevice> paired=bonded(a);
        if(paired.isEmpty()){message("Pair a tablet first","Pair both tablets in Android Bluetooth settings, then return to Sync settings.");return;}
        if(paired.size()==1){chooseRole(a,paired.get(0),spoke);return;}
        CharSequence[] names=new CharSequence[paired.size()];for(int i=0;i<names.length;i++)names[i]=label(paired.get(i));
        new AlertDialog.Builder(activity).setTitle(spoke?"Choose Central Junction Tablet":"Choose sync partner")
            .setItems(names,(d,i)->chooseRole(a,paired.get(i),spoke)).setNegativeButton("Cancel",null).show();
    }
    private void chooseRole(BluetoothAdapter adapter,BluetoothDevice peer,boolean spoke){
        if(spoke){
            new AlertDialog.Builder(activity).setTitle("Set up Energy Conduit Tablet").setMessage("Central Junction: "+label(peer)+"\n\nTap Sync whenever the Central Junction is ready. Next, choose whether to enable automatic sync.")
                .setPositiveButton("Save",(d,w)->{remember(adapter,peer,false,false);confirmAuto();}).setNegativeButton("Cancel",null).show();return;
        }
        new AlertDialog.Builder(activity).setTitle("One-time sync setup")
            .setMessage("Partner: "+label(peer)+"\n\nChoose Tablet A on one device and Tablet B on the other. Both can edit. After setup, tap Sync on both tablets.")
            .setPositiveButton("Tablet B",(d,w)->remember(adapter,peer,false,true))
            .setNeutralButton("Tablet A",(d,w)->remember(adapter,peer,true,true)).setNegativeButton("Cancel",null).show();
    }
    private void remember(BluetoothAdapter adapter,BluetoothDevice peer,boolean listen,boolean startNow){
        stopSpoke();reconnectFailures=0;reconnectAt=0;
        prefs().edit().putBoolean("peerHubMode",false).putBoolean("peerSpoke",!startNow).putBoolean("peerAuto",false).putBoolean("peerConflictPending",false)
            .putString("peerAddress",peer.getAddress()).putBoolean("peerListens",listen).remove("peerAckRevision").remove("peerJunctionRevision").remove("lastPeerSync").remove("lastPeerCheck").apply();
        junctionClock.clear();publishClock();cadence.reset("",SystemClock.elapsedRealtime());autoPausedForConflict=false;stateHint="";updateStatus();
        if(startNow)start(adapter,peer,listen,false);
    }
    private void confirmAuto(){
        new AlertDialog.Builder(activity).setTitle("Enable automatic sync?")
            .setMessage("Only while JiggaGrid is open. Keep a paired Bluetooth connection open. Saved changes sync immediately; a seven-second heartbeat and one-minute reconciliation protect against missed updates. Conflicts pause auto-sync until you tap Sync. You can turn it off in Sync settings. Enable only where event rules permit.")
            .setPositiveButton("Enable",(d,w)->{
                prefs().edit().putBoolean("peerAuto",true).putBoolean("peerConflictPending",false).apply();
                cadence.reset(prefs().getString("peerAckRevision",""),SystemClock.elapsedRealtime());autoPausedForConflict=false;reconnectAt=0;reconnectFailures=0;stateHint="Auto sync on";pollHint="Waiting for Junction";updateStatus();schedulePoll(0);
            }).setNegativeButton("Cancel",null).show();
    }
    private void configureHub(BluetoothAdapter a){
        ArrayList<BluetoothDevice> devices=bonded(a);
        if(devices.isEmpty()){message("Pair Energy Conduit Tablets first","Pair Energy Conduit Tablets with the Central Junction in Android Bluetooth settings.");return;}
        Set<String> chosen=approved();boolean[] checked=new boolean[devices.size()];CharSequence[] labels=new CharSequence[devices.size()];
        for(int i=0;i<devices.size();i++){BluetoothDevice d=devices.get(i);labels[i]=label(d);checked[i]=chosen.contains(d.getAddress());}
        new AlertDialog.Builder(activity).setTitle("Approve Energy Conduit Tablets (max 3)").setMultiChoiceItems(labels,checked,(d,i,selected)->checked[i]=selected)
            .setPositiveButton("Save",(d,w)->{
                Set<String> addresses=new HashSet<>();for(int i=0;i<devices.size();i++)if(checked[i])addresses.add(devices.get(i).getAddress());
                if(addresses.isEmpty()){message("No approved tablets","Select one or more paired tablets, then save.");return;}
                if(addresses.size()>3){message("Too many tablets","Choose up to three Energy Conduit Tablets for this Central Junction.");return;}
                stopSpoke();
                prefs().edit().putStringSet("peerHubApproved",addresses).putBoolean("peerHubMode",true).putBoolean("peerAuto",false).apply();
                junctionClock.clear();publishClock();stateHint="";updateStatus();message("Central Junction configured","Tap Start Junction. Tap Stop Junction to pause syncing. The Junction stops when JiggaGrid leaves the foreground.");
            }).setNegativeButton("Cancel",null).show();
    }
    private static String diagnosticLabel(BluetoothDevice device){
        String address=device.getAddress();String suffix=address.length()>=5?address.substring(address.length()-5):address;
        try{String name=device.getName();return (name==null||name.trim().isEmpty()?"Paired tablet":name)+" ["+suffix+"]";}catch(SecurityException e){return "Paired tablet ["+suffix+"]";}
    }
    private Map<String,String> diagnosticPeers(){
        Map<String,String> result=new TreeMap<>();
        for(String address:approved())result.put(address,"Paired tablet ["+address.substring(Math.max(0,address.length()-5))+"]");
        try{BluetoothAdapter a=adapter();if(a!=null&&permitted())for(BluetoothDevice d:bonded(a))if(result.containsKey(d.getAddress()))result.put(d.getAddress(),diagnosticLabel(d));}catch(SecurityException ignored){}
        return result;
    }
    void showConnectionTest(){
        if(!hubMode()||!foreground)return;
        android.widget.LinearLayout panel=new android.widget.LinearLayout(activity);panel.setOrientation(android.widget.LinearLayout.VERTICAL);
        int pad=(int)(16*activity.getResources().getDisplayMetrics().density);panel.setPadding(pad,pad,pad,pad);
        TextView details=new TextView(activity);details.setTextIsSelectable(true);
        android.widget.ScrollView scroll=new android.widget.ScrollView(activity);scroll.addView(details);
        panel.addView(scroll,new android.widget.LinearLayout.LayoutParams(-1,0,1));
        Button record=new Button(activity);record.setAllCaps(false);panel.addView(record);
        Button export=new Button(activity);export.setAllCaps(false);export.setText("Export test log (CSV)");panel.addView(export);
        AlertDialog dialog=new AlertDialog.Builder(activity).setTitle("Junction connection test").setView(panel).setNegativeButton("Close",null).create();
        Runnable refresh=new Runnable(){public void run(){
            if(!dialog.isShowing())return;
            details.setText((hub==null?"Junction stopped — return to dashboard to Start Junction.\n":"Junction "+hub.connectedCount()+"/"+approved().size()+" linked. "+(hub.stopped?"Stopping":hub.listener.retrying()?hub.listenerHint():hub.listener.listening()?"Listener ready":"Listener starting")+"\n")+connectionLog.summary(SystemClock.elapsedRealtime(),diagnosticPeers()));
            record.setText(connectionLog.recording()?"Stop test":connectionLog.hasLog()?"Start new test (replaces previous log)":"Start test");
            record.setEnabled(hub!=null||connectionLog.recording());
            export.setEnabled(connectionLog.hasLog()&&!connectionLog.recording());
            main.postDelayed(this,1000);
        }};
        record.setOnClickListener(v->{
            long now=SystemClock.elapsedRealtime(),wall=System.currentTimeMillis();
            if(connectionLog.recording())connectionLog.stop(now,wall);else if(hub!=null){
                if(connectionLog.hasLog())new AlertDialog.Builder(activity).setTitle("Replace previous test?").setMessage("Export your previous CSV first if needed.").setNegativeButton("Cancel",null).setPositiveButton("Start new test",(d,w)->connectionLog.start(SystemClock.elapsedRealtime(),System.currentTimeMillis(),approved())).show();
                else connectionLog.start(now,wall,approved());
            }
        });
        export.setOnClickListener(v->{if(!connectionLog.recording()&&connectionLog.hasLog())
            new AlertDialog.Builder(activity).setTitle("Save connection log").setMessage("The file picker may pause the Junction. Start it again after saving. The log is local and contains tablet labels and connection events, not pit records.").setNegativeButton("Cancel",null).setPositiveButton("Export",(d,w)->{if(activity instanceof MainActivity)((MainActivity)activity).exportConnectionLog(connectionLog.export());}).show();
        });
        dialog.setOnDismissListener(d->main.removeCallbacks(refresh));dialog.show();
        if(dialog.getWindow()!=null)dialog.getWindow().setLayout(-1,-1);
        refresh.run();
    }
    private void showHistory(BluetoothAdapter a){
        StringBuilder history=new StringBuilder();
        for(BluetoothDevice d:bonded(a))if(approved().contains(d.getAddress())){
            long t=prefs().getLong("peerLast:"+d.getAddress(),0);
            history.append(label(d)).append("\n").append(syncTime(t));
            if(t==0||System.currentTimeMillis()-t>300000)history.append(" · Stale / no recent sync");
            String error=prefs().getString("peerError:"+d.getAddress(),"");
            if(!error.isEmpty())history.append("\n").append(error);
            history.append("\n\n");
        }
        message("Junction sync history",history.length()==0?"No approved Energy Conduit Tablets.":history.toString().trim());
    }
    private void message(String title,String body){
        if(foreground&&!activity.isFinishing())new AlertDialog.Builder(activity).setTitle(title).setMessage(body).setPositiveButton("OK",null).show();
    }
    private void schedulePoll(long delay){main.removeCallbacks(pollTask);if(foreground)main.postDelayed(pollTask,delay);}
    void wakeForLocalChange(){
        if(!foreground)return;
        if(hubMode()){if(hub!=null)schedulePoll(0);return;}
        if(!spokeMode()||!autoMode())return;
        PersistentLink link=spokeLink;
        if(link!=null)link.wake();else schedulePoll(0);
    }
    void resume(){foreground=true;generation++;reconnectAt=0;publishClock();schedulePoll(0);updateStatus();}
    void pause(){
        foreground=false;generation++;pollInFlight=false;wakePending=false;main.removeCallbacks(pollTask);
        if(connectionLog.recording())connectionLog.stop(SystemClock.elapsedRealtime(),System.currentTimeMillis());
        stopSpoke();stopHub();Session s=running;if(s!=null)s.cancel();
    }
    void cancel(){pause();}
    private void recordFailure(String reason){
        lastError=lastFailure=reason;lastFailureAt=appTime();
    }
    private void stopSpoke(){
        PersistentLink link=spokeLink;spokeLink=null;pendingManual=false;
        if(link!=null)link.stop();
    }
    private void requestManual(){
        PersistentLink link=spokeLink;
        if(link!=null&&!link.stopped){link.manual.set(true);link.wake();return;}
        pendingManual=true;reconnectAt=0;reconnectFailures=0;schedulePoll(0);
    }
    private void poll(){
        if(!foreground)return;
        schedulePoll(PersistentCadence.HEARTBEAT_MS);
        if(hubMode()){
            if(SystemClock.elapsedRealtime()-lastAuthorityPublish>=2400)publishClock();
            HubLoop owner=hub;
            if(owner!=null&&owner.listener.retrying()){updateStatus();schedulePoll(Math.max(100,Math.min(1000,owner.listener.retryRemaining())));}
            if(owner!=null)for(PersistentLink link:owner.links.values())link.checkIdle();
            if(owner!=null&&!pollInFlight){
                final int g=generation;pollInFlight=true;
                web.evaluateJavascript("window.PitCommandPeerInfo ? JSON.stringify(window.PitCommandPeerInfo()) : null",raw->{
                    if(g!=generation)return;pollInFlight=false;
                    if(!foreground||hub!=owner)return;
                    try{
                        Object value=new JSONTokener(raw==null?"null":raw).nextValue();
                        if(value instanceof String){
                            JSONObject reply=new JSONObject((String)value);
                            if(reply.optBoolean("ok"))owner.announce(reply.getJSONObject("value").getString("revision"));
                        }
                    }catch(Exception ignored){}
                    if(wakePending){wakePending=false;schedulePoll(0);}
                });
            }else if(owner!=null&&pollInFlight)wakePending=true;
            return;
        }
        if(!spokeMode()||running!=null)return;
        if(spokeLink!=null){spokeLink.checkIdle();return;} // worker owns event wakes and heartbeat
        if((!autoMode()||autoPausedForConflict)&&!pendingManual)return;
        if(!permitted()){pollHint="Nearby devices permission missing";updateStatus();return;}
        long now=SystemClock.elapsedRealtime();
        if(now<reconnectAt){pollHint="Reconnect in "+((reconnectAt-now+999)/1000)+" s";updateStatus();schedulePoll(reconnectAt-now);return;}
        try{
            BluetoothAdapter a=adapter();BluetoothDevice peer=a!=null&&a.isEnabled()?selected(a):null;
            if(peer==null){
                recordFailure("Bluetooth off or remembered partner not paired");
                reconnectAt=now+PersistentCadence.reconnectDelay(++reconnectFailures);pollHint="Bluetooth unavailable";updateStatus();schedulePoll(reconnectAt-now);return;
            }
            PersistentLink link=new PersistentLink(a,peer,null,null);link.manual.set(pendingManual);
            pendingManual=false;spokeLink=link;pollHint="Connecting to Junction";updateStatus();
            new Thread(link,"pit-persistent-conduit").start();
        }catch(Exception e){recordFailure(e.getMessage()==null?"Could not open Bluetooth":e.getMessage());reconnectAt=now+PersistentCadence.reconnectDelay(++reconnectFailures);schedulePoll(reconnectAt-now);updateStatus();}
    }
    private void start(BluetoothAdapter adapter,BluetoothDevice peer,boolean listen,boolean automatic){
        if(running!=null||hub!=null||!foreground)return;
        lastAttempt=appTime();pollHint="Connecting";Session session=new Session(adapter,peer,listen,automatic,false,null);
        if(automatic&&cadence.canProbe(lastRevision,SystemClock.elapsedRealtime()))
            session.knownJunctionRevision=prefs().getString("peerJunctionRevision","");
        running=session;updateStatus();
        if(!automatic){
            session.progress=ProgressDialog.show(activity,"JiggaGrid sync","Connecting to paired tablet…",true,true,d->session.cancel());
            session.progress.setCanceledOnTouchOutside(false);
        }
        session.watchdog=()->session.cancel();main.postDelayed(session.watchdog,automatic?25000:180000);
        new Thread(session,"pit-bluetooth-sync").start();
    }
    private void startHub(BluetoothAdapter a){
        if(hub!=null||running!=null||!foreground)return;
        Set<String> allowed=approved();
        if(allowed.isEmpty()){message("Set up Central Junction first","Open Sync Settings and approve paired Energy Conduit Tablets.");return;}
        if(allowed.size()>3){message("Too many tablets","Open Sync Settings and approve no more than three Energy Conduit Tablets.");return;}
        publishClock();stateHint="";HubLoop loop=new HubLoop(a,allowed);hub=loop;updateStatus();new Thread(loop,"pit-bluetooth-hub").start();schedulePoll(0);
    }
    private void stopHub(){
        HubLoop loop=hub;if(loop!=null){loop.stop();stateHint="";updateStatus();}
    }
    private final class HubLoop implements Runnable {
        final BluetoothAdapter adapter;final Set<String> allowed;
        final ConcurrentHashMap<String,PersistentLink> links=new ConcurrentHashMap<>();
        final ReentrantLock mergeGate=new ReentrantLock(true);
        volatile boolean stopped;volatile Session active;
        final JunctionListener<BluetoothSocket> listener;
        volatile String revision="";
        HubLoop(BluetoothAdapter adapter,Set<String> allowed){
            this.adapter=adapter;this.allowed=allowed;
            listener=new JunctionListener<>(new JunctionListener.Driver<BluetoothSocket>(){
                public JunctionListener.Acceptor<BluetoothSocket> open()throws Exception{
                    if(!permitted())throw new IOException("Nearby devices permission missing");
                    if(!adapter.isEnabled())throw new IOException("Bluetooth is off");
                    BluetoothServerSocket server=adapter.listenUsingRfcommWithServiceRecord("JiggaGrid persistent sync",service());
                    return new JunctionListener.Acceptor<BluetoothSocket>(){
                        public BluetoothSocket accept()throws IOException{return server.accept();}
                        public void close()throws IOException{server.close();}
                    };
                }
                public void attempting(){main.post(()->{if(hub==HubLoop.this&&!stopped&&foreground){
                    connectionLog.listenerAttempt(SystemClock.elapsedRealtime(),System.currentTimeMillis());updateStatus();
                }});}
                public void listening(){main.post(()->{if(hub==HubLoop.this&&!stopped&&foreground){
                    connectionLog.listenerReady(SystemClock.elapsedRealtime(),System.currentTimeMillis());updateStatus();schedulePoll(0);
                }});}
                public void accepted(BluetoothSocket incoming)throws Exception{acceptPeer(incoming);}
                public void peerFailure(BluetoothSocket incoming,Exception error){
                    final String reason="Incoming Conduit rejected: "+(error.getMessage()==null?"Peer setup failed":error.getMessage());
                    main.post(()->{if(hub==HubLoop.this&&!stopped&&foreground){
                        connectionLog.listenerPeerFailure(SystemClock.elapsedRealtime(),System.currentTimeMillis(),reason);
                        recordFailure(reason);updateStatus();
                    }});
                }
                public void recovering(String stage,Exception error,long delay){
                    final String reason=stage+": "+(error.getMessage()==null?"Bluetooth listener stopped":error.getMessage());
                    main.post(()->{if(hub==HubLoop.this&&!stopped&&foreground){
                        connectionLog.listenerRetry(SystemClock.elapsedRealtime(),System.currentTimeMillis(),reason,delay);
                        recordFailure(reason);updateStatus();schedulePoll(0);
                    }});
                }
            });
        }
        String listenerHint(){return "Junction listener retry in "+((listener.retryRemaining()+999)/1000)+" s";}
        int connectedCount(){int count=0;for(PersistentLink link:links.values())if(link.connected)count++;return count;}
        void announce(String next){
            if(next==null||next.isEmpty()||next.equals(revision))return;
            revision=next;for(PersistentLink link:links.values())link.notice(next);
        }
        void acceptPeer(BluetoothSocket incoming)throws Exception{
            if(stopped||!foreground){incoming.close();return;}
            BluetoothDevice peer=incoming.getRemoteDevice();
            if(!allowed.contains(peer.getAddress())||peer.getBondState()!=BluetoothDevice.BOND_BONDED){
                incoming.close();main.post(()->{if(hub==this&&!stopped&&foreground){
                    String reason="Unapproved or unpaired tablet rejected";
                    connectionLog.listenerPeerFailure(SystemClock.elapsedRealtime(),System.currentTimeMillis(),reason);
                    recordFailure(reason);stateHint="Unapproved tablet rejected";updateStatus();
                }});return;
            }
            String address=peer.getAddress();PersistentLink link=new PersistentLink(adapter,peer,this,incoming);
            PersistentLink old=links.put(address,link);
            try{
                if(old!=null)old.stop();
                if(stopped||!foreground){links.remove(address,link);link.stop();return;}
                new Thread(link,"pit-persistent-junction-peer").start();
            }catch(Exception error){links.remove(address,link);link.stop();throw error;}
        }
        void stop(){
            stopped=true;listener.stop();
            for(PersistentLink link:links.values())link.stop();
        }
        public void run(){
            try{listener.run();}
            finally{
                stop();
                main.post(()->{if(hub==this){hub=null;stateHint="";updateStatus();}});
            }
        }
    }
    /**
     * One authenticated RFCOMM connection per approved peer. The reader
     * demultiplexes heartbeat/notices; one worker exchanges causal snapshots.
     * The Junction grants only one transaction at a time across all peers,
     * and no Bluetooth write is done on the UI thread.
     */
    private final class PersistentLink implements Runnable {
        final BluetoothAdapter adapter;final BluetoothDevice peer;final HubLoop owner;
        final boolean hubSide;
        final long diagnosticToken;
        final AtomicBoolean manual=new AtomicBoolean();
        final PersistentCadence policy=new PersistentCadence();
        volatile BluetoothSocket socket;
        volatile PersistentWire wire;
        volatile Session transaction;
        volatile boolean stopped=false,connected=false,conflict=false;
        volatile String stopReason="";
        final AtomicReference<String> incomingRevision=new AtomicReference<>("");
        volatile String outgoingRevision="",pingId="";
        volatile long pingSent=0;
        String sentNotice="";
        // Per-socket, per-direction caches: NEVER reused across reconnects.
        boolean deltaCapable=false;
        JSONObject sentBaseline,receivedBaseline;
        String sentBaselineId="",receivedBaselineId="";
        PersistentLink(BluetoothAdapter a,BluetoothDevice p,HubLoop owner,BluetoothSocket accepted){
            adapter=a;peer=p;this.owner=owner;hubSide=owner!=null;socket=accepted;
            diagnosticToken=hubSide?connectionLog.accepted(p.getAddress(),diagnosticLabel(p),SystemClock.elapsedRealtime(),System.currentTimeMillis()):0;
        }
        void wake(){PersistentWire w=wire;if(w!=null)w.wake();}
        // Independent supervisor also detects an idle Bluetooth write stuck
        // in the OS. Do not time out a granted/manual conflict transaction.
        void checkIdle(){
            PersistentWire w=wire;
            if(!stopped&&w!=null&&transaction==null&&w.idleMs()>=PersistentCadence.DEAD_MS+PersistentCadence.HEARTBEAT_MS){
                stopReason=(hubSide?"Conduit":"Junction")+" heartbeat timed out";
                recordFailure(stopReason);
                stop();
            }
        }
        void notice(String revision){outgoingRevision=revision;wake();}
        boolean alive(){return !stopped&&foreground&&(hubSide?!owner.stopped:true);}
        void stop(){
            stopped=true;Session s=transaction;if(s!=null)s.cancel();
            PersistentWire w=wire;if(w!=null)w.close();
            BluetoothSocket sock=socket;if(sock!=null)try{sock.close();}catch(IOException ignored){}
        }
        JSONObject packet(String type)throws JSONException{return new JSONObject().put("type",type);}
        void send(JSONObject frame)throws Exception{
            if(!alive()||wire==null)throw new IOException("Connection closed");
            wire.send(frame.toString());
        }
        JSONObject response(long timeout)throws Exception{
            return new JSONObject(wire.receive(timeout));
        }
        void refreshStatus(String hint){
            main.post(()->{if(hubSide?hub==owner&&owner.links.get(peer.getAddress())==this:spokeLink==this){if(!hubSide)pollHint=hint;updateStatus();}});
        }
        // Reader thread consumes control messages; everything else is queued
        // for the worker/session transaction in original wire order.
        boolean control(String raw)throws Exception{
            JSONObject frame=new JSONObject(raw);String type=frame.optString("type");
            if("notice".equals(type)&&!hubSide){
                String value=frame.optString("revision","");
                if(value.isEmpty()||value.length()>128)throw new IOException("Invalid revision notice");
                incomingRevision.set(value);wake();return true;
            }
            if("ping".equals(type)&&hubSide){
                long received=System.currentTimeMillis();
                send(packet("pong").put("id",frame.optString("id","")).put("revision",owner.revision).put("junctionReceivedMs",received).put("junctionSentMs",System.currentTimeMillis()));
                connectionLog.heartbeat(peer.getAddress(),diagnosticToken,SystemClock.elapsedRealtime(),System.currentTimeMillis());
                main.post(()->{if(hub==owner){prefs().edit().putLong("lastPeerCheck",appTime()).apply();updateStatus();}});return true;
            }
            if("pong".equals(type)&&!hubSide){
                if(frame.optString("id","").equals(pingId)){
                    acceptClock(peer,frame,pingSent,SystemClock.elapsedRealtime());
                    String revision=frame.optString("revision","");
                    if(!revision.isEmpty()&&revision.length()<=128&&!revision.equals(incomingRevision.getAndSet(revision)))wake();
                    main.post(()->{if(spokeLink==this){prefs().edit().putLong("lastPeerCheck",appTime()).apply();updateStatus();}});
                }
                return true;
            }
            return false;
        }
        void flushNotice()throws Exception{
            String latest=outgoingRevision;
            if(!latest.isEmpty()&&!latest.equals(sentNotice)){
                send(packet("notice").put("revision",latest));sentNotice=latest;
            }
        }
        @Override public void run(){
            String error="";
            try{
                if(!hubSide){
                    socket=peer.createRfcommSocketToServiceRecord(service());
                    if(!alive())throw new IOException("Connection cancelled");
                    // Android connect can block; closing the socket releases it.
                    Runnable deadline=()->{if(!connected&&wire==null){BluetoothSocket s=socket;if(s!=null)try{s.close();}catch(IOException ignored){}}};
                    main.postDelayed(deadline,12000);
                    try{socket.connect();}finally{main.removeCallbacks(deadline);}
                }
                if(!alive())throw new IOException("Connection cancelled");
                wire=new PersistentWire(socket.getInputStream(),socket.getOutputStream(),socket,this::control,
                    (tx,raw,bytes)->{
                        if(hubSide){
                            String type="";try{type=new JSONObject(raw).optString("type");}catch(JSONException ignored){}
                            connectionLog.frame(peer.getAddress(),diagnosticToken,tx,type,bytes);
                        }
                    });wire.start();
                if(hubSide){
                    JSONObject hello=response(12000);
                    if(!"persistent-hello".equals(hello.optString("type")))throw new IOException("Update all tablets to a compatible JiggaGrid sync version");
                    deltaCapable=hello.optInt("deltaProtocol",0)==1;
                    send(packet("persistent-ready").put("deltaProtocol",deltaCapable?1:0));connected=true;connectionLog.connected(peer.getAddress(),diagnosticToken,SystemClock.elapsedRealtime(),System.currentTimeMillis());notice(owner.revision);refreshStatus("Connected");
                    hubLoop();
                }else{
                    send(packet("persistent-hello").put("deltaProtocol",1));
                    JSONObject ready=response(12000);
                    deltaCapable=ready.optInt("deltaProtocol",0)==1;
                    if(!"persistent-ready".equals(ready.optString("type")))throw new IOException("Update the Junction to a compatible JiggaGrid sync version");
                    connected=true;refreshStatus("Connected · waiting for changes");conduitLoop();
                }
            }catch(Exception e){if(!stopped)error=e.getMessage()==null?"Connection interrupted":e.getMessage();}
            finally{
                connected=false;stop();final String reason=error.isEmpty()?stopReason:error;
                if(hubSide){
                    connectionLog.disconnected(peer.getAddress(),diagnosticToken,SystemClock.elapsedRealtime(),System.currentTimeMillis(),reason);
                    owner.links.remove(peer.getAddress(),this);
                    main.post(()->{if(hub==owner){if(!reason.isEmpty()){recordFailure(reason);prefs().edit().putString("peerError:"+peer.getAddress(),reason).apply();}updateStatus();}});
                }else main.post(()->{
                    if(spokeLink!=this)return;spokeLink=null;
                    if(!reason.isEmpty())recordFailure(reason);
                    if(conflict){autoPausedForConflict=true;prefs().edit().putBoolean("peerConflictPending",true).apply();pollHint="Review conflict";}
                    else if(autoMode()&&foreground){
                        // A fast first retry, then bounded exponential reconnect.
                        reconnectAt=SystemClock.elapsedRealtime()+PersistentCadence.reconnectDelay(++reconnectFailures);
                        pollHint="Reconnect in "+((reconnectAt-SystemClock.elapsedRealtime()+999)/1000)+" s";
                        schedulePoll(Math.max(0,reconnectAt-SystemClock.elapsedRealtime()));
                    }else {pollHint="Disconnected";if(!reason.isEmpty()&&foreground)message("Sync not confirmed",reason+"\n\nLocal records are preserved. Reconnect and Sync again.");}
                    if(pendingManual)schedulePoll(0);
                    updateStatus();
                });
            }
        }
        void hubLoop()throws Exception{
            while(alive()&&!wire.isClosed()){
                flushNotice();
                String raw=wire.next(PersistentCadence.HEARTBEAT_MS);
                if(raw==null||raw.isEmpty()){
                    if(wire.idleMs()>=PersistentCadence.DEAD_MS)throw new IOException("Conduit heartbeat lost");
                    continue;
                }
                JSONObject request=new JSONObject(raw);
                if(!"sync-request".equals(request.optString("type")))throw new IOException("Unexpected Junction request");
                boolean automatic=request.optBoolean("automatic",true);
                if(!owner.mergeGate.tryLock(5,TimeUnit.SECONDS)){send(packet("sync-busy"));continue;}
                try{
                    if(!alive())throw new IOException("Junction stopped");
                    Session session=new Session(adapter,peer,true,false,true,socket);session.persistentWire=wire;session.link=this;
                    transaction=session;owner.active=session;refreshStatus("Syncing");
                    send(packet("sync-granted"));
                    runExchange(session,automatic);
                    // A committed snapshot may have changed Junction records.
                    // Wake all peers via the actual persisted revision.
                    main.post(()->{if(hub==owner)schedulePoll(0);});
                }finally{transaction=null;owner.active=null;owner.mergeGate.unlock();refreshStatus("Connected");}
            }
            if(alive()&&wire.isClosed())throw new IOException(wire.failureReason());
        }
        void conduitLoop()throws Exception{
            long nextPing=0;
            while(alive()&&!wire.isClosed()){
                if(!autoMode()&&!manual.get())break;
                long now=SystemClock.elapsedRealtime();
                if(wire.idleMs()>=PersistentCadence.DEAD_MS)throw new IOException("Junction heartbeat lost");
                if(now>=nextPing){
                    pingSent=now;pingId=Long.toString(now);send(packet("ping").put("id",pingId));
                    nextPing=now+PersistentCadence.HEARTBEAT_MS;
                }
                Session probe=new Session(adapter,peer,false,true,false,socket);probe.persistentWire=wire;
                JSONObject info=probe.resultObject("PitCommandPeerInfo");
                String local=info.getString("revision");boolean editing=info.getBoolean("editing");
                boolean manualNow=manual.getAndSet(false);
                if(policy.needsMerge(local,incomingRevision.get(),editing,autoPausedForConflict,manualNow,now)){
                    String noticeBefore=incomingRevision.get();
                    send(packet("sync-request").put("automatic",!manualNow));
                    JSONObject grant=response(12000);
                    if("sync-busy".equals(grant.optString("type"))){
                        if(manualNow)manual.set(true);refreshStatus("Junction busy · retry");
                        wire.next(1000);continue;
                    }
                    if(!"sync-granted".equals(grant.optString("type")))throw new IOException("Invalid sync grant");
                    Session session=new Session(adapter,peer,false,!manualNow,false,socket);session.persistentWire=wire;session.link=this;
                    transaction=session;refreshStatus("Syncing");
                    try{runExchange(session,!manualNow);}
                    finally{transaction=null;}
                    policy.committed(session.committedRevision,session.remoteCommittedRevision,SystemClock.elapsedRealtime());
                    // Do not swallow a notice that arrived after the snapshot.
                    incomingRevision.compareAndSet(noticeBefore,policy.hubAck());
                    main.post(()->{if(spokeLink==this){autoPausedForConflict=false;reconnectFailures=0;prefs().edit().putBoolean("peerConflictPending",false).apply();updateStatus();}});
                    if(!autoMode()&&!manual.get())break;
                    refreshStatus("Connected · watching for changes");
                    // Read records again after each exchange; a local save may
                    // have happened while the transaction was in flight.
                    continue;
                }
                refreshStatus(editing?"Connected · editing":autoPausedForConflict?"Connected · review conflict":"Connected · watching for changes");
                String unexpected=wire.next(Math.max(1,nextPing-SystemClock.elapsedRealtime()));
                if(unexpected!=null&&!unexpected.isEmpty())throw new IOException("Unexpected Conduit frame");
            }
            if(alive()&&wire.isClosed())throw new IOException(wire.failureReason());
        }
        void runExchange(Session session,boolean automatic)throws Exception{
            long started=SystemClock.elapsedRealtime();
            main.post(()->{if(hubSide?hub==owner:spokeLink==this){lastAttempt=appTime();updateStatus();}});
            Runnable watchdog=()->session.cancel();
            main.postDelayed(watchdog,automatic?25000:180000);
            try{
                JSONObject local=session.resultObject("PitCommandPeerCapture");
                session.exchange(null,null,local,null);
                if(deltaCapable){
                    // Both durable commits completed. The final baseline ACK is
                    // ordered before any next request; failure tears down socket.
                    sentBaseline=local;receivedBaseline=session.receivedSnapshot;
                    sentBaselineId=session.sentSnapshotId;receivedBaselineId=session.receivedSnapshotId;
                }
                final long duration=SystemClock.elapsedRealtime()-started;
                if(hubSide)connectionLog.sync(peer.getAddress(),diagnosticToken,SystemClock.elapsedRealtime(),System.currentTimeMillis(),duration);
                main.post(()->{
                    if(hubSide?hub!=owner:spokeLink!=this)return;
                    SharedPreferences.Editor edit=prefs().edit().putLong("lastPeerCheck",appTime()).putLong("lastPeerSync",appTime()).putLong("peerLast:"+peer.getAddress(),appTime()).remove("peerError:"+peer.getAddress());
                    if(!hubSide)edit.putString("peerAckRevision",session.committedRevision).putString("peerJunctionRevision",session.remoteCommittedRevision).putBoolean("peerConflictPending",false);
                    edit.apply();lastFullDuration=duration;lastError="";stateHint="";updateStatus();
                    if(!hubSide&&!automatic&&foreground)Toast.makeText(activity,"Sync complete · both tablets up to date",Toast.LENGTH_SHORT).show();
                });
            }catch(Exception e){
                String detail=e.getMessage()==null?"Exchange interrupted":e.getMessage();
                if(session.needsReview||detail.contains("Conflict")||detail.contains("conflict")||detail.contains("Duplicate match")){
                    conflict=true;try{send(packet("conflict"));}catch(Exception ignored){}
                }
                if(!hubSide&&!automatic&&!conflict&&autoMode())main.post(()->{if(foreground)message("Sync not confirmed",detail+"\n\nSaved local records are retained; retry.");});
                // Discard remaining frames on this socket after any failed
                // transaction. Reconnect and fully reconcile the durable data.
                throw e;
            }finally{main.removeCallbacks(watchdog);}
        }
    }
    private final class Session implements Runnable {
        final BluetoothAdapter adapter; final BluetoothDevice peer; final boolean listen,automatic,hubSession;
        volatile boolean cancelled=false,applied=false,remoteAuto=false,needsReview=false;
        String committedRevision="",knownJunctionRevision="",remoteCommittedRevision="";
        PersistentWire persistentWire;
        PersistentLink link;
        String sentSnapshotId="",receivedSnapshotId="";
        JSONObject receivedSnapshot;
        boolean useDelta(){return link!=null&&link.deltaCapable;}
        JSONObject snapshotFrame(JSONObject local,boolean auto)throws Exception{
            JSONObject full=packet("snapshot").put("state",local).put("automatic",auto);
            if(!useDelta())return full;
            sentSnapshotId=UUID.randomUUID().toString();
            full.put("snapshotId",sentSnapshotId);
            if(!auto||link.sentBaseline==null||link.sentBaselineId.isEmpty())return full;
            // A capture can have a new causal clock even when values appear unchanged.
            JSONObject delta;
            try{delta=resultObject("PitCommandPeerDelta",link.sentBaseline,local);}
            catch(Exception e){check();return full;}
            JSONObject patch=packet("snapshot-delta").put("snapshotId",sentSnapshotId)
                .put("baseId",link.sentBaselineId).put("delta",delta).put("automatic",auto);
            // Tiny or highly changed states can cost less when sent in full.
            return patch.toString().getBytes(StandardCharsets.UTF_8).length<full.toString().getBytes(StandardCharsets.UTF_8).length?patch:full;
        }
        JSONObject decodeSnapshot(JSONObject frame,boolean auto)throws Exception{
            String type=frame.optString("type");
            if("snapshot".equals(type))receivedSnapshot=frame.getJSONObject("state");
            else if("snapshot-delta".equals(type)&&useDelta()&&auto){
                if(link.receivedBaseline==null||!link.receivedBaselineId.equals(frame.optString("baseId"))||link.receivedBaselineId.isEmpty())
                    throw new IOException("Snapshot baseline expired; reconnect for full reconciliation");
                receivedSnapshot=resultObject("PitCommandPeerExpand",link.receivedBaseline,frame.getJSONObject("delta"));
            }else throw new IOException("Invalid snapshot type; reconnect for full reconciliation");
            if(useDelta()){
                receivedSnapshotId=frame.optString("snapshotId","");
                if(receivedSnapshotId.isEmpty()||receivedSnapshotId.length()>128)throw new IOException("Invalid snapshot token");
            }
            return receivedSnapshot;
        }
        JSONObject snapshotResponse(DataInputStream in)throws Exception{
            JSONObject frame=recv(in);
            if("conflict".equals(frame.optString("type"))){needsReview=true;throw new IOException("Conflict requires manual sync");}
            return frame;
        }
        boolean probeOnly=false;
        long firstReceivedMs=0;
        volatile BluetoothServerSocket server; volatile BluetoothSocket socket;
        volatile AlertDialog question; volatile CountDownLatch questionLatch;
        ProgressDialog progress; Runnable watchdog;
        Session(BluetoothAdapter a,BluetoothDevice p,boolean l,boolean automatic,boolean hubSession,BluetoothSocket accepted){adapter=a;peer=p;listen=l;this.automatic=automatic;this.hubSession=hubSession;socket=accepted;}
        void check() throws IOException {if(cancelled||persistentWire!=null&&persistentWire.isClosed())throw new IOException("Sync cancelled, disconnected or timed out");}
        void close(){
            if(persistentWire!=null)persistentWire.close();
            BluetoothSocket s=socket;if(s!=null)try{s.close();}catch(IOException ignored){}
            BluetoothServerSocket b=server;if(b!=null)try{b.close();}catch(IOException ignored){}
        }
        void cancel(){
            cancelled=true;close();
            CountDownLatch latch=questionLatch;if(latch!=null)latch.countDown();
            main.post(()->{if(question!=null){question.dismiss();question=null;}});
        }
        void progress(String message){main.post(()->{if(progress!=null&&progress.isShowing())progress.setMessage(message);});}
        BluetoothSocket connect() throws Exception {
            check();
            if(hubSession){return socket;}
            if(listen){
                server=adapter.listenUsingRfcommWithServiceRecord("JiggaGrid Sync",service());
                check();
                BluetoothSocket incoming=server.accept(90000);
                socket=incoming; check();
                if(!peer.getAddress().equals(incoming.getRemoteDevice().getAddress()))throw new IOException("Rejected a different paired device");
                server.close();server=null;
            }else{
                // Students may press either tablet first. Retry while the
                // other tablet opens its paired listener, but never scan or
                // connect to any other device.
                long deadline=SystemClock.elapsedRealtime()+(automatic?10000:45000);
                while(true){
                    check();
                    socket=peer.createRfcommSocketToServiceRecord(service());
                    try{check();socket.connect();check();break;}
                    catch(IOException error){
                        try{socket.close();}catch(IOException ignored){}
                        socket=null;check();
                        if(SystemClock.elapsedRealtime()>=deadline)throw new IOException("Other tablet did not respond. Check that the Central Junction is running or, in manual two-tablet mode, tap Sync on both tablets. Open Sync Settings to check setup.",error);
                        progress("Waiting for the other tablet to tap Sync…");
                        Thread.sleep(1500);
                    }
                }
            }
            return socket;
        }
        JSONObject js(String function,Object... args) throws Exception {
            check();
            StringBuilder code=new StringBuilder("JSON.stringify(window.").append(function).append("(");
            for(int i=0;i<args.length;i++){if(i>0)code.append(",");code.append("JSON.parse(").append(JSONObject.quote(args[i] instanceof String?JSONObject.quote((String)args[i]):args[i].toString())).append(")");}
            code.append("))");
            AtomicReference<String> result=new AtomicReference<>();CountDownLatch done=new CountDownLatch(1);
            main.post(()->{if(cancelled||activity.isFinishing()||!foreground){done.countDown();return;}web.evaluateJavascript(code.toString(),json->{
                result.set(json);
                if("PitCommandPeerApplyLive".equals(function)){
                    try{Object v=new JSONTokener(json).nextValue();JSONObject reply=new JSONObject((String)v);
                        if(reply.optBoolean("ok")&&reply.getJSONObject("value").optBoolean("reloadRequired"))web.reload();
                    }catch(Exception ignored){}
                }
                done.countDown();
            });});
            if(!done.await(20,TimeUnit.SECONDS))throw new IOException("App did not respond");
            check();
            Object decoded=new JSONTokener(result.get()==null?"null":result.get()).nextValue();
            if(!(decoded instanceof String))throw new IOException("App not ready for sync");
            JSONObject response=new JSONObject((String)decoded);
            if(!response.optBoolean("ok"))throw new IOException(response.optString("error","Sync operation failed"));
            return response;
        }
        JSONObject resultObject(String f,Object... args) throws Exception {return js(f,args).getJSONObject("value");}
        int choose(String title,String body,String... options) throws Exception {
            check();AtomicReference<Integer> choice=new AtomicReference<>(-1);CountDownLatch done=new CountDownLatch(1);questionLatch=done;
            main.post(()->{
                if(cancelled||activity.isFinishing()||!foreground){done.countDown();return;}
                question=new AlertDialog.Builder(activity).setTitle(title).setMessage(body)
                    .setPositiveButton(options[0],(d,w)->{choice.set(0);done.countDown();})
                    .setNegativeButton("Cancel",(d,w)->done.countDown())
                    .setOnCancelListener(d->done.countDown()).create();
                if(options.length>1)question.setButton(AlertDialog.BUTTON_NEUTRAL,options[1],(d,w)->{choice.set(1);done.countDown();});
                question.setCanceledOnTouchOutside(false);question.show();
            });
            long end=SystemClock.elapsedRealtime()+135000;boolean completed=false;
            while(SystemClock.elapsedRealtime()<end&&!cancelled&&(persistentWire==null||!persistentWire.isClosed())){if(done.await(1,TimeUnit.SECONDS)){completed=true;break;}}
            questionLatch=null;
            main.post(()->{if(question!=null){question.dismiss();question=null;}});
            check(); if(!completed||choice.get()<0)throw new IOException("Sync cancelled; review records and try again");
            return choice.get();
        }
        void send(DataOutputStream out,JSONObject data)throws Exception{
            check();if(persistentWire!=null){persistentWire.send(data.toString());return;}
            byte[] bytes=data.toString().getBytes(StandardCharsets.UTF_8);
            if(bytes.length<2||bytes.length>MAX_FRAME)throw new IOException("Sync package too large");
            out.writeInt(bytes.length);out.write(bytes);out.flush();
        }
        JSONObject recv(DataInputStream in)throws Exception{
            check();if(persistentWire!=null)return new JSONObject(persistentWire.receive(180000));
            int n=in.readInt();if(n<2||n>MAX_FRAME)throw new IOException("Rejected oversized or invalid package");
            byte[] bytes=new byte[n];in.readFully(bytes);return new JSONObject(new String(bytes,StandardCharsets.UTF_8));
        }
        JSONObject packet(String type)throws JSONException{return new JSONObject().put("type",type);}
        JSONObject expect(DataInputStream in,String type)throws Exception{
            JSONObject frame=recv(in);
            if("conflict".equals(frame.optString("type"))){needsReview=true;throw new IOException("Conflict requires manual sync");}
            if(!type.equals(frame.optString("type")))throw new IOException("Other tablet cancelled or has incompatible sync software");return frame;
        }
        void apply(JSONObject local,JSONObject plan)throws Exception{
            check();
            // Local storage transaction is recoverable by the app after interrupted writes.
            JSONObject answer=resultObject("PitCommandPeerApplyLive",local,plan.getJSONObject("state"),automatic||hubSession);
            committedRevision=answer.getString("revision");
            applied=true;
        }
        JSONObject plan(JSONObject local,JSONObject remote,JSONObject choices,String resolver)throws Exception{
            return resultObject("PitCommandPeerPlan",local,remote,choices,resolver);
        }
        String summary(JSONObject plan)throws JSONException{
            return "Changes to this tablet: "+plan.getInt("localChanges")+"\nChanges to the other tablet: "+plan.getInt("remoteChanges")+"\nConflicts resolved: "+plan.getJSONArray("resolved").length()+"\n\nBoth tablets keep individual records. Upcoming match conflicts require a new sign-off.";
        }
        JSONObject withJunctionClock(JSONObject frame,long receivedMs)throws JSONException{
            if(hubSession)frame.put("junctionReceivedMs",receivedMs).put("junctionSentMs",System.currentTimeMillis());
            return frame;
        }
        void exchange(DataInputStream in,DataOutputStream out,JSONObject local,JSONObject firstFrame)throws Exception{
            JSONObject remote;
            if(listen){
                JSONObject frame=firstFrame==null?snapshotResponse(in):firstFrame;
                long receivedMs=firstFrame==null?System.currentTimeMillis():firstReceivedMs;
                remoteAuto=frame.optBoolean("automatic",false);remote=decodeSnapshot(frame,remoteAuto);
                send(out,withJunctionClock(snapshotFrame(local,remoteAuto),receivedMs));
            }else{
                JSONObject request=snapshotFrame(local,automatic);
                long sent=SystemClock.elapsedRealtime();
                send(out,request);JSONObject reply=snapshotResponse(in);long received=SystemClock.elapsedRealtime();
                remote=decodeSnapshot(reply,automatic);
                acceptClock(peer,reply,sent,received);
            }
            String resolver=listen?remote.getString("deviceId"):local.getString("deviceId");
            JSONObject choices=new JSONObject(), result;
            if(!listen){
                result=plan(local,remote,choices,resolver);
                JSONArray conflicts=result.getJSONArray("conflicts");
                if(automatic&&conflicts.length()>0){needsReview=true;send(out,packet("conflict"));throw new IOException("Conflict requires manual sync");}
                for(int i=0;i<conflicts.length();i++){
                    JSONObject conflict=conflicts.getJSONObject(i);
                    int selection=choose("Conflicting edit ("+(i+1)+"/"+conflicts.length()+")","THIS TABLET\n"+conflict.getString("local")+"\n\nOTHER TABLET\n"+conflict.getString("remote")+"\n\nChoose one complete record. Upcoming match sign-off will be cleared.","Keep this","Keep other");
                    choices.put(conflict.getString("key"),(selection==0?local:remote).getString("deviceId"));
                }
                result=plan(local,remote,choices,resolver);
                if(result.getJSONArray("conflicts").length()>0)throw new IOException("Unresolved record conflict");
                if(result.getJSONArray("resolved").length()>0)choose("Review conflict choices",summary(result),"Apply");
                send(out,packet("proposal").put("choices",choices));
                progress("Waiting for the other tablet…");
                expect(in,"ready");
                apply(local,result);send(out,packet("applied"));
                remoteCommittedRevision=expect(in,"done").optString("revision","");
                if(useDelta())send(out,packet("baseline-ack").put("received",receivedSnapshotId).put("sent",sentSnapshotId));
            }else{
                progress("Checking for changes…");
                choices=expect(in,"proposal").getJSONObject("choices");
                result=plan(local,remote,choices,resolver);
                if(result.getJSONArray("conflicts").length()>0)throw new IOException("Unresolved record conflict");
                StringBuilder details=new StringBuilder(summary(result));
                JSONArray resolved=result.getJSONArray("resolved");
                for(int i=0;i<resolved.length();i++)details.append("\n\nChosen: ").append(resolved.getJSONObject(i).getString("chosen"));
                if(resolved.length()>0&&remoteAuto){needsReview=true;send(out,packet("conflict"));throw new IOException("Conflict requires manual sync");}
                if(resolved.length()>0)choose("Approve conflict resolution",details.toString(),"Apply");
                send(out,packet("ready"));
                expect(in,"applied");
                apply(local,result);send(out,packet("done").put("revision",committedRevision));
                if(useDelta()){
                    JSONObject ack=expect(in,"baseline-ack");
                    if(!sentSnapshotId.equals(ack.optString("received"))||!receivedSnapshotId.equals(ack.optString("sent")))
                        throw new IOException("Snapshot baseline not confirmed; reconnect for full reconciliation");
                }
            }
        }
        @Override public void run(){
            boolean success=false;String error="";
            try{
                BluetoothSocket connection=connect();
                DataInputStream in=new DataInputStream(new BufferedInputStream(connection.getInputStream()));
                DataOutputStream out=new DataOutputStream(new BufferedOutputStream(connection.getOutputStream()));
                JSONObject firstFrame=null;
                if(listen){
                    firstFrame=recv(in);firstReceivedMs=System.currentTimeMillis();
                    if("revision-check".equals(firstFrame.optString("type"))){
                        if(!hubSession)throw new IOException("Revision checks require Central Junction mode");
                        remoteAuto=true;
                        String actual=resultObject("PitCommandPeerInfo").getString("revision");
                        boolean same=SyncCadence.probeMatches(firstFrame.optString("known",""),actual);
                        send(out,withJunctionClock(packet(same?"unchanged":"changed"),firstReceivedMs));
                        if(same){probeOnly=true;success=true;return;}
                        firstFrame=null;
                    }
                }else if(automatic&&!knownJunctionRevision.isEmpty()){
                    long sent=SystemClock.elapsedRealtime();
                    send(out,packet("revision-check").put("known",knownJunctionRevision));
                    JSONObject reply=recv(in);long received=SystemClock.elapsedRealtime();String answer=reply.optString("type");
                    if("unchanged".equals(answer)||"changed".equals(answer))acceptClock(peer,reply,sent,received);
                    if("unchanged".equals(answer)){probeOnly=true;success=true;return;}
                    if(!"changed".equals(answer))throw new IOException("Incompatible revision check response; update both JiggaGrid tablets");
                }
                progress("Exchanging pit records…");
                JSONObject local=resultObject("PitCommandPeerCapture");
                exchange(in,out,local,firstFrame);success=true;
            }catch(Exception e){error=e.getMessage()==null?"Connection interrupted or other tablet cancelled":e.getMessage();
                if(error.contains("Duplicate match")||error.contains("conflict")||error.contains("Conflict"))needsReview=true;
            }
            finally{
                close();main.removeCallbacks(watchdog);
                final boolean completed=success, saved=applied;final String reason=error;
                main.post(()->{
                    if(progress!=null)progress.dismiss();if(question!=null)question.dismiss();if(running==this)running=null;
                    if(activity.isFinishing()||activity.isDestroyed())return;
                    long now=SystemClock.elapsedRealtime();
                    if(completed){
                        SharedPreferences.Editor edit=prefs().edit().putLong("lastPeerCheck",appTime()).remove("peerError:"+peer.getAddress());
                        if(probeOnly){
                            if(!hubSession)cadence.checked(now);
                        }else{
                            edit.putLong("lastPeerSync",appTime()).putLong("peerLast:"+peer.getAddress(),appTime());
                            if(!hubSession){
                                edit.putString("peerAckRevision",committedRevision).putBoolean("peerConflictPending",false);
                                if(!listen&&!remoteCommittedRevision.isEmpty())edit.putString("peerJunctionRevision",remoteCommittedRevision);
                                else edit.remove("peerJunctionRevision");
                                cadence.success(committedRevision,now);autoPausedForConflict=false;lastRevision=committedRevision;
                            }
                        }
                        edit.apply();stateHint="";lastError="";pollHint="Watching for changes";
                        if(!probeOnly&&!automatic&&!hubSession&&foreground)Toast.makeText(activity,"Sync complete · both tablets up to date",Toast.LENGTH_LONG).show();
                    }else{
                        if(!hubSession){if(!knownJunctionRevision.isEmpty())prefs().edit().remove("peerJunctionRevision").apply();cadence.failure(needsReview,now);if(needsReview){autoPausedForConflict=true;prefs().edit().putBoolean("peerConflictPending",true).apply();}}
                        stateHint=needsReview?"Conflict · review":saved?"Sync incomplete · retry":"Sync pending";lastError=reason;pollHint=needsReview?"Review conflict":"Retry waiting";
                        if(hubSession)prefs().edit().putString("peerError:"+peer.getAddress(),stateHint).apply();
                        if(!automatic&&!remoteAuto&&!hubSession&&foreground)message("Sync not confirmed",reason+(saved?"\n\nThis tablet saved the records. Run sync again to finish.":"\n\nThis tablet did not confirm a saved merge. Run sync again or review records."));
                    }
                    updateStatus();
                    // The next idle check is one second after completion.
                    // A saved local edit during an in-flight exchange wakes
                    // the scheduler sooner; backoff/permission gates still apply.
                    if(!hubSession&&foreground&&autoMode()){
                        boolean immediate=wakePending;wakePending=false;
                        schedulePoll(immediate?0:SyncCadence.CHECK_INTERVAL);
                    }
                });
            }
        }
    }
}

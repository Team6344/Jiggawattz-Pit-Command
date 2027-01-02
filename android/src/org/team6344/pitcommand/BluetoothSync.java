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
    private final ConnectionDiagnostics connectionLog=new ConnectionDiagnostics();
    private final JunctionClock junctionClock=new JunctionClock();
    private volatile HubLoop hub;
    private boolean settingsPermissionRequested,pollInFlight=false,wakePending=false;
    private volatile boolean foreground=false,documentReady=false,autoPausedForConflict=false,resettingLab=false;
    private volatile PersistentLink spokeLink;
    private boolean pendingManual=false,manualAttemptFailed=false;
    private int reconnectFailures=0;
    private long reconnectAt=0,lastFailureAt=0,lastFullDuration=-1;
    private String lastFailure="";
    private int generation=0;
    private String stateHint="", lastError="", pollHint="Waiting for app";
    private String compactState=SyncStatusPolicy.IDLE,compactLabel="Sync";
    private long lastAttempt=0,lastAuthorityPublish=0;
    private final String localId;
    private volatile String localCrewRole="";
    private final Runnable pollTask=this::poll;
    BluetoothSync(Activity activity,WebView web,TextView status,Button syncButton){
        this.activity=activity;this.web=web;this.status=status;this.syncButton=syncButton;
        String savedId=prefs().getString("peerDisplayId","");
        if(savedId.isEmpty()){savedId=UUID.randomUUID().toString().substring(0,4).toUpperCase(Locale.ROOT);prefs().edit().putString("peerDisplayId",savedId).apply();}
        localId=savedId;
        // Legacy A/B was a standalone paired configuration. Clear only its
        // obsolete connection preferences; never touch saved pit records.
        if(ConnectionModePolicy.legacyStandalone(hubMode(),spokeMode(),prefs().contains("peerAddress"))){
            SharedPreferences.Editor edit=prefs().edit();
            for(String key:prefs().getAll().keySet())if(ConnectionModePolicy.legacyKey(key))edit.remove(key);
            edit.commit();
        }
        autoPausedForConflict=prefs().getBoolean("peerConflictPending",false);
        updateStatus();
    }
    private SharedPreferences prefs(){return activity.getPreferences(Context.MODE_PRIVATE);}
    private UUID service(){return activity.getPackageName().endsWith(".lab.v2")?LAB_SERVICE:SERVICE;}
    boolean hubMode(){return prefs().getBoolean("peerHubMode",false);}
    private boolean autoMode(){return !hubMode()&&prefs().getBoolean("peerSpoke",false)&&prefs().getBoolean("peerAuto",true);}
    private boolean hubManuallyStopped(){return prefs().getBoolean("peerHubStopped",false);}
    private Set<String> approved(){return new HashSet<>(prefs().getStringSet("peerHubApproved",Collections.emptySet()));}
    private static boolean validAssignedRole(String role){return PeerApprovalPolicy.validRole(role);}
    private String assignedRole(String address){return prefs().getString("peerAssignedRole:"+address,"");}
    boolean isConduit(){return spokeMode();}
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
        return "UNCONFIGURED";
    }
    private String localName(){
        String custom=PeerIdentity.name(prefs().getString("peerTabletName",""));
        if(!custom.isEmpty())return custom;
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
            if(d!=null){String name=d.getName();return reportedIdentity(address,(name==null||name.trim().isEmpty()?"Paired tablet":name)+" ["+suffix+"]",spokeLink!=null&&spokeLink.connected);}
        }catch(SecurityException ignored){}
        return "Remembered tablet ["+suffix+"]";
    }
    private String lastSync(){return syncTime(prefs().getLong("lastPeerSync",0));}
    private String lastCheck(){long time=prefs().getLong("lastPeerCheck",0);return time==0?"None":DateFormat.getTimeInstance(DateFormat.MEDIUM).format(new Date(time));}
    private boolean radioReady(boolean requirePeer){
        try{
            BluetoothAdapter a=adapter();
            return permitted()&&a!=null&&a.isEnabled()&&(!requirePeer||selected(a)!=null);
        }catch(SecurityException ignored){return false;}
    }
    private boolean hubConflict(HubLoop loop){
        for(String address:approved()){
            PersistentLink link=loop==null?null:loop.links.get(address);
            if(link!=null&&link.conflict)return true;
            if(prefs().getString("peerError:"+address,"").toLowerCase(Locale.ROOT).contains("conflict"))return true;
        }
        return false;
    }
    void toolbarState(JSONObject data)throws JSONException{
        PersistentLink client=spokeLink;
        data.put("syncState",compactState).put("syncLabel",compactLabel).put("mode",hubMode()?"hub":spokeMode()?"spoke":"").put("running",hub!=null&&!hub.stopped)
            .put("setupReady",spokeMode()&&client!=null&&client.setupConfirmed&&client.localCurrent()&&client.remoteCurrent())
            .put("setupAssigned",spokeMode()?prefs().getString("peerSetupRole",""):"")
            .put("setupPreviouslyConfirmed",spokeMode()&&prefs().getBoolean("peerSetupConfirmed",false));
    }
    private void updateStatus(){
        String text;
        if(hubMode()){
            HubLoop owner=hub;
            int connected=owner==null?0:owner.connectedCount(),confirmed=owner==null?0:owner.confirmedCount();
            boolean running=owner!=null&&!owner.stopped,ready=radioReady(false)&&approved().size()<=3,stopped=hubManuallyStopped();
            compactState=SyncStatusPolicy.hub(foreground,stopped,ready,running,running&&owner.listener.listening(),running&&owner.active!=null,connected,confirmed,hubConflict(owner));
            compactLabel=stopped||!running?"Start Junction":connected+"/3 Connected";
            text=stopped?"Junction stopped by user":owner==null?(ready?"Junction starting":"Bluetooth unavailable"):owner.stopped?"Junction stopping":owner.listener.retrying()?owner.listenerHint():owner.active!=null?"Junction syncing":!owner.listener.listening()?"Junction starting":"Junction ready";
            text+=" · "+approved().size()+"/3 approved · "+connected+" connected · "+confirmed+" up to date";
            if(!stateHint.isEmpty())text+=" · "+stateHint;
        }else{
            PersistentLink link=spokeLink;
            boolean connected=link!=null&&link.healthyConnected(),active=link!=null&&(link.requesting||link.transaction!=null);
            boolean manual=pendingManual||link!=null&&link.manual.get();
            compactState=SyncStatusPolicy.client(spokeMode(),foreground,autoMode(),manual,connected,active,link!=null&&link.localCurrent(),link!=null&&link.remoteCurrent(),autoPausedForConflict||link!=null&&link.conflict,!radioReady(true),manualAttemptFailed);
            compactLabel=SyncStatusPolicy.clientLabel(compactState);
            text=spokeMode()?(autoMode()?"Auto ON":"Auto OFF")+" · Junction: "+peerName():"Not configured";
            if(active)text+=" · Syncing…";
            else if(autoPausedForConflict)text+=" · Conflict: tap Sync";
            else if(autoMode())text+=" · "+pollHint;
            else if(!stateHint.isEmpty())text+=" · "+stateHint;
        }
        syncButton.setText(compactLabel);
        int color=SyncStatusPolicy.SYNCED.equals(compactState)?0xff2e7d32:SyncStatusPolicy.SYNCING.equals(compactState)?0xff2563eb:SyncStatusPolicy.RECONNECTING.equals(compactState)?0xfff47721:SyncStatusPolicy.ERROR.equals(compactState)?0xffb91c1c:0xff242b45;
        syncButton.setBackgroundTintList(android.content.res.ColorStateList.valueOf(color));
        syncButton.setTextColor(SyncStatusPolicy.RECONNECTING.equals(compactState)?0xff181324:0xffeff2fa);
        String full=role()+" · "+localName()+" #"+localId+"\n"+text+" · Check: "+lastCheck()+" · Sync: "+lastSync();
        status.setText(localName()+" #"+localId+" · "+(PeerIdentity.role(localCrewRole).isEmpty()?"Role unknown":PeerIdentity.role(localCrewRole))+" · "+role()+"\n"+text+" · Sync: "+lastSync());status.setContentDescription(full+" · Pit role: "+PeerIdentity.role(localCrewRole));
        syncButton.setContentDescription(compactLabel+" · "+text);
        if(activity instanceof MainActivity)((MainActivity)activity).publishToolbarStatus();
    }
    private String diagnosticsText(){
        String bluetooth="Unavailable";
        try{BluetoothAdapter a=adapter();if(a!=null)bluetooth=!permitted()?"Permission needed":a.isEnabled()?"On":"Off";}catch(SecurityException ignored){}
        String details="This tablet: "+localName()+" #"+localId+"\nRole: "+role()+"\nBluetooth: "+bluetooth+"\n";
        if(hubMode()){
            details+="Listener: "+(hub==null?"Stopped":hub.stopped?"Stopping":hub.listener.retrying()?hub.listenerHint():hub.listener.listening()?"Ready":"Starting")+"\nApproved: "+approved().size()+"\n";
            details+=connectionLog.listenerSummary(SystemClock.elapsedRealtime())+"\n";
            try{BluetoothAdapter a=adapter();if(a!=null&&permitted())for(BluetoothDevice d:bonded(a))if(approved().contains(d.getAddress())){details+=label(d)+" · "+syncTime(prefs().getLong("peerLast:"+d.getAddress(),0))+"\n";String error=prefs().getString("peerError:"+d.getAddress(),"");if(!error.isEmpty())details+=error+"\n";}}catch(SecurityException ignored){}
        }else details+="Partner: "+peerName()+"\nAutomatic sync: "+(autoMode()?"Enabled":"Disabled")+"\nScheduler: "+pollHint+"\n";
        details+=clockDetails()+"\n";
        details+="Last check: "+lastCheck()+"\nLast sync: "+lastSync()+"\nLast attempt: "+(lastAttempt==0?"None since opening":syncTime(lastAttempt))+"\nLast error: "+(lastError.isEmpty()?"None since opening":lastError);
        if(spokeMode())details+="\nPersistent link: "+(spokeLink==null?"Disconnected":spokeLink.connected?"Connected":"Connecting")+"\nHeartbeat: 7 s (reconcile every 60 s)";
        details+="\nLast full session: "+(lastFullDuration<0?"None since opening":String.format(Locale.ROOT,"%.2f s",lastFullDuration/1000.0))+"\nMost recent failure: "+(lastFailure.isEmpty()?"None since opening":syncTime(lastFailureAt)+" · "+lastFailure);
        return details;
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
    void setLocalCrewRole(String value){
        localCrewRole=PeerIdentity.role(value).isEmpty()?"":value;
        updateStatus();
    }
    /**
     * Forget only this tablet's app-level connection setup. Disconnect
     * first and prevent old worker callbacks from persisting stale identities.
     * The Activity is recreated afterwards, replacing in-memory diagnostics.
     */
    synchronized void beginLabReset(){
        if(!LabTabletResetPolicy.availableForPackage(activity.getPackageName())||!foreground||activity.isFinishing()||resettingLab)throw new IllegalStateException("Bluetooth role reset unavailable.");
        resettingLab=true;
        pause();hub=null;
        SharedPreferences.Editor edit=prefs().edit();
        for(String key:prefs().getAll().keySet())if(LabTabletResetPolicy.forget(key))edit.remove(key);
        if(!edit.commit()){resettingLab=false;resume();throw new IllegalStateException("Could not save the tablet reset. Saved pit records are unchanged.");}
        junctionClock.clear();autoPausedForConflict=false;manualAttemptFailed=false;
        stateHint="";pollHint="Unconfigured";lastError="";lastFailure="";lastFailureAt=0;lastAttempt=0;lastFullDuration=-1;reconnectAt=0;reconnectFailures=0;
        publishClock();updateStatus();
    }
    void settingsState(JSONObject data)throws JSONException{
        data.put("name",localName()).put("id",localId).put("role",role()).put("status",status.getText().toString())
            .put("connectionStatus",status.getText().toString().contains("\n")?status.getText().toString().substring(status.getText().toString().indexOf("\n")+1):status.getText().toString())
            .put("permitted",permitted()).put("radioReady",radioReady(false)).put("selected",hubMode()?"":prefs().getString("peerAddress","")).put("auto",autoMode()).put("manuallyStopped",hubManuallyStopped())
            .put("details",diagnosticsText()).put("recording",connectionLog.recording()).put("hasLog",connectionLog.hasLog())
            .put("log",connectionLog.summary(SystemClock.elapsedRealtime(),diagnosticPeers()));
        toolbarState(data);
        Map<String,String> names=new TreeMap<>();Set<String> paired=new HashSet<>();Set<String> chosen=approved();
        try{BluetoothAdapter a=adapter();if(a!=null&&permitted())for(BluetoothDevice d:bonded(a)){paired.add(d.getAddress());names.put(d.getAddress(),diagnosticLabel(d));}}catch(SecurityException ignored){}
        for(String address:chosen)names.putIfAbsent(address,"Remembered tablet ["+address.substring(Math.max(0,address.length()-5))+"]");
        JSONArray rows=new JSONArray();
        for(Map.Entry<String,String> entry:names.entrySet()){
            String address=entry.getKey();HubLoop current=hub;PersistentLink link=current==null?null:current.links.get(address);
            boolean connected=link!=null&&link.healthyConnected();
            String reported=PeerIdentity.name(prefs().getString("peerName:"+address,"")),shortId=PeerIdentity.id(prefs().getString("peerId:"+address,""));
            String reportedRole=PeerIdentity.role(prefs().getString("peerRole:"+address,""));
            rows.put(new JSONObject().put("address",address).put("label",reportedIdentity(address,entry.getValue(),connected)).put("paired",paired.contains(address))
                .put("displayName",(reported.isEmpty()?entry.getValue():reported)+(shortId.isEmpty()?"":" #"+shortId))
                .put("role",reportedRole.isEmpty()?"Role unknown":reportedRole+(connected?"":" (last reported)"))
                .put("approved",chosen.contains(address)).put("connected",connected).put("assignedRole",assignedRole(address))
                .put("configurationReady",connected&&link!=null&&link.setupConfirmed&&current.revisionKnown&&current.revision.equals(link.ackLocal)&&validAssignedRole(assignedRole(address)))
                .put("lastSync",syncTime(prefs().getLong("peerLast:"+address,0))));
        }
        data.put("peers",rows);
    }
    String settingsAction(String action,JSONObject data)throws JSONException{
        if(resettingLab||!foreground)return "Return to JiggaGrid to change connection settings.";
        if("rename".equals(action)){
            String name=data.getString("name");if(name.length()>40)return "Tablet name is too long.";
            if(!prefs().edit().putString("peerTabletName",PeerIdentity.name(name)).commit())return "Could not save tablet name.";updateStatus();return "Tablet name saved.";
        }
        if("permission".equals(action)){
            if(!permitted()){settingsPermissionRequested=true;activity.requestPermissions(new String[]{Manifest.permission.BLUETOOTH_CONNECT},REQUEST);}
            return "";
        }
        if("junction-stop".equals(action)){
            if(!hubMode())return "Configure Central Junction first.";
            if(!prefs().edit().putBoolean("peerHubStopped",true).commit())return "Could not save Junction stop.";
            stopHub();updateStatus();return "Junction stopped.";
        }
        if("junction-start".equals(action)){
            if(!hubMode())return "Configure Central Junction first.";
            if(!prefs().edit().putBoolean("peerHubStopped",false).commit())return "Could not save Junction start.";
            schedulePoll(0);updateStatus();return "Junction start requested.";
        }
        if("log-toggle".equals(action)){
            if(!hubMode())return "Configure Central Junction first.";
            if(connectionLog.recording())connectionLog.stop(SystemClock.elapsedRealtime(),System.currentTimeMillis());
            else if(hub!=null)connectionLog.start(SystemClock.elapsedRealtime(),System.currentTimeMillis(),approved());
            else return "Start the Junction first.";
            return "";
        }
        if("log-export".equals(action)){
            if(hubMode()&&!connectionLog.recording()&&connectionLog.hasLog()&&activity instanceof MainActivity)((MainActivity)activity).exportConnectionLog(connectionLog.export());
            return "";
        }
        if("auto".equals(action)&&!data.getBoolean("enabled")){
            if(!prefs().edit().putBoolean("peerAuto",false).commit())return "Could not save automatic sync.";stopSpoke();manualAttemptFailed=false;stateHint="Automatic sync paused";updateStatus();return "Automatic sync off.";
        }
        if(!permitted())return "Allow Nearby devices first.";
        BluetoothAdapter a=adapter();if(a==null||!a.isEnabled())return "Turn on Bluetooth in Android settings.";
        if("auto".equals(action)){
            if(!spokeMode()||selected(a)==null)return "Choose an Energy Conduit partner first.";
            if(!prefs().edit().putBoolean("peerAuto",true).putBoolean("peerConflictPending",false).commit())return "Could not save automatic sync.";
            autoPausedForConflict=false;manualAttemptFailed=false;reconnectAt=0;reconnectFailures=0;stateHint="Auto sync on";pollHint="Waiting for Junction";updateStatus();schedulePoll(0);return "Automatic sync on.";
        }
        String address=data.optString("address","");
        if("approval".equals(action)){
            if(!hubMode())return "Configure Central Junction first.";
            if(!BluetoothAdapter.checkBluetoothAddress(address))return "Choose a paired tablet.";
            boolean allow=data.getBoolean("allow");
            String assigned=data.optString("role","");
            if(allow){
                if(!validAssignedRole(assigned))return "Choose Mechanical, Electrical or Programming.";
                Map<String,String> assignments=new HashMap<>();for(String other:approved())assignments.put(other,assignedRole(other));
                if(!PeerApprovalPolicy.validAssignment(assignments,address,assigned))return "That role is assigned to another approved tablet. Remove its approval first.";
            }
            return changeApproval(a,address,allow,assigned);
        }
        if(!"mode".equals(action))return "Unknown settings action.";
        if(hub!=null)return "Stop the Junction before changing mode." ;
        String mode=data.getString("mode");
        if("hub".equals(mode)){
            if(hubMode())return "Already Central Junction. Manage approvals below.";
            stopSpoke();
            // Configure the Grid hub independently of scouting data import.
            // without making an arbitrary bonded tablet an approved conduit.
            if(!prefs().edit().putBoolean("peerHubMode",true).putBoolean("peerSpoke",false).putBoolean("peerHubStopped",false).remove("peerAddress").remove("peerListens").commit())return "Could not save mode.";
            junctionClock.clear();publishClock();stateHint="";schedulePoll(0);updateStatus();return "Central Junction saved. Approve Energy Conduits separately, if needed.";
        }
        if(!"spoke".equals(mode))return "Choose Central Junction or Energy Conduit." ;
        if(!BluetoothAdapter.checkBluetoothAddress(address))return "Choose a paired tablet.";
        BluetoothDevice peer=null;for(BluetoothDevice device:bonded(a))if(address.equals(device.getAddress()))peer=device;
        if(peer==null)return "Choose a paired tablet.";
        if(!remember(peer))return "Could not save connection mode.";
        return "Connection mode saved." ;
    }
    void open(){
        if(resettingLab||!foreground)return;
        if(hubMode()){
            if(hub!=null&&!hub.stopped){if(activity instanceof MainActivity)((MainActivity)activity).openConnectionSettings();return;}
            if(!permitted()){if(activity instanceof MainActivity)((MainActivity)activity).openConnectionSettings();return;}
            if(!prefs().edit().putBoolean("peerHubStopped",false).commit()){message("Junction unavailable","Could not save Junction start.");return;}
            schedulePoll(0);updateStatus();return;
        }
        if(!spokeMode()){if(activity instanceof MainActivity)((MainActivity)activity).openConnectionSettings();return;}
        if(!permitted()){if(activity instanceof MainActivity)((MainActivity)activity).openConnectionSettings();return;}
        if(!radioReady(true)){manualAttemptFailed=true;updateStatus();if(activity instanceof MainActivity)((MainActivity)activity).openConnectionSettings();return;}
        requestManual();
    }
    void permissionResult(){
        if(resettingLab)return;
        if(settingsPermissionRequested){settingsPermissionRequested=false;if(activity instanceof MainActivity)((MainActivity)activity).publishNativeSettings("");}
        if(permitted())schedulePoll(0);
        updateStatus();
    }
    private static String label(BluetoothDevice device){
        String name=device.getName();
        return (name==null||name.trim().isEmpty()?"Paired device":name)+" · "+device.getAddress();
    }
    private boolean remember(BluetoothDevice peer){
        boolean nextAuto=ConnectionModePolicy.autoOnConfigure(spokeMode(),prefs().contains("peerAuto"),prefs().getBoolean("peerAuto",true));
        stopSpoke();reconnectFailures=0;reconnectAt=0;
        if(!prefs().edit().putBoolean("peerHubMode",false).putBoolean("peerSpoke",true).putBoolean("peerAuto",nextAuto).putBoolean("peerConflictPending",false)
            .putString("peerAddress",peer.getAddress()).remove("peerListens").remove("peerAckRevision").remove("peerJunctionRevision").remove("lastPeerSync").remove("lastPeerCheck").remove("peerSetupConfirmed").remove("peerSetupRole").commit())return false;
        junctionClock.clear();publishClock();autoPausedForConflict=false;manualAttemptFailed=false;stateHint="";schedulePoll(0);updateStatus();return true;
    }
    private String reportedIdentity(String address,String fallback,boolean connected){
        return PeerIdentity.display(fallback,prefs().getString("peerName:"+address,""),
            prefs().getString("peerId:"+address,""),prefs().getString("peerRole:"+address,""),connected);
    }
    private String changeApproval(BluetoothAdapter adapter,String address,boolean allow,String assigned){
        if(!hubMode())return "Configure Central Junction first.";
        boolean paired=false;for(BluetoothDevice device:bonded(adapter))if(address.equals(device.getAddress()))paired=true;
        Set<String> next=PeerApprovalPolicy.change(approved(),address,allow,paired);
        if(next==null)return "Pair this tablet or remove another approval first (maximum three).";
        // Persist before allowing another incoming connection. Revocations stop
        // the single matching link while the listener and other links stay open.
        HubLoop current=hub;
        if(current!=null){
            synchronized(current){
                SharedPreferences.Editor edit=prefs().edit().putStringSet("peerHubApproved",next);
                if(allow)edit.putString("peerAssignedRole:"+address,assigned);else edit.remove("peerAssignedRole:"+address);
                if(!edit.commit())return "Approval not saved. Try again.";
                if(allow)current.allowed.add(address);else current.allowed.remove(address);
                // Assignment/revocation changes invalidate only this link. A
                // reconnection must confirm the new assignment durably.
                PersistentLink link=current.links.remove(address);if(link!=null)link.stop();
            }
        }else{
            SharedPreferences.Editor edit=prefs().edit().putStringSet("peerHubApproved",next);
            if(allow)edit.putString("peerAssignedRole:"+address,assigned);else edit.remove("peerAssignedRole:"+address);
            if(!edit.commit())return "Approval not saved. Try again.";
        }
        stateHint="";updateStatus();return allow?"Tablet approved.":"Approval removed.";
    }
    private JSONObject withIdentity(JSONObject frame)throws JSONException {
        return frame.put("deviceName",PeerIdentity.name(localName())).put("deviceId",PeerIdentity.id(localId)).put("crewRole",localCrewRole);
    }
    private synchronized void rememberReportedIdentity(BluetoothDevice peer,JSONObject frame){
        if(resettingLab)return;
        String address=peer.getAddress(),name=PeerIdentity.name(frame.optString("deviceName","")),id=PeerIdentity.id(frame.optString("deviceId",""));
        String reported=frame.optString("crewRole",""),role=PeerIdentity.role(reported).isEmpty()?"":reported;
        // Only optional, reported labels from this authenticated peer; never
        // inferred from the Bluetooth address or used for authorization.
        if(!frame.has("deviceId")){name="";id="";role="";}
        prefs().edit().putString("peerName:"+address,name).putString("peerId:"+address,id).putString("peerRole:"+address,role).apply();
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
    private void message(String title,String body){
        if(foreground&&!activity.isFinishing())new AlertDialog.Builder(activity).setTitle(title).setMessage(body).setPositiveButton("OK",null).show();
    }
    private void schedulePoll(long delay){main.removeCallbacks(pollTask);if(foreground)main.postDelayed(pollTask,delay);}
    void wakeForLocalChange(){
        if(!foreground)return;
        if(hubMode()){HubLoop owner=hub;if(owner!=null){owner.invalidateRevision();updateStatus();schedulePoll(0);}return;}
        if(!spokeMode())return;
        PersistentLink link=spokeLink;
        if(link!=null){link.invalidateLocal();updateStatus();link.wake();}else if(autoMode())schedulePoll(0);
    }
    void documentLoading(){
        documentReady=false;
        stopSpoke();stopHub();updateStatus();
    }
    void documentReady(){documentReady=true;schedulePoll(0);updateStatus();}
    void resume(){if(resettingLab)return;foreground=true;generation++;reconnectAt=0;publishClock();schedulePoll(0);updateStatus();}
    void pause(){
        foreground=false;generation++;pollInFlight=false;wakePending=false;main.removeCallbacks(pollTask);
        if(connectionLog.recording())connectionLog.stop(SystemClock.elapsedRealtime(),System.currentTimeMillis());
        stopSpoke();stopHub();updateStatus();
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
        manualAttemptFailed=false;
        PersistentLink link=spokeLink;
        if(link!=null&&!link.stopped){link.manual.set(true);link.wake();updateStatus();return;}
        pendingManual=true;reconnectAt=0;reconnectFailures=0;updateStatus();schedulePoll(0);
    }
    private void poll(){
        if(!foreground)return;
        schedulePoll(PersistentCadence.HEARTBEAT_MS);
        if(!documentReady)return;
        if(hubMode()){
            if(SystemClock.elapsedRealtime()-lastAuthorityPublish>=2400)publishClock();
            HubLoop owner=hub;
            if(ConnectionModePolicy.startHub(hubMode(),foreground,documentReady,hubManuallyStopped(),radioReady(false)&&approved().size()<=3,owner!=null)){
                startHub(adapter());return;
            }
            if(owner!=null&&owner.listener.retrying()){updateStatus();schedulePoll(Math.max(100,Math.min(1000,owner.listener.retryRemaining())));}
            if(owner!=null&&!owner.stopped)for(PersistentLink link:owner.links.values())link.checkIdle();
            if(owner!=null&&!owner.stopped&&!pollInFlight){
                final int g=generation,revisionEpoch=owner.revisionEpoch;pollInFlight=true;
                web.evaluateJavascript("window.PitCommandPeerInfo ? JSON.stringify(window.PitCommandPeerInfo()) : null",raw->{
                    if(g!=generation)return;pollInFlight=false;
                    if(!foreground||hub!=owner||owner.stopped)return;
                    try{
                        Object value=new JSONTokener(raw==null?"null":raw).nextValue();
                        if(value instanceof String){
                            JSONObject reply=new JSONObject((String)value);
                            if(reply.optBoolean("ok"))owner.announce(reply.getJSONObject("value").getString("revision"),revisionEpoch);
                        }
                    }catch(Exception ignored){}
                    updateStatus();
                    if(wakePending||owner.revisionEpoch!=revisionEpoch){wakePending=false;schedulePoll(0);}
                });
            }else if(owner!=null&&pollInFlight)wakePending=true;
            updateStatus();return;
        }
        if(!spokeMode())return;
        if(spokeLink!=null){spokeLink.checkIdle();updateStatus();return;} // worker owns event wakes and heartbeat
        if((!autoMode()||autoPausedForConflict)&&!pendingManual){updateStatus();return;}
        if(!permitted()){pollHint="Nearby devices permission missing";if(pendingManual){pendingManual=false;manualAttemptFailed=true;}updateStatus();return;}
        long now=SystemClock.elapsedRealtime();
        if(now<reconnectAt){pollHint="Reconnect in "+((reconnectAt-now+999)/1000)+" s";updateStatus();schedulePoll(reconnectAt-now);return;}
        try{
            BluetoothAdapter a=adapter();BluetoothDevice peer=a!=null&&a.isEnabled()?selected(a):null;
            if(peer==null){
                if(pendingManual&&!autoMode()){pendingManual=false;manualAttemptFailed=true;}
                recordFailure("Bluetooth off or remembered partner not paired");
                reconnectAt=now+PersistentCadence.reconnectDelay(++reconnectFailures);pollHint="Bluetooth unavailable";updateStatus();schedulePoll(reconnectAt-now);return;
            }
            PersistentLink link=new PersistentLink(a,peer,null,null);link.manual.set(pendingManual);
            pendingManual=false;spokeLink=link;pollHint="Connecting to Junction";updateStatus();
            new Thread(link,"pit-persistent-conduit").start();
        }catch(Exception e){recordFailure(e.getMessage()==null?"Could not open Bluetooth":e.getMessage());reconnectAt=now+PersistentCadence.reconnectDelay(++reconnectFailures);schedulePoll(reconnectAt-now);updateStatus();}
    }
    private void startHub(BluetoothAdapter a){
        if(hub!=null||!foreground||!documentReady||hubManuallyStopped()||!radioReady(false))return;
        Set<String> allowed=approved();
        if(allowed.size()>3){recordFailure("Too many approved tablets");updateStatus();return;}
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
        volatile String revision="";volatile boolean revisionKnown=false;volatile int revisionEpoch=0;
        HubLoop(BluetoothAdapter adapter,Set<String> allowed){
            this.adapter=adapter;this.allowed=Collections.newSetFromMap(new ConcurrentHashMap<String,Boolean>());this.allowed.addAll(allowed);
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
        int connectedCount(){int count=0;for(PersistentLink link:links.values())if(link.healthyConnected())count++;return count;}
        int confirmedCount(){int count=0;for(PersistentLink link:links.values())if(SyncStatusPolicy.latest(link.healthyConnected(),revisionKnown,revision,link.ackLocal))count++;return count;}
        synchronized void invalidateRevision(){revisionKnown=false;revisionEpoch++;}
        synchronized void announce(String next,int expectedEpoch){
            if(expectedEpoch!=revisionEpoch||next==null||next.isEmpty())return;
            revisionKnown=true;if(next.equals(revision))return;revision=next;for(PersistentLink link:links.values())link.notice(next);
        }
        synchronized void acceptPeer(BluetoothSocket incoming)throws Exception{
            if(stopped||!foreground){incoming.close();return;}
            BluetoothDevice peer=incoming.getRemoteDevice();
            if(!PeerApprovalPolicy.allows(allowed,peer.getAddress(),peer.getBondState()==BluetoothDevice.BOND_BONDED)){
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
                main.post(()->{if(hub==this){hub=null;stateHint="";updateStatus();if(foreground&&!hubManuallyStopped())schedulePoll(0);}});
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
        volatile boolean stopped=false,connected=false,conflict=false,requesting=false,localRevisionKnown=false;
        volatile String ackLocal="",ackHub="",latestLocal="";volatile int latestLocalEpoch=-1;
        final java.util.concurrent.atomic.AtomicInteger localChangeEpoch=new java.util.concurrent.atomic.AtomicInteger();
        void invalidateLocal(){localRevisionKnown=false;localChangeEpoch.incrementAndGet();}
        boolean healthyConnected(){PersistentWire w=wire;return connected&&!stopped&&w!=null&&!w.isClosed()&&w.idleMs()<PersistentCadence.DEAD_MS;}
        boolean localCurrent(){return SyncStatusPolicy.latest(healthyConnected(),localRevisionKnown&&localChangeEpoch.get()==latestLocalEpoch,latestLocal,ackLocal);}
        boolean remoteCurrent(){return SyncStatusPolicy.latest(healthyConnected(),true,incomingRevision.get(),ackHub);}
        volatile String stopReason="";
        final AtomicReference<String> incomingRevision=new AtomicReference<>("");
        volatile String outgoingRevision="",pingId="";
        volatile long pingSent=0;
        String sentNotice="";
        // Per-socket, per-direction caches: NEVER reused across reconnects.
        boolean deltaCapable=false,setupCapable=false;
        volatile boolean setupConfirmed=false;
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
        boolean alive(){return !stopped&&foreground&&(hubSide?!owner.stopped&&owner.allowed.contains(peer.getAddress()):true);}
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
                incomingRevision.set(value);wake();refreshStatus("Waiting for latest Junction changes");return true;
            }
            if("ping".equals(type)&&hubSide){
                if(alive())rememberReportedIdentity(peer,frame);
                long received=System.currentTimeMillis();
                send(withIdentity(packet("pong")).put("id",frame.optString("id","")).put("revision",owner.revision).put("junctionReceivedMs",received).put("junctionSentMs",System.currentTimeMillis()));
                connectionLog.heartbeat(peer.getAddress(),diagnosticToken,SystemClock.elapsedRealtime(),System.currentTimeMillis());
                main.post(()->{if(hub==owner){prefs().edit().putLong("lastPeerCheck",appTime()).apply();updateStatus();}});return true;
            }
            if("pong".equals(type)&&!hubSide){
                if(frame.optString("id","").equals(pingId)){
                    rememberReportedIdentity(peer,frame);acceptClock(peer,frame,pingSent,SystemClock.elapsedRealtime());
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
                    deltaCapable=hello.optInt("deltaProtocol",0)==1;setupCapable=deltaCapable&&hello.optInt("setupProtocol",0)==1;rememberReportedIdentity(peer,hello);
                    send(withIdentity(packet("persistent-ready")).put("deltaProtocol",deltaCapable?1:0).put("setupProtocol",setupCapable?1:0));connected=true;connectionLog.connected(peer.getAddress(),diagnosticToken,SystemClock.elapsedRealtime(),System.currentTimeMillis());notice(owner.revision);refreshStatus("Connected");
                    hubLoop();
                }else{
                    send(withIdentity(packet("persistent-hello")).put("deltaProtocol",1).put("setupProtocol",1));
                    JSONObject ready=response(12000);
                    deltaCapable=ready.optInt("deltaProtocol",0)==1;setupCapable=deltaCapable&&ready.optInt("setupProtocol",0)==1;
                    if(!"persistent-ready".equals(ready.optString("type")))throw new IOException("Update the Junction to a compatible JiggaGrid sync version");
                    rememberReportedIdentity(peer,ready);connected=true;refreshStatus("Connected · waiting for changes");conduitLoop();
                }
            }catch(Exception e){if(!stopped)error=e.getMessage()==null?"Connection interrupted":e.getMessage();}
            finally{
                connected=false;stop();final String reason=error.isEmpty()?stopReason:error;
                if(hubSide){
                    connectionLog.disconnected(peer.getAddress(),diagnosticToken,SystemClock.elapsedRealtime(),System.currentTimeMillis(),reason);
                    boolean removed=owner.links.remove(peer.getAddress(),this);
                    main.post(()->{if(hub==owner&&removed&&!owner.stopped){if(!reason.isEmpty()){recordFailure(reason);prefs().edit().putString("peerError:"+peer.getAddress(),reason).apply();}updateStatus();}});
                }else main.post(()->{
                    if(spokeLink!=this)return;spokeLink=null;
                    if(!reason.isEmpty()){recordFailure(reason);if(!autoMode())manualAttemptFailed=true;}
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
                    transaction=session;owner.active=session;owner.invalidateRevision();refreshStatus("Syncing");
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
                    pingSent=now;pingId=Long.toString(now);send(withIdentity(packet("ping")).put("id",pingId));
                    nextPing=now+PersistentCadence.HEARTBEAT_MS;
                }
                Session probe=new Session(adapter,peer,false,true,false,socket);probe.persistentWire=wire;
                int epoch=localChangeEpoch.get();
                JSONObject info=probe.resultObject("PitCommandPeerInfo");
                String local=info.getString("revision");boolean editing=info.getBoolean("editing");
                latestLocal=local;latestLocalEpoch=epoch;localRevisionKnown=localChangeEpoch.get()==epoch;
                if(manual.get())requesting=true;
                boolean manualNow=manual.getAndSet(false);
                if(policy.needsMerge(local,incomingRevision.get(),editing,autoPausedForConflict,manualNow,now)){
                    String noticeBefore=incomingRevision.get();
                    requesting=true;refreshStatus("Syncing");
                    send(packet("sync-request").put("automatic",!manualNow));
                    JSONObject grant=response(12000);
                    if("sync-busy".equals(grant.optString("type"))){
                        requesting=false;if(manualNow)manual.set(true);refreshStatus("Junction busy · retry");
                        wire.next(1000);continue;
                    }
                    if(!"sync-granted".equals(grant.optString("type")))throw new IOException("Invalid sync grant");
                    Session session=new Session(adapter,peer,false,!manualNow,false,socket);session.persistentWire=wire;session.link=this;
                    transaction=session;requesting=false;localRevisionKnown=false;refreshStatus("Syncing");
                    try{runExchange(session,!manualNow);}
                    finally{transaction=null;}
                    policy.committed(session.committedRevision,session.remoteCommittedRevision,SystemClock.elapsedRealtime());
                    // Do not swallow a notice that arrived after the snapshot.
                    incomingRevision.compareAndSet(noticeBefore,policy.hubAck());
                    main.post(()->{if(spokeLink==this){autoPausedForConflict=false;manualAttemptFailed=false;reconnectFailures=0;prefs().edit().putBoolean("peerConflictPending",false).apply();updateStatus();}});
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
                // Only a completed exchange reaches this point: for negotiated peers,
                // baseline ACK has been sent/validated and durable commits are complete.
                ackLocal=session.committedRevision;ackHub=session.remoteCommittedRevision;setupConfirmed=session.setupConfirmed;
                if(hubSide&&!deltaCapable)ackLocal=""; // no final baseline ACK on a legacy peer
                final long duration=SystemClock.elapsedRealtime()-started;
                if(hubSide)connectionLog.sync(peer.getAddress(),diagnosticToken,SystemClock.elapsedRealtime(),System.currentTimeMillis(),duration);
                main.post(()->{
                    if(hubSide?hub!=owner:spokeLink!=this)return;
                    SharedPreferences.Editor edit=prefs().edit().putLong("lastPeerCheck",appTime()).putLong("lastPeerSync",appTime()).putLong("peerLast:"+peer.getAddress(),appTime()).remove("peerError:"+peer.getAddress());
                    if(!hubSide){
                        edit.putString("peerAckRevision",session.committedRevision).putString("peerJunctionRevision",session.remoteCommittedRevision).putBoolean("peerConflictPending",false);
                        if(session.setupConfirmed)edit.putBoolean("peerSetupConfirmed",true).putString("peerSetupRole",session.setupMeta.optString("role",""));
                    }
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
    private final class Session {
        final BluetoothAdapter adapter; final BluetoothDevice peer; final boolean listen,automatic,hubSession;
        volatile boolean cancelled=false,applied=false,remoteAuto=false,needsReview=false;
        String committedRevision="",knownJunctionRevision="",remoteCommittedRevision="";
        PersistentWire persistentWire;
        PersistentLink link;
        String sentSnapshotId="",receivedSnapshotId="";
        JSONObject receivedSnapshot,setupMeta;
        boolean setupConfirmed=false;
        String setupToken="";
        boolean useDelta(){return link!=null&&link.deltaCapable;}
        JSONObject snapshotFrame(JSONObject local,boolean auto)throws Exception{
            JSONObject full=packet("snapshot").put("state",local).put("automatic",auto);
            if(hubSession&&link!=null&&link.setupCapable&&validAssignedRole(assignedRole(peer.getAddress()))){
                setupMeta=resultObject("PitCommandSetupMeta");
                setupMeta.put("role",assignedRole(peer.getAddress())).put("token",UUID.randomUUID().toString());
                setupToken=setupMeta.getString("token");
                full.put("setup",setupMeta);
            }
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
            if(setupMeta!=null)patch.put("setup",setupMeta);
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
            if(!hubSession&&link!=null&&link.setupCapable&&frame.has("setup")){
                setupMeta=frame.getJSONObject("setup");
                setupToken=setupMeta.optString("token","");
                if(setupMeta.optInt("version",0)!=1||!validAssignedRole(setupMeta.optString("role",""))||setupToken.length()!=36)throw new IOException("Invalid Junction setup information");
            }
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
        void check() throws IOException {if(resettingLab||cancelled||persistentWire!=null&&persistentWire.isClosed())throw new IOException("Sync cancelled, disconnected or timed out");}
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
        JSONObject js(String function,Object... args) throws Exception {
            check();
            StringBuilder code=new StringBuilder("JSON.stringify(window.").append(function).append("(");
            for(int i=0;i<args.length;i++){if(i>0)code.append(",");code.append("JSON.parse(").append(JSONObject.quote(args[i] instanceof String?JSONObject.quote((String)args[i]):args[i].toString())).append(")");}
            code.append("))");
            AtomicReference<String> result=new AtomicReference<>();CountDownLatch done=new CountDownLatch(1);
            main.post(()->{if(resettingLab||cancelled||activity.isFinishing()||!foreground){done.countDown();return;}web.evaluateJavascript(code.toString(),json->{
                result.set(json);
                if(!resettingLab&&!cancelled&&"PitCommandPeerApplyLive".equals(function)){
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
                if(resettingLab||cancelled||activity.isFinishing()||!foreground){done.countDown();return;}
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
            return resultObject("PitCommandPeerPlan",local,remote,choices,resolver,setupMeta==null?"":(hubSession?local:remote).getString("deviceId"));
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
                apply(local,result);
                JSONObject appliedFrame=packet("applied");
                if(setupMeta!=null){
                    JSONObject configured=resultObject("PitCommandSetupApply",setupMeta);
                    committedRevision=configured.getString("revision");
                    appliedFrame.put("setupAck",setupToken);
                }
                send(out,appliedFrame);
                remoteCommittedRevision=expect(in,"done").optString("revision","");
                if(useDelta())send(out,packet("baseline-ack").put("received",receivedSnapshotId).put("sent",sentSnapshotId));
                setupConfirmed=setupMeta!=null&&useDelta();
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
                JSONObject appliedFrame=expect(in,"applied");
                if(setupMeta!=null&&!PeerApprovalPolicy.configurationAckMatches(setupToken,appliedFrame.optString("setupAck","")))throw new IOException("Junction configuration not confirmed");
                apply(local,result);send(out,packet("done").put("revision",committedRevision));
                if(useDelta()){
                    JSONObject ack=expect(in,"baseline-ack");
                    if(!sentSnapshotId.equals(ack.optString("received"))||!receivedSnapshotId.equals(ack.optString("sent")))
                        throw new IOException("Snapshot baseline not confirmed; reconnect for full reconciliation");
                    setupConfirmed=setupMeta!=null;
                }
            }
        }
    }
}

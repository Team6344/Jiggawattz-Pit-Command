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

final class BluetoothSync {
    static final int REQUEST=6344;
    private static final UUID SERVICE=UUID.fromString("c6344004-89fa-4da3-a6ab-571e61f06344");
    private static final UUID LAB_SERVICE=UUID.fromString("c6344005-89fa-4da3-a6ab-571e61f06344");
    private static final int MAX_FRAME=2*1024*1024;
    private final Activity activity;
    private final WebView web;
    private final TextView status;
    private final Button syncButton;
    private final Handler main=new Handler(Looper.getMainLooper());
    private final SyncCadence cadence=new SyncCadence();
    private final JunctionClock junctionClock=new JunctionClock();
    private volatile Session running;
    private volatile HubLoop hub;
    private boolean configureAfterPermission,foreground=false,pollInFlight=false,autoPausedForConflict=false,wakePending=false;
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
    private boolean hubMode(){return prefs().getBoolean("peerHubMode",false);}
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
    private String syncTime(long time){return time==0?"Never synced":DateFormat.getDateTimeInstance(DateFormat.SHORT,DateFormat.SHORT).format(new Date(time));}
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
            text=hub==null?"Junction paused":hub.stopped?"Junction stopping":hub.active!=null?"Junction syncing":hub.listener==null?"Junction starting":"Junction ready";
            text+=" · "+approved().size()+"/3 approved";
            if(!stateHint.isEmpty())text+=" · "+stateHint;
        }else{
            syncButton.setText(running!=null&&running.automatic?"Cancel sync":"Sync");
            text=prefs().getBoolean("peerSpoke",false)?(autoMode()?"Auto ON":"Auto OFF")+" · Junction: "+peerName():"Partner: "+peerName();
            if(running!=null)text+=" · Syncing…";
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
            details+="Listener: "+(hub==null?"Stopped":hub.stopped?"Stopping":hub.listener==null?"Starting":"Ready")+"\nApproved: "+approved().size()+"\n";
            try{BluetoothAdapter a=adapter();if(a!=null&&permitted())for(BluetoothDevice d:bonded(a))if(approved().contains(d.getAddress()))details+=label(d)+" · "+syncTime(prefs().getLong("peerLast:"+d.getAddress(),0))+"\n";}catch(SecurityException ignored){}
        }else details+="Partner: "+peerName()+"\nAutomatic sync: "+(autoMode()?"Enabled":"Disabled")+"\nScheduler: "+pollHint+"\n";
        details+=clockDetails()+"\n";
        details+="Last check: "+lastCheck()+"\nLast sync: "+lastSync()+"\nLast attempt: "+(lastAttempt==0?"None since opening":syncTime(lastAttempt))+"\nLast error: "+(lastError.isEmpty()?"None since opening":lastError);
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
                        .setMessage("The Central Junction remains available while viewing sync history. Stop it to change approved Energy Conduit Tablets.\n\n"+clockDetails())
                        .setPositiveButton("Sync history",(d,w)->showHistory(a))
                        .setNeutralButton("Stop Junction",(d,w)->stopHub()).setNegativeButton("Close",null).show();
                    return;
                }
                setup(a);return;
            }
            if(hubMode()){startHub(a);return;}
            BluetoothDevice peer=selected(a);
            if(peer!=null){start(a,peer,prefs().getBoolean("peerListens",false),false);return;}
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
        CharSequence[] choices={"Manual two-tablet sync","Set up Central Junction Tablet","Set up Energy Conduit Tablet",auto,"View Junction sync history","Clock status"};
        new AlertDialog.Builder(activity).setTitle("Sync settings").setItems(choices,(d,i)->{
            if(i==0)choosePeer(a,false);
            else if(i==1)configureHub(a);
            else if(i==2)choosePeer(a,true);
            else if(i==3){
                if(autoMode()){prefs().edit().putBoolean("peerAuto",false).apply();stateHint="Automatic sync paused";updateStatus();}
                else if(!hubMode()&&selected(a)!=null&&prefs().getBoolean("peerSpoke",false))confirmAuto();
                else message("Set up Energy Conduit first","Choose Set up Energy Conduit Tablet in Sync Settings, then enable auto-sync.");
            }else if(i==4)showHistory(a);else message("Clock status",clockDetails());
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
        prefs().edit().putBoolean("peerHubMode",false).putBoolean("peerSpoke",!startNow).putBoolean("peerAuto",false).putBoolean("peerConflictPending",false)
            .putString("peerAddress",peer.getAddress()).putBoolean("peerListens",listen).remove("peerAckRevision").remove("peerJunctionRevision").remove("lastPeerSync").remove("lastPeerCheck").apply();
        junctionClock.clear();publishClock();cadence.reset("",SystemClock.elapsedRealtime());autoPausedForConflict=false;stateHint="";updateStatus();
        if(startNow)start(adapter,peer,listen,false);
    }
    private void confirmAuto(){
        new AlertDialog.Builder(activity).setTitle("Enable automatic sync?")
            .setMessage("Only while JiggaGrid is open. Saved edits request an immediate Bluetooth exchange with the Central Junction; one-second idle checks fetch remote changes. Conflicts pause auto-sync until you tap Sync. You can turn it off in Sync settings. Enable only where event rules permit.")
            .setPositiveButton("Enable",(d,w)->{
                prefs().edit().putBoolean("peerAuto",true).putBoolean("peerConflictPending",false).apply();
                cadence.reset(prefs().getString("peerAckRevision",""),SystemClock.elapsedRealtime());autoPausedForConflict=false;stateHint="Auto sync on";pollHint="Waiting for app";updateStatus();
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
                prefs().edit().putStringSet("peerHubApproved",addresses).putBoolean("peerHubMode",true).putBoolean("peerAuto",false).apply();
                junctionClock.clear();publishClock();stateHint="";updateStatus();message("Central Junction configured","Tap Start Junction. Tap Stop Junction to pause syncing. The Junction stops when JiggaGrid leaves the foreground.");
            }).setNegativeButton("Cancel",null).show();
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
        if(!foreground||!autoMode())return;
        if(running!=null||pollInFlight){wakePending=true;return;}
        schedulePoll(0);
    }
    void resume(){foreground=true;generation++;publishClock();schedulePoll(0);updateStatus();}
    void pause(){
        foreground=false;generation++;pollInFlight=false;wakePending=false;main.removeCallbacks(pollTask);stopHub();Session s=running;if(s!=null)s.cancel();
    }
    void cancel(){pause();}
    private void poll(){
        if(!foreground)return;
        schedulePoll(SyncCadence.POLL_INTERVAL);
        // The Junction does not run spoke auto-polls. Refresh its authoritative
        // role message after a WebView recovery reload or foreground transition.
        if(hubMode()&&SystemClock.elapsedRealtime()-lastAuthorityPublish>=2400)publishClock();
        if(!autoMode()||running!=null||hub!=null||pollInFlight)return;
        if(!permitted()){pollHint="Nearby devices permission missing";updateStatus();return;}
        final int pollGeneration=generation;pollInFlight=true;wakePending=false;
        web.evaluateJavascript("window.PitCommandPeerInfo ? JSON.stringify(window.PitCommandPeerInfo()) : null",raw->{
            if(pollGeneration!=generation)return;pollInFlight=false;
            if(!foreground||!autoMode()||running!=null||hub!=null)return;
            try{
                Object value=new JSONTokener(raw==null?"null":raw).nextValue();if(!(value instanceof String)){pollHint="Waiting for app";updateStatus();return;}
                JSONObject info=new JSONObject((String)value);if(!info.optBoolean("ok")){pollHint="App sync data unavailable";lastError=info.optString("error","App sync data unavailable");updateStatus();return;}
                JSONObject data=info.getJSONObject("value");lastRevision=data.getString("revision");
                long now=SystemClock.elapsedRealtime();boolean editing=data.getBoolean("editing");boolean due=cadence.observe(lastRevision,editing,now);
                if(!autoPausedForConflict&&due){
                    BluetoothAdapter a=adapter();BluetoothDevice d=a!=null&&a.isEnabled()?selected(a):null;
                    if(d==null){pollHint="Bluetooth unavailable";lastError="Bluetooth off or remembered partner not paired";cadence.failure(false,now);updateStatus();return;}
                    stateHint="";start(a,d,false,true);
                }else {
                    pollHint=autoPausedForConflict?"Review conflict":editing?"Waiting for editing to finish":cadence.pending(lastRevision)?"Changes pending / retry":"Watching for changes";
                    updateStatus();
                }
            }catch(Exception e){pollHint="App not ready";lastError=e.getClass().getSimpleName();updateStatus();}
            finally{if(wakePending&&running==null){wakePending=false;schedulePoll(0);}}
        });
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
        publishClock();stateHint="";HubLoop loop=new HubLoop(a,allowed);hub=loop;updateStatus();new Thread(loop,"pit-bluetooth-hub").start();
    }
    private void stopHub(){
        HubLoop loop=hub;if(loop!=null){loop.stop();stateHint="";updateStatus();}
    }
    private final class HubLoop implements Runnable {
        final BluetoothAdapter adapter;final Set<String> allowed;
        volatile boolean stopped;volatile BluetoothServerSocket listener;volatile Session active;
        HubLoop(BluetoothAdapter adapter,Set<String> allowed){this.adapter=adapter;this.allowed=allowed;}
        void stop(){stopped=true;Session s=active;if(s!=null)s.cancel();BluetoothServerSocket l=listener;if(l!=null)try{l.close();}catch(IOException ignored){}}
        public void run(){
            String problem="";
            try{
                listener=adapter.listenUsingRfcommWithServiceRecord("JiggaGrid Sync",service());
                if(stopped){listener.close();return;}
                main.post(()->{if(hub==this)updateStatus();});
                while(!stopped){
                    BluetoothSocket incoming=listener.accept();
                    if(stopped){incoming.close();break;}
                    BluetoothDevice peer=incoming.getRemoteDevice();
                    if(!allowed.contains(peer.getAddress())||peer.getBondState()!=BluetoothDevice.BOND_BONDED){incoming.close();main.post(()->{if(hub==this){lastError="Unapproved or unpaired tablet rejected";stateHint="Unapproved tablet rejected";updateStatus();}});continue;}
                    Session session=new Session(adapter,peer,true,false,true,incoming);active=session;
                    if(stopped){session.cancel();break;}
                    main.post(()->{if(hub==this){lastAttempt=appTime();stateHint="";updateStatus();}});
                    session.watchdog=()->session.cancel();main.postDelayed(session.watchdog,180000);
                    session.run();active=null;
                    main.post(()->{if(hub==this)updateStatus();});
                }
            }catch(Exception e){if(!stopped)problem=e.getMessage()==null?"Bluetooth listener stopped":e.getMessage();}
            finally{
                stop();final String reason=problem;
                main.post(()->{if(hub==this){hub=null;stateHint=reason.isEmpty()?"":"Junction unavailable";if(!reason.isEmpty())lastError=reason;updateStatus();if(!reason.isEmpty()&&foreground)message("Junction unavailable",reason);}});
            }
        }
    }
    private final class Session implements Runnable {
        final BluetoothAdapter adapter; final BluetoothDevice peer; final boolean listen,automatic,hubSession;
        volatile boolean cancelled=false,applied=false,remoteAuto=false,needsReview=false;
        String committedRevision="",knownJunctionRevision="",remoteCommittedRevision="";
        boolean probeOnly=false;
        long firstReceivedMs=0;
        volatile BluetoothServerSocket server; volatile BluetoothSocket socket;
        volatile AlertDialog question; volatile CountDownLatch questionLatch;
        ProgressDialog progress; Runnable watchdog;
        Session(BluetoothAdapter a,BluetoothDevice p,boolean l,boolean automatic,boolean hubSession,BluetoothSocket accepted){adapter=a;peer=p;listen=l;this.automatic=automatic;this.hubSession=hubSession;socket=accepted;}
        void check() throws IOException {if(cancelled)throw new IOException("Sync cancelled or timed out");}
        void close(){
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
            boolean completed=done.await(135,TimeUnit.SECONDS);questionLatch=null;
            main.post(()->{if(question!=null){question.dismiss();question=null;}});
            check(); if(!completed||choice.get()<0)throw new IOException("Sync cancelled; review records and try again");
            return choice.get();
        }
        void send(DataOutputStream out,JSONObject data)throws Exception{
            check();byte[] bytes=data.toString().getBytes(StandardCharsets.UTF_8);
            if(bytes.length<2||bytes.length>MAX_FRAME)throw new IOException("Sync package too large");
            out.writeInt(bytes.length);out.write(bytes);out.flush();
        }
        JSONObject recv(DataInputStream in)throws Exception{
            check();int n=in.readInt();if(n<2||n>MAX_FRAME)throw new IOException("Rejected oversized or invalid package");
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
                JSONObject frame=firstFrame==null?expect(in,"snapshot"):firstFrame;
                long receivedMs=firstFrame==null?System.currentTimeMillis():firstReceivedMs;
                if(!"snapshot".equals(frame.optString("type")))throw new IOException("Invalid sync request");
                remoteAuto=frame.optBoolean("automatic",false);remote=frame.getJSONObject("state");
                send(out,withJunctionClock(packet("snapshot").put("state",local),receivedMs));
            }else{
                JSONObject request=packet("snapshot").put("state",local).put("automatic",automatic);
                long sent=SystemClock.elapsedRealtime();
                send(out,request);JSONObject reply=expect(in,"snapshot");long received=SystemClock.elapsedRealtime();
                remote=reply.getJSONObject("state");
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
                    if(!"changed".equals(answer))throw new IOException("Incompatible revision check response; update both Lab tablets");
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

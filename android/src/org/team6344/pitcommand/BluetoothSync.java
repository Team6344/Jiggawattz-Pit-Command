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
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.webkit.WebView;
import android.widget.TextView;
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
    private static final UUID SERVICE=UUID.fromString("c6344000-89fa-4da3-a6ab-571e61f06344");
    private static final int MAX_FRAME=2*1024*1024;
    private final Activity activity;
    private final WebView web;
    private final TextView status;
    private final Handler main=new Handler(Looper.getMainLooper());
    private volatile Session running;
    private boolean configureAfterPermission;
    BluetoothSync(Activity activity,WebView web,TextView status){
        this.activity=activity;this.web=web;this.status=status;updateStatus();
    }
    private void updateStatus(){
        long time=activity.getPreferences(Context.MODE_PRIVATE).getLong("lastPeerSync",0);
        boolean configured=activity.getPreferences(Context.MODE_PRIVATE).contains("peerAddress");
        status.setText(time==0?(configured?"Ready to sync":"Set up sync"):"Last sync "+DateFormat.getDateTimeInstance(DateFormat.SHORT,DateFormat.SHORT).format(new Date(time)));
        status.setContentDescription("Sync setup. "+status.getText());
    }
    void open(){open(false);}
    void configure(){open(true);}
    private void open(boolean configure){
        if(running!=null)return;
        if(Build.VERSION.SDK_INT>=31 && activity.checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT)!=PackageManager.PERMISSION_GRANTED){
            configureAfterPermission=configure;
            activity.requestPermissions(new String[]{Manifest.permission.BLUETOOTH_CONNECT},REQUEST);return;
        }
        try {
            BluetoothManager manager=(BluetoothManager)activity.getSystemService(Context.BLUETOOTH_SERVICE);
            BluetoothAdapter adapter=manager==null?null:manager.getAdapter();
            if(adapter==null||!adapter.isEnabled()){message("Bluetooth unavailable","Turn on Bluetooth in Android settings, then pair the two tablets there. No Wi-Fi is required.");return;}
            ArrayList<BluetoothDevice> paired=new ArrayList<>(adapter.getBondedDevices());
            paired.sort(Comparator.comparing(BluetoothSync::label));
            if(paired.isEmpty()){message("Pair a tablet first","Use Android Bluetooth settings to pair both tablets. Return here and tap Sync. Do not create a Wi-Fi hotspot.");return;}
            String saved=activity.getPreferences(Context.MODE_PRIVATE).getString("peerAddress","");
            if(!configure){
                for(BluetoothDevice device:paired){
                    if(saved.equals(device.getAddress())){
                        start(adapter,device,activity.getPreferences(Context.MODE_PRIVATE).getBoolean("peerListens",false));
                        return;
                    }
                }
            }
            // One-time setup. Never silently choose an unrelated paired device;
            // the setup dialog identifies the proposed partner explicitly.
            if(paired.size()==1){chooseRole(adapter,paired.get(0));return;}
            CharSequence[] names=new CharSequence[paired.size()];
            for(int i=0;i<names.length;i++)names[i]=label(paired.get(i));
            new AlertDialog.Builder(activity).setTitle("Choose sync partner")
                .setItems(names,(d,i)->chooseRole(adapter,paired.get(i))).setNegativeButton("Cancel",null).show();
        }catch(SecurityException e){message("Bluetooth permission","Allow Nearby devices access for Pit Command in Android settings.");}
    }
    void permissionResult(){if(Build.VERSION.SDK_INT<31||activity.checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT)==PackageManager.PERMISSION_GRANTED)open(configureAfterPermission);else message("Sync not enabled","Nearby devices permission was not granted. Your local records are unchanged.");}
    private static String label(BluetoothDevice device){
        String name=device.getName();
        return (name==null||name.trim().isEmpty()?"Paired device":name)+" · "+device.getAddress();
    }
    private void chooseRole(BluetoothAdapter adapter,BluetoothDevice peer){
        new AlertDialog.Builder(activity).setTitle("One-time sync setup")
            .setMessage("Partner: "+label(peer)+"\n\nChoose Tablet A on one device and Tablet B on the other. Both can edit. After setup, students just tap Sync on both tablets. Hold Sync to change the setup.")
            .setPositiveButton("Tablet B",(d,w)->rememberAndStart(adapter,peer,false))
            .setNeutralButton("Tablet A",(d,w)->rememberAndStart(adapter,peer,true)).setNegativeButton("Cancel",null).show();
    }
    private void rememberAndStart(BluetoothAdapter adapter,BluetoothDevice peer,boolean listen){
        activity.getPreferences(Context.MODE_PRIVATE).edit().putString("peerAddress",peer.getAddress()).putBoolean("peerListens",listen).apply();
        updateStatus();start(adapter,peer,listen);
    }
    private void message(String title,String body){
        if(!activity.isFinishing())new AlertDialog.Builder(activity).setTitle(title).setMessage(body).setPositiveButton("OK",null).show();
    }
    void cancel(){Session s=running;if(s!=null)s.cancel();}
    private void start(BluetoothAdapter adapter,BluetoothDevice peer,boolean listen){
        if(running!=null)return;
        Session session=new Session(adapter,peer,listen);running=session;
        session.progress=ProgressDialog.show(activity,"Pit Command sync","Tap Sync on the other tablet…",true,true,d->session.cancel());
        session.progress.setCanceledOnTouchOutside(false);
        session.watchdog=()->session.cancel();
        main.postDelayed(session.watchdog,180000);
        new Thread(session,"pit-bluetooth-sync").start();
    }
    private final class Session implements Runnable {
        final BluetoothAdapter adapter; final BluetoothDevice peer; final boolean listen;
        volatile boolean cancelled=false,applied=false,attemptedApply=false;
        volatile BluetoothServerSocket server; volatile BluetoothSocket socket;
        volatile AlertDialog question; volatile CountDownLatch questionLatch;
        ProgressDialog progress; Runnable watchdog;
        Session(BluetoothAdapter a,BluetoothDevice p,boolean l){adapter=a;peer=p;listen=l;}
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
            if(listen){
                server=adapter.listenUsingRfcommWithServiceRecord("Pit Command Sync",SERVICE);
                check();
                BluetoothSocket incoming=server.accept(90000);
                socket=incoming; check();
                if(!peer.getAddress().equals(incoming.getRemoteDevice().getAddress()))throw new IOException("Rejected a different paired device");
                server.close();server=null;
            }else{
                // Students may press either tablet first. Retry while the
                // other tablet opens its paired listener, but never scan or
                // connect to any other device.
                long deadline=SystemClock.elapsedRealtime()+45000;
                while(true){
                    check();
                    socket=peer.createRfcommSocketToServiceRecord(SERVICE);
                    try{check();socket.connect();check();break;}
                    catch(IOException error){
                        try{socket.close();}catch(IOException ignored){}
                        socket=null;check();
                        if(SystemClock.elapsedRealtime()>=deadline)throw new IOException("Other tablet did not respond. Tap Sync on both tablets, or hold Sync to check setup.",error);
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
            main.post(()->{if(cancelled||activity.isFinishing()){done.countDown();return;}web.evaluateJavascript(code.toString(),json->{result.set(json);done.countDown();});});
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
                if(cancelled||activity.isFinishing()){done.countDown();return;}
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
            JSONObject frame=recv(in);if(!type.equals(frame.optString("type")))throw new IOException("Other tablet cancelled or has incompatible sync software");return frame;
        }
        void apply(JSONObject local,JSONObject plan)throws Exception{
            check();
            // Local storage transaction is recoverable by the app after interrupted writes.
            attemptedApply=true;
            JSONObject answer=js("PitCommandPeerApply",local,plan.getJSONObject("state"));
            if(!answer.optBoolean("value"))throw new IOException("Could not apply synced records");
            applied=true;
        }
        JSONObject plan(JSONObject local,JSONObject remote,JSONObject choices,String resolver)throws Exception{
            return resultObject("PitCommandPeerPlan",local,remote,choices,resolver);
        }
        String summary(JSONObject plan)throws JSONException{
            return "Changes to this tablet: "+plan.getInt("localChanges")+"\nChanges to the other tablet: "+plan.getInt("remoteChanges")+"\nConflicts resolved: "+plan.getJSONArray("resolved").length()+"\n\nBoth tablets keep individual records. Upcoming match conflicts require a new sign-off.";
        }
        void exchange(DataInputStream in,DataOutputStream out,JSONObject local)throws Exception{
            JSONObject remote;
            if(listen){remote=expect(in,"snapshot").getJSONObject("state");send(out,packet("snapshot").put("state",local));}
            else{send(out,packet("snapshot").put("state",local));remote=expect(in,"snapshot").getJSONObject("state");}
            String resolver=listen?remote.getString("deviceId"):local.getString("deviceId");
            JSONObject choices=new JSONObject(), result;
            if(!listen){
                result=plan(local,remote,choices,resolver);
                JSONArray conflicts=result.getJSONArray("conflicts");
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
                expect(in,"done");
            }else{
                progress("Checking for changes…");
                choices=expect(in,"proposal").getJSONObject("choices");
                result=plan(local,remote,choices,resolver);
                if(result.getJSONArray("conflicts").length()>0)throw new IOException("Unresolved record conflict");
                StringBuilder details=new StringBuilder(summary(result));
                JSONArray resolved=result.getJSONArray("resolved");
                for(int i=0;i<resolved.length();i++)details.append("\n\nChosen: ").append(resolved.getJSONObject(i).getString("chosen"));
                if(resolved.length()>0)choose("Approve conflict resolution",details.toString(),"Apply");
                send(out,packet("ready"));
                expect(in,"applied");
                apply(local,result);send(out,packet("done"));
            }
        }
        @Override public void run(){
            boolean success=false;String error="";
            try{
                JSONObject local=resultObject("PitCommandPeerCapture");
                BluetoothSocket connection=connect();progress("Exchanging pit records…");
                DataInputStream in=new DataInputStream(new BufferedInputStream(connection.getInputStream()));
                DataOutputStream out=new DataOutputStream(new BufferedOutputStream(connection.getOutputStream()));
                exchange(in,out,local);success=true;
            }catch(Exception e){error=e.getMessage()==null?"Connection interrupted or other tablet cancelled":e.getMessage();}
            finally{
                close();main.removeCallbacks(watchdog);
                final boolean completed=success, saved=applied;final String reason=error;
                main.post(()->{
                    if(progress!=null)progress.dismiss();if(question!=null)question.dismiss();running=null;
                    if(activity.isFinishing()||activity.isDestroyed())return;
                    if(completed){activity.getPreferences(Context.MODE_PRIVATE).edit().putLong("lastPeerSync",System.currentTimeMillis()).apply();updateStatus();Toast.makeText(activity,"Sync complete · both tablets up to date",Toast.LENGTH_LONG).show();}
                    else {message("Sync not confirmed",reason+(saved?"\n\nThis tablet saved the records. Run sync again to finish.":"\n\nThis tablet did not confirm a saved merge. Run sync again or review records."));}
                    if(attemptedApply)web.reload();
                });
            }
        }
    }
}

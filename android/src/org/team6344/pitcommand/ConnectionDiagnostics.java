/* SPDX-License-Identifier: GPL-3.0-only. Team 6344. */
package org.team6344.pitcommand;

import java.util.*;
import java.text.SimpleDateFormat;

/** Observational only: no radio scans, added traffic or scheduling changes. */
final class ConnectionDiagnostics {
    private static final int LIMIT=16384;
    private final Map<String,Peer> peers=new HashMap<>();
    private final ArrayDeque<String> events=new ArrayDeque<>();
    private long sequence=0,start=-1,end=-1,dropped=0;
    private boolean recording=false;
    private long listenerAttempts=0,listenerReady=0,listenerRetries=0,listenerPeerFailures=0;
    private long lastListenerAttempt=-1,lastListenerReady=-1,lastListenerFailure=-1;
    private String listenerError="";
    synchronized void listenerAttempt(long now,long wall){
        listenerAttempts++;lastListenerAttempt=now;add(wall,now,"Junction","listener_attempt","Opening RFCOMM listener");
    }
    synchronized void listenerReady(long now,long wall){
        listenerReady++;lastListenerReady=now;add(wall,now,"Junction","listener_ready","RFCOMM listener ready");
    }
    synchronized void listenerRetry(long now,long wall,String reason,long delay){
        listenerRetries++;lastListenerFailure=now;listenerError=reason;
        add(wall,now,"Junction","listener_retry","Retry ms: "+delay+" · "+reason);
    }
    synchronized void listenerPeerFailure(long now,long wall,String reason){
        listenerPeerFailures++;add(wall,now,"Junction","incoming_peer_rejected",reason);
    }
    private String listenerCounts(){
        return "Listener attempts: "+listenerAttempts+" · ready: "+listenerReady+" · retries: "+listenerRetries+" · incoming rejected: "+listenerPeerFailures;
    }
    synchronized String listenerSummary(long now){
        return listenerCounts()+"\nLast listener attempt: "+age(lastListenerAttempt,now)+" · ready: "+age(lastListenerReady,now)
            +"\nLast listener error: "+(listenerError.isEmpty()?"None":age(lastListenerFailure,now)+" · "+listenerError);
    }
    private static final class Peer {
        String label; long token,connectedAt=-1,lastHeartbeat=-1,lastSync=-1,lastActivity=-1,maxGap=0;
        long connects=0,drops=0,heartbeats=0,syncs=0,lastDuration=-1,failed=0;
        long tx=0,rx=0,txFull=0,rxFull=0,txDelta=0,rxDelta=0,txControl=0,rxControl=0;
        String reason="";boolean online=false;
    }
    private Peer peer(String id,String label){Peer p=peers.get(id);if(p==null){p=new Peer();peers.put(id,p);}p.label=label;return p;}
    synchronized long accepted(String id,String label,long now,long wall){
        Peer p=peer(id,label);
        if(p.online){p.online=false;p.drops++;event(wall,now,id,p,"superseded","New connection accepted");}
        p.token=++sequence;p.connectedAt=-1;p.lastHeartbeat=-1;p.lastActivity=now;p.reason="";
        event(wall,now,id,p,"connection_attempt","Paired RFCOMM accepted");
        return p.token;
    }
    private Peer active(String id,long token){Peer p=peers.get(id);return p!=null&&p.token==token?p:null;}
    synchronized void connected(String id,long token,long now,long wall){
        Peer p=active(id,token);if(p==null)return;p.online=true;p.connects++;p.connectedAt=p.lastActivity=now;p.lastHeartbeat=-1;
        event(wall,now,id,p,"connected","Handshake confirmed");
    }
    synchronized void frame(String id,long token,boolean tx,String type,long bytes){
        Peer p=active(id,token);if(p==null||bytes<4)return;
        // "control" includes handshake, proposal, ACK and heartbeat frames.
        if(tx){p.tx+=bytes;if("snapshot".equals(type))p.txFull+=bytes;else if("snapshot-delta".equals(type))p.txDelta+=bytes;else p.txControl+=bytes;}
        else{p.rx+=bytes;if("snapshot".equals(type))p.rxFull+=bytes;else if("snapshot-delta".equals(type))p.rxDelta+=bytes;else p.rxControl+=bytes;}
    }
    synchronized void heartbeat(String id,long token,long now,long wall){
        Peer p=active(id,token);if(p==null||!p.online)return;
        long gap=p.lastHeartbeat<0?-1:Math.max(0,now-p.lastHeartbeat);
        if(gap>=0)p.maxGap=Math.max(p.maxGap,gap);
        p.lastHeartbeat=p.lastActivity=now;p.heartbeats++;
        event(wall,now,id,p,"heartbeat",gap<0?"First heartbeat":"Gap ms: "+gap);
    }
    synchronized void sync(String id,long token,long now,long wall,long duration){
        Peer p=active(id,token);if(p==null||!p.online)return;
        p.lastSync=p.lastActivity=now;p.lastDuration=duration;p.syncs++;
        event(wall,now,id,p,"sync_complete","Duration ms: "+duration);
    }
    synchronized void disconnected(String id,long token,long now,long wall,String reason){
        Peer p=active(id,token);if(p==null)return;
        if(p.online)p.drops++;
        if(!reason.isEmpty())p.failed++;
        p.online=false;p.connectedAt=-1;p.lastActivity=now;p.reason=reason.isEmpty()?"Closed locally":reason;
        event(wall,now,id,p,"disconnected",p.reason);
    }
    synchronized void start(long now,long wall,Set<String> approved){
        if(recording)return;
        events.clear();dropped=0;start=now;end=-1;recording=true;
        add(wall,now,"Junction","test_start","Existing links recorded below");
        add(wall,now,"Junction","listener_baseline",listenerCounts());
        for(String id:approved){Peer p=peers.get(id);if(p!=null)event(wall,now,id,p,"baseline",p.online?"Connected; uptime ms: "+Math.max(0,now-p.connectedAt):"Disconnected");}
    }
    synchronized void stop(long now,long wall){if(!recording)return;for(Map.Entry<String,Peer> entry:peers.entrySet())event(wall,now,entry.getKey(),entry.getValue(),"final_counters","Cumulative complete framed bytes");add(wall,now,"Junction","listener_final",listenerCounts());add(wall,now,"Junction","test_stop","");recording=false;end=now;}
    synchronized boolean recording(){return recording;}
    synchronized boolean hasLog(){return start>=0;}
    private static String duration(long ms){if(ms<0)return "—";long s=ms/1000;return s/3600+"h "+(s%3600)/60+"m "+s%60+"s";}
    private static String age(long t,long now){return t<0?"Never":duration(Math.max(0,now-t))+" ago";}
    synchronized String summary(long now,Map<String,String> approved){
        StringBuilder b=new StringBuilder();
        b.append(recording?"TEST RUNNING":start>=0?"TEST STOPPED":"NO TEST RUNNING");
        if(start>=0)b.append(" · ").append(duration(Math.max(0,(recording?now:end)-start))).append(" · ").append(events.size()).append(" logged events");
        if(dropped>0)b.append(" · ").append(dropped).append(" oldest entries discarded");
        b.append("\nActive Bluetooth Classic RSSI: unavailable through Android's connected socket API. Link health is measured using received heartbeat activity, not RF signal strength.\n");
        b.append(listenerSummary(now)).append("\n");
        if(approved.isEmpty())return b.append("\nNo approved Conduit tablets.").toString();
        for(Map.Entry<String,String> entry:approved.entrySet()){
            Peer p=peers.get(entry.getKey());b.append("\n").append(entry.getValue()).append("\n");
            if(p==null){b.append("Not connected · no activity this app session\n");continue;}
            b.append(p.online?(p.lastHeartbeat<0?"Connected · awaiting heartbeat":(now-p.lastHeartbeat<=14000?"Connected · heartbeat current":"Connected · heartbeat delayed")):"Disconnected");
            if(p.online)b.append(" · uptime ").append(duration(now-p.connectedAt));
            b.append("\nLast heartbeat: ").append(age(p.lastHeartbeat,now)).append(" · ").append(p.heartbeats).append(" received");
            b.append("\nLongest heartbeat gap: ").append(p.maxGap==0?"—":String.format(Locale.ROOT,"%.1f s",p.maxGap/1000.0));
            b.append("\nLast sync: ").append(age(p.lastSync,now)).append(" · ").append(p.syncs).append(" completed");
            if(p.lastDuration>=0)b.append(" · ").append(p.lastDuration).append(" ms");
            b.append("\nLast activity: ").append(age(p.lastActivity,now));
            b.append("\nConnections: ").append(p.connects).append(" · closes: ").append(p.drops).append(" · errors: ").append(p.failed);
            b.append("\nTX/RX framed bytes: ").append(p.tx).append(" / ").append(p.rx);
            b.append("\nFull: ").append(p.txFull).append(" / ").append(p.rxFull)
              .append(" · Delta: ").append(p.txDelta).append(" / ").append(p.rxDelta)
              .append(" · Control: ").append(p.txControl).append(" / ").append(p.rxControl);
            if(!p.reason.isEmpty())b.append("\nLast close: ").append(p.reason);
            b.append("\n");
        }
        b.append("\nCounts are since JiggaGrid opened; CSV samples cumulative per-peer complete framed UTF-8 bytes (4-byte length prefix included; partial frames and radio overhead excluded). Subtract baseline from final counters for test traffic.");
        return b.toString();
    }
    private void event(long wall,long now,String id,Peer p,String type,String detail){add(wall,now,p.label,type,detail,p);}
    private void add(long wall,long now,String name,String type,String detail){add(wall,now,name,type,detail,null);}
    private void add(long wall,long now,String name,String type,String detail,Peer p){
        if(!recording)return;
        if(events.size()>=LIMIT){events.removeFirst();dropped++;}
        String iso=new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSSXXX",Locale.US).format(new Date(wall));
        events.addLast(csv(iso)+","+Math.max(0,now-start)+","+csv(name)+","+csv(type)+","+csv(detail)+(p==null?",,,,,,,,":","+p.tx+","+p.rx+","+p.txFull+","+p.rxFull+","+p.txDelta+","+p.rxDelta+","+p.txControl+","+p.rxControl));
    }
    private static String csv(String value){
        String v=value==null?"":value.replace("\r"," ").replace("\n"," ");
        if(v.length()>240)v=v.substring(0,240);
        if(!v.isEmpty()&&"=+-@".indexOf(v.charAt(0))>=0)v="'"+v;
        return "\""+v.replace("\"","\"\"")+"\"";
    }
    synchronized String export(){
        StringBuilder b=new StringBuilder("timestamp,elapsed_ms,tablet,event,detail,tx_bytes,rx_bytes,tx_full_bytes,rx_full_bytes,tx_delta_bytes,rx_delta_bytes,tx_control_bytes,rx_control_bytes\n");
        if(dropped>0)b.append("\"\",0,\"Junction\",\"truncated\",\"").append(dropped).append(" older entries discarded\",,,,,,,,\n");
        for(String line:events)b.append(line).append('\n');
        return b.toString();
    }
}

/* SPDX-License-Identifier: GPL-3.0-only. */
package org.team6344.pitcommand;
import java.util.*;
public final class ConnectionDiagnosticsTest {
    static int n=0; static void check(boolean x,String message){n++;if(!x)throw new AssertionError(message);}
    public static void main(String[] args){
        ConnectionDiagnostics d=new ConnectionDiagnostics();
        Set<String> approved=new LinkedHashSet<>(Arrays.asList("A","B"));
        Map<String,String> labels=new LinkedHashMap<>();labels.put("A","Alpha");labels.put("B","Bravo");
        long a=d.accepted("A","Alpha",0,1000);d.connected("A",a,20,1020);
        check(d.summary(25,labels).contains("awaiting heartbeat"),"connected pre-heartbeat");
        check(d.summary(25,labels).contains("Bravo\nNot connected"),"unseen peer");
        check(!d.hasLog(),"no test until explicit start");
        d.listenerAttempt(50,1050);d.listenerReady(60,1060);
        d.start(100,1100,approved);
        d.listenerRetry(150,1150,"Accept connection: read ret: -1",2000);
        d.listenerAttempt(2150,3150);d.listenerReady(2151,3151);
        d.listenerPeerFailure(2152,3152,"Unapproved peer rejected");
        check(d.listenerSummary(3000).contains("attempts: 2 · ready: 2 · retries: 1 · incoming rejected: 1"),"listener counters separate from peers");
        check(d.listenerSummary(3000).contains("read ret: -1"),"raw listener error remains after successful recovery");
        check(d.export().contains("listener_baseline")&&d.export().contains("listener_retry")&&d.export().contains("incoming_peer_rejected"),"listener CSV events");
        d.frame("A",a,true,"snapshot",1200);d.frame("A",a,false,"snapshot-delta",100);d.frame("A",a,true,"pong",60);d.heartbeat("A",a,1000,2000);d.heartbeat("A",a,8000,9000);d.sync("A",a,8100,9100,95);
        check(d.summary(8101,labels).contains("7.0 s"),"measured gap");
        check(d.summary(8101,labels).contains("heartbeat current"),"healthy activity");
        check(d.summary(23000,labels).contains("heartbeat delayed"),"stale activity distinct from RSSI");
        check(d.export().contains("sync_complete")&&d.export().contains("Duration ms: 95"),"logged sync duration");
        check(d.export().contains("baseline"),"test starts on existing connection");
        check(d.summary(8101,labels).contains("TX/RX framed bytes: 1260 / 100"),"completed byte counters");
        check(d.export().contains(",1260,100,1200,0,0,100,60,0"),"CSV cumulative traffic breakdown");
        long b=d.accepted("B","=Bravo",8200,9200);d.connected("B",b,8210,9210);
        d.disconnected("A",a,9000,10000,"range lost");
        check(d.summary(9001,labels).contains("Last close: range lost"),"drop reason");
        long a2=d.accepted("A","Alpha",10000,11000);d.connected("A",a2,10010,11010);
        d.disconnected("A",a,10020,11020,"stale worker");d.frame("A",a,true,"snapshot",500);
        check(d.summary(10030,labels).contains("1260 / 100"),"stale traffic ignored; totals survive reconnect");
        check(!d.summary(10030,labels).contains("stale worker"),"stale worker cannot invalidate new connection");
        check(d.summary(10030,labels).contains("Connections: 2"),"reconnect count");
        check(d.export().contains("'=Bravo"),"CSV formula escaping");
        d.stop(12000,13000);check(d.export().contains("listener_final"),"listener counters captured at test end");String saved=d.export();d.heartbeat("A",a2,13000,14000);
        check(!d.recording()&&d.export().equals(saved),"stop freezes log, activity continues");
        d.start(15000,16000,approved);
        check(!d.export().contains("range lost"),"new test resets log");
        for(int i=0;i<17000;i++)d.heartbeat("A",a2,16000+i,17000+i);
        check(d.export().contains("truncated"),"bounded buffer signals dropped oldest entries");
        check(d.export().split("\n").length<=16386,"hard log bound");
        d.stop(40000,41000);check(d.summary(40000,labels).contains("TEST STOPPED"),"stopped summary");
        System.out.println(n+" connection diagnostics assertions passed");
    }
}

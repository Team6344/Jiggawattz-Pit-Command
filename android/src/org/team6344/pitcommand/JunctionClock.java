/* SPDX-License-Identifier: GPL-3.0-only. Team 6344. */
package org.team6344.pitcommand;

/** Estimate Junction UTC using a paired request/response and a monotonic local clock.
 * Never modifies Android time or participates in record conflict resolution. */
final class JunctionClock {
    static final long MAX_NETWORK_MS=2000, STALE_MS=120000;
    private long anchorEpoch, anchorElapsed=-1;
    synchronized void clear(){anchorElapsed=-1;}
    synchronized boolean sample(long sentElapsed,long receivedElapsed,long hubReceived,long hubSent){
        // Bound timestamps and round-trip delay; subtract Junction processing time.
        if(hubReceived<946684800000L||hubSent>4102444800000L||hubSent<hubReceived||sentElapsed<0||receivedElapsed<sentElapsed)return false;
        long total=receivedElapsed-sentElapsed, processing=hubSent-hubReceived;
        if(total>25000||processing>total+10)return false;
        long network=Math.max(0,total-processing);
        if(network>MAX_NETWORK_MS)return false;
        anchorEpoch=hubSent+network/2;anchorElapsed=receivedElapsed;return true;
    }
    synchronized boolean known(){return anchorElapsed>=0;}
    synchronized long age(long elapsed){return known()?Math.max(0,elapsed-anchorElapsed):Long.MAX_VALUE;}
    synchronized long now(long elapsed,long localWall){return known()?anchorEpoch+Math.max(0,elapsed-anchorElapsed):localWall;}
    synchronized boolean stale(long elapsed){return age(elapsed)>STALE_MS;}
}

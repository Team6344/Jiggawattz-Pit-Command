/* SPDX-License-Identifier: GPL-3.0-only. Team 6344. */
package org.team6344.pitcommand;

/** Compact status is derived only from native connection and durable ACK facts.
 * A socket, handshake or past successful sync alone is never green. */
final class SyncStatusPolicy {
    static final String SYNCED="synced", SYNCING="syncing", RECONNECTING="reconnecting", ERROR="error", IDLE="idle";
    private SyncStatusPolicy(){}
    static boolean latest(boolean healthy,boolean revisionKnown,String latest,String ack){
        return healthy&&revisionKnown&&latest!=null&&!latest.isEmpty()&&latest.equals(ack);
    }
    static String hub(boolean foreground,boolean manuallyStopped,boolean radioReady,boolean running,boolean listening,boolean active,int connected,int confirmed,boolean conflict){
        if(!foreground||manuallyStopped)return IDLE;
        if(!radioReady||conflict)return ERROR;
        if(active)return SYNCING;
        return running&&listening&&connected==3&&confirmed==3?SYNCED:RECONNECTING;
    }
    static String client(boolean configured,boolean foreground,boolean auto,boolean manual,boolean connected,boolean syncing,boolean localCurrent,boolean remoteCurrent,boolean conflict,boolean unavailable,boolean manualFailed){
        if(!configured||!foreground)return IDLE;
        if(conflict||unavailable&&(auto||manual||connected||syncing)||manualFailed)return ERROR;
        if(syncing||manual&&connected)return SYNCING;
        if(connected&&localCurrent&&remoteCurrent)return SYNCED;
        if(auto||manual||connected)return RECONNECTING;
        return IDLE;
    }
    static String clientLabel(String state){
        if(SYNCED.equals(state))return "Synced";
        if(SYNCING.equals(state))return "Syncing";
        if(RECONNECTING.equals(state))return "Reconnecting";
        if(ERROR.equals(state))return "Sync error";
        return "Sync";
    }
}

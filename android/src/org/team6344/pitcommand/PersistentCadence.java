/* SPDX-License-Identifier: GPL-3.0-only. Team 6344. */
package org.team6344.pitcommand;

/** Connection lifetime policy, independent of Android and wall-clock time. */
final class PersistentCadence {
    static final long HEARTBEAT_MS=7000, FULL_MS=60000, DEAD_MS=21000;
    private String localAck="",hubAck="";
    private long lastFull=0;
    private boolean reconciled=false;
    void committed(String local,String hub,long now){localAck=local;hubAck=hub;lastFull=now;reconciled=true;}
    boolean needsMerge(String local,String notice,boolean editing,boolean conflict,boolean manual,long now){
        if(manual)return true;
        if(editing||conflict)return false;
        return !reconciled||!localAck.equals(local)||(notice!=null&&!notice.isEmpty()&&!hubAck.equals(notice))||now-lastFull>=FULL_MS;
    }
    String hubAck(){return hubAck;}
    static long reconnectDelay(int failures){return Math.min(15000,2000L << Math.min(3,Math.max(0,failures-1)));}
}

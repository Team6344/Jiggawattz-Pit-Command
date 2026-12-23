/* SPDX-License-Identifier: GPL-3.0-only. Team 6344, 2026-12-23. */
package org.team6344.pitcommand;

/** Foreground-only scheduler; timestamps use elapsed realtime, not wall time. */
final class SyncCadence {
    static final long DEBOUNCE=2000, PULL_INTERVAL=60000, MAX_BACKOFF=60000;
    private String observed="", confirmed="";
    private long stableSince, lastSuccess=-PULL_INTERVAL, retryAfter;
    private int failures;
    private boolean conflict;
    void reset(String acknowledged,long now){
        confirmed=acknowledged==null?"":acknowledged;observed="";stableSince=now;
        lastSuccess=now-PULL_INTERVAL;retryAfter=now;failures=0;conflict=false;
    }
    boolean observe(String revision,boolean editing,long now){
        if(!revision.equals(observed)){observed=revision;stableSince=now;}
        if(conflict||editing||now<retryAfter||now-stableSince<DEBOUNCE)return false;
        return !observed.equals(confirmed)||now-lastSuccess>=PULL_INTERVAL;
    }
    void success(String revision,long now){
        confirmed=revision;lastSuccess=now;retryAfter=now;failures=0;conflict=false;
    }
    void failure(boolean needsReview,long now){
        conflict=needsReview;
        failures=Math.min(failures+1,5);
        retryAfter=now+Math.min(MAX_BACKOFF,5000L << (failures-1));
    }
    boolean pending(String revision){return !revision.equals(confirmed);}
    boolean conflict(){return conflict;}
}

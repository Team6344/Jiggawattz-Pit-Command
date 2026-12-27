/* SPDX-License-Identifier: GPL-3.0-only. Team 6344, 2026-12-23. */
package org.team6344.pitcommand;

/** Foreground-only scheduler; timestamps use elapsed realtime, not wall time. */
final class SyncCadence {
    // Lab 1.2: reduce the foreground polling/quiet period and idle check
    // by approximately one third, without shortening failure backoffs or
    // changing the full-reconciliation deadline or Bluetooth timeouts.
    static final long POLL_INTERVAL=1350, DEBOUNCE=1350, CHECK_INTERVAL=2700, FULL_INTERVAL=60000, MAX_BACKOFF=60000;
    private String observed="", confirmed="";
    private long stableSince, lastSuccess=-FULL_INTERVAL, lastCheck=-CHECK_INTERVAL, retryAfter;
    private int failures;
    private boolean conflict;
    void reset(String acknowledged,long now){
        confirmed=acknowledged==null?"":acknowledged;observed="";stableSince=now;
        lastSuccess=now-FULL_INTERVAL;lastCheck=now-CHECK_INTERVAL;retryAfter=now;failures=0;conflict=false;
    }
    boolean observe(String revision,boolean editing,long now){
        if(!revision.equals(observed)){observed=revision;stableSince=now;}
        if(conflict||editing||now<retryAfter||now-stableSince<DEBOUNCE)return false;
        return !observed.equals(confirmed)||now-lastCheck>=CHECK_INTERVAL;
    }
    void success(String revision,long now){
        confirmed=revision;lastSuccess=now;checked(now);conflict=false;
    }
    // Only a confirmed local revision may use a lightweight remote check.
    // Periodic full reconciliation is retained as a safety net.
    boolean canProbe(String revision,long now){return !conflict&&!pending(revision)&&now-lastSuccess<FULL_INTERVAL;}
    void checked(long now){lastCheck=now;retryAfter=now;failures=0;}
    static boolean probeMatches(String known,String actual){return known!=null&&!known.isEmpty()&&known.equals(actual);}
    void failure(boolean needsReview,long now){
        conflict=needsReview;
        failures=Math.min(failures+1,5);
        retryAfter=now+Math.min(MAX_BACKOFF,5000L << (failures-1));
    }
    boolean pending(String revision){return !revision.equals(confirmed);}
    boolean conflict(){return conflict;}
}

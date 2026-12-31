/* SPDX-License-Identifier: GPL-3.0-only */
package org.team6344.pitcommand;
final class IdleDimming {
    static final boolean DEFAULT_ENABLED=true;
    static final int DEFAULT_DELAY=60,DEFAULT_DROP=80;
    private IdleDimming(){}
    static int delaySeconds(int seconds){return Math.max(15,Math.min(600,seconds));}
    static long delayMillis(int seconds){return delaySeconds(seconds)*1000L;}
    static int dropPercent(int percent){return Math.max(10,Math.min(80,percent));}
    static float reducedBrightness(float window,int system,int drop){
        float baseline=window>=0&&window<=1?window:Math.max(0,Math.min(255,system))/255f;
        // Never set black or increase an already low brightness.
        return baseline<=0?.02f:Math.min(baseline,Math.max(.02f,baseline*(1f-dropPercent(drop)/100f)));
    }
}

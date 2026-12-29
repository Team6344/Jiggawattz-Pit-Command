/* SPDX-License-Identifier: GPL-3.0-only */
package org.team6344.pitcommand;
public class IdleDimmingTest {
    static void equal(float a,float b){if(Math.abs(a-b)>0.0001)throw new AssertionError(a+" != "+b);}
    public static void main(String[] args){
        equal(IdleDimming.reducedBrightness(.8f,20,50),.4f);
        equal(IdleDimming.reducedBrightness(-1,255,50),.5f);
        equal(IdleDimming.reducedBrightness(.04f,255,80),.02f);
        equal(IdleDimming.reducedBrightness(.01f,255,80),.01f);
        equal(IdleDimming.reducedBrightness(1f,255,500),.2f);
        equal(IdleDimming.reducedBrightness(1f,255,-1),.9f);
        equal(IdleDimming.reducedBrightness(-1,0,50),.02f);
        equal(IdleDimming.delayMillis(-5),15000);
        equal(IdleDimming.delayMillis(999),600000);
        equal(IdleDimming.delayMillis(60),60000);
        System.out.println("Idle dimming: 10 assertions passed.");
    }
}

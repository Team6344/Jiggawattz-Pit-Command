/* SPDX-License-Identifier: GPL-3.0-only. Team 6344. */
package org.team6344.pitcommand;
public final class JunctionClockTest {
    private static int checks;
    private static void expect(boolean condition,String label){checks++;if(!condition)throw new AssertionError(label);}
    public static void main(String[] args){
        long base=1798380000000L;
        JunctionClock c=new JunctionClock();
        expect(!c.known(),"before first sample");
        expect(c.now(1000,base+60000)==base+60000,"local clock fallback");
        expect(c.sample(1000,1200,base+40,base+160),"200 ms RTT including 120 ms hub processing");
        expect(c.known(),"trusted sample");
        expect(c.now(1200,base+60200)==base+200,"fast local clock corrected by one minute");
        expect(c.now(2200,base-58800)==base+1200,"slow or changed system clock does not affect holdover");
        expect(c.age(2200)==1000&&!c.stale(2200),"fresh");
        expect(c.stale(121201)&&c.now(121201,0)==base+120201,"stale holdover still advances");
        expect(!c.sample(2300,5300,base+1300,base+1300),"reject excessive network delay");
        expect(!c.sample(2300,2400,base+1400,base+1300),"reject backward Junction time");
        expect(!c.sample(2300,2400,-1,-1),"older peer lacking timestamps");
        expect(c.now(2400,0)==base+1400,"rejected samples preserve last good estimate");
        expect(c.sample(2500,2600,base+1370,base+1410),"recover with new sample");
        expect(c.now(2600,base-60000)==base+1440,"new anchor corrects slow tablet");
        c.clear();expect(!c.known()&&c.now(2700,base)==base,"role or partner change clears clock");
        System.out.println("Junction clock: "+checks+" assertions passed");
    }
}

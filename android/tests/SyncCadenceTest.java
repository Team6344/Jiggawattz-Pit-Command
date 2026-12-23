/* SPDX-License-Identifier: GPL-3.0-only. Team 6344, 2026-12-23. */
package org.team6344.pitcommand;

public final class SyncCadenceTest {
    private static int checks=0;
    private static void expect(boolean condition,String label){checks++;if(!condition)throw new AssertionError(label);}
    public static void main(String[] args){
        SyncCadence s=new SyncCadence();s.reset("r0",0);
        expect(!s.observe("r0",false,0),"first observation waits");
        expect(s.observe("r0",false,2000),"initial pull");
        s.success("r0",2000);
        expect(!s.observe("r0",false,3000),"no echo after successful sync");
        expect(!s.observe("r1",false,4000),"debounced first edit");
        expect(!s.observe("r2",false,5000),"second edit restarts debounce");
        expect(!s.observe("r2",true,8000),"active editing defers");
        expect(s.observe("r2",false,8001),"edit ready after blur");
        s.failure(false,8001);
        expect(!s.observe("r2",false,12000),"retry backoff");
        expect(s.observe("r2",false,13001),"retry after backoff");
        s.failure(true,13001);
        expect(!s.observe("r2",false,80000),"conflict pauses even periodic pull");
        expect(s.conflict(),"conflict state");
        s.success("r2",80001);
        expect(!s.conflict(),"manual success resumes");
        expect(!s.pending("r2"),"acknowledged local revision");
        expect(s.pending("r3"),"later local edit remains pending");
        expect(!s.observe("r2",false,139999),"quiet until pull interval");
        expect(s.observe("r2",false,140001),"periodic pull fetches hub updates");
        System.out.println("Sync cadence: "+checks+" assertions passed");
    }
}

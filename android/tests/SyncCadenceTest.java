/* SPDX-License-Identifier: GPL-3.0-only. Team 6344, 2026-12-23. */
package org.team6344.pitcommand;

public final class SyncCadenceTest {
    private static int checks=0;
    private static void expect(boolean condition,String label){checks++;if(!condition)throw new AssertionError(label);}
    public static void main(String[] args){
        SyncCadence s=new SyncCadence();s.reset("r0",0);
        expect(s.observe("r0",false,0),"initial reconciliation immediate");
        s.success("r0",0);
        expect(!s.observe("r0",false,999),"no echo before one second");
        expect(s.observe("r0",false,1000),"idle revision check due");
        s.checked(1000);
        expect(s.observe("r1",false,1001),"saved edit triggers immediately");
        expect(!s.observe("r2",true,1002),"new edit deferred while field active");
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
        expect(SyncCadence.POLL_INTERVAL==1000&&SyncCadence.CHECK_INTERVAL==1000&&SyncCadence.FULL_INTERVAL==60000,"shortened cadence");
        expect(!s.observe("r2",false,81000),"quiet until one-second check");
        expect(s.observe("r2",false,81001),"one-second change check");
        expect(s.canProbe("r2",81001),"no local edits; may probe");
        s.checked(81001);
        expect(!s.observe("r2",false,82000),"no repeated probe before interval");
        expect(s.observe("r2",false,82001),"next lightweight check");
        expect(!s.canProbe("r3",82001),"local edits require full merge");
        s.checked(139999);
        expect(s.observe("r2",false,140001),"minute full reconciliation even if idle check just completed");
        expect(!s.canProbe("r2",140001),"full reconciliation at minute even if probes succeed");
        expect(SyncCadence.probeMatches("r0","r0"),"matching revision skips record transfer");
        expect(!SyncCadence.probeMatches("r0","r1"),"changed revision requests full transfer");
        expect(!SyncCadence.probeMatches("","r0"),"unknown revision requires full transfer");
        expect(!SyncCadence.probeMatches("r0",null),"missing remote revision requires full transfer");
        s.success("r2",140001);
        expect(s.canProbe("r2",144001),"successful merge resets full reconciliation deadline");
        System.out.println("Sync cadence: "+checks+" assertions passed");
    }
}

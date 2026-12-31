/* SPDX-License-Identifier: GPL-3.0-only. Team 6344. */
package org.team6344.pitcommand;
public final class LabTabletResetPolicyTest {
    public static void main(String[] args){
        String[] forget={"peerHubMode","peerHubStopped","peerSpoke","peerAuto","peerConflictPending","peerAddress","peerListens","peerHubApproved","peerAckRevision","peerJunctionRevision","lastPeerSync","lastPeerCheck","scoutBridgePinnedPeer","peerLast:AA","peerError:AA","peerName:AA","peerId:AA","peerRole:AA","peerAssignedRole:AA","peerSetupConfirmed","peerSetupRole"};
        String[] retain={"peerDisplayId","peerTabletName","pitCrewRole","TBAKey","dimEnabled","pitRecords","batteryHistory","eventSchedule","peerHubApprovedHistoricalRecord","peerRole","peerAddressBackup","androidPairing","unknownFuturePreference"};
        for(String key:forget)if(!LabTabletResetPolicy.forget(key))throw new AssertionError("Retained setup: "+key);
        for(String key:retain)if(LabTabletResetPolicy.forget(key))throw new AssertionError("Forgot protected value: "+key);
        int guards=0;
        for(String pkg:new String[]{"org.team6344.pitcommand","org.team6344.pitcommand.lab.v2","org.team6344.pitcommand.lab",null}){
            boolean supported="org.team6344.pitcommand".equals(pkg)||"org.team6344.pitcommand.lab.v2".equals(pkg);
            for(int i=0;i<16;i++){
                boolean f=(i&1)!=0,s=(i&2)!=0,b=(i&4)!=0,r=(i&8)!=0;
                if(LabTabletResetPolicy.allowed(pkg,f,s,b,r,"RESET")!=(supported&&f&&s&&b&&!r))throw new AssertionError("Role reset guard failed");
                guards++;
            }
        }
        for(String bad:new String[]{null,"","reset"," RESET","RESET ","role-reset"}){
            if(LabTabletResetPolicy.allowed("org.team6344.pitcommand",true,true,true,false,bad))throw new AssertionError("Incorrect confirmation accepted");
            guards++;
        }
        System.out.println("Bluetooth role reset: "+(forget.length+retain.length+guards)+" preference scope and confirmation assertions passed");
    }
}

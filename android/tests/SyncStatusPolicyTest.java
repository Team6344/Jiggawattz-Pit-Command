/* SPDX-License-Identifier: GPL-3.0-only. Team 6344. */
package org.team6344.pitcommand;
public final class SyncStatusPolicyTest {
    static int count;
    static void expect(boolean x,String msg){count++;if(!x)throw new AssertionError(msg);}
    static void same(String actual,String expected,String msg){expect(expected.equals(actual),msg+": "+actual);}
    public static void main(String[] args){
        expect(!SyncStatusPolicy.latest(false,true,"r","r"),"disconnected cannot be current");
        expect(!SyncStatusPolicy.latest(true,false,"r","r"),"unknown latest revision cannot be current");
        expect(!SyncStatusPolicy.latest(true,true,"",""),"no ACK cannot be current");
        expect(!SyncStatusPolicy.latest(true,true,"new","old"),"stale ACK cannot be current");
        expect(SyncStatusPolicy.latest(true,true,"r","r"),"matching latest valid ACK");
        same(SyncStatusPolicy.hub(true,false,true,true,true,false,3,3,false),"synced","all expected connected and acknowledged");
        same(SyncStatusPolicy.hub(true,false,true,true,true,false,2,2,false),"reconnecting","missing conduit not green");
        same(SyncStatusPolicy.hub(true,false,true,true,true,false,3,2,false),"reconnecting","one stale ACK not green");
        same(SyncStatusPolicy.hub(true,false,true,true,true,true,3,3,false),"syncing","active exchange blue");
        same(SyncStatusPolicy.hub(true,false,true,true,false,false,3,3,false),"reconnecting","listener recovering");
        same(SyncStatusPolicy.hub(true,false,false,false,false,false,0,0,false),"error","no radio permission");
        same(SyncStatusPolicy.hub(true,false,true,true,true,false,3,3,true),"error","conflict");
        same(SyncStatusPolicy.hub(true,true,true,false,false,false,0,0,false),"idle","manual stop neutral");
        same(SyncStatusPolicy.hub(false,false,true,true,true,false,3,3,false),"idle","background neutral");
        same(SyncStatusPolicy.client(true,true,true,false,true,false,true,true,false,false,false),"synced","local and remote ACK current");
        same(SyncStatusPolicy.client(true,true,true,false,true,false,false,true,false,false,false),"reconnecting","new local record pending");
        same(SyncStatusPolicy.client(true,true,true,false,true,false,true,false,false,false,false),"reconnecting","new Junction record pending");
        same(SyncStatusPolicy.client(true,true,true,false,false,false,true,true,false,false,false),"reconnecting","past ACK disconnected");
        same(SyncStatusPolicy.client(true,true,true,false,true,true,true,true,false,false,false),"syncing","active client exchange");
        same(SyncStatusPolicy.client(true,true,true,true,true,false,true,true,false,false,false),"syncing","queued manual check on a current connected peer is blue");
        same(SyncStatusPolicy.client(true,true,true,false,true,false,true,true,true,false,false),"error","client conflict");
        same(SyncStatusPolicy.client(true,true,true,false,false,false,false,false,false,true,false),"error","radio unavailable");
        same(SyncStatusPolicy.client(true,true,false,true,false,false,false,false,false,false,false),"reconnecting","manual connecting");
        same(SyncStatusPolicy.client(true,true,false,false,false,false,false,false,false,false,true),"error","manual error");
        same(SyncStatusPolicy.client(true,true,false,false,false,false,false,false,false,false,false),"idle","manual off");
        same(SyncStatusPolicy.client(false,true,false,false,false,false,false,false,false,true,false),"idle","local tablet");
        same(SyncStatusPolicy.client(true,false,true,false,true,true,true,true,false,false,false),"idle","background neutral");
        same(SyncStatusPolicy.clientLabel("synced"),"Synced","ready label");
        same(SyncStatusPolicy.clientLabel("syncing"),"Syncing","active label");
        same(SyncStatusPolicy.clientLabel("reconnecting"),"Reconnecting","retry label");
        same(SyncStatusPolicy.clientLabel("error"),"Sync error","error label");
        same(SyncStatusPolicy.clientLabel("idle"),"Sync","local label");
        expect(ConnectionModePolicy.autoOnConfigure(false,false,false),"new spoke defaults ON");
        expect(ConnectionModePolicy.autoOnConfigure(true,false,false),"old spoke without preference defaults ON");
        expect(!ConnectionModePolicy.autoOnConfigure(true,true,false),"preserve explicit OFF");
        expect(ConnectionModePolicy.autoOnConfigure(true,true,true),"preserve explicit ON");
        expect(ConnectionModePolicy.legacyStandalone(false,false,true),"legacy only");
        expect(!ConnectionModePolicy.legacyStandalone(true,false,true),"hub remains");
        expect(!ConnectionModePolicy.legacyStandalone(false,true,true),"spoke remains");
        expect(ConnectionModePolicy.legacyKey("peerAddress")&&ConnectionModePolicy.legacyKey("peerListens"),"clear legacy partner config");
        for(String key:new String[]{"peerHubApproved","peerDisplayId","peerTabletName","pitRecords","batteryHistory","tbaapikey","dimEnabled"})expect(!ConnectionModePolicy.legacyKey(key),"keep "+key);
        expect(ConnectionModePolicy.startHub(true,true,true,false,true,false),"configured foreground auto starts");
        expect(!ConnectionModePolicy.startHub(true,true,true,true,true,false),"manual stop persists on resume");
        expect(!ConnectionModePolicy.startHub(true,false,true,false,true,false),"no background radio");
        expect(!ConnectionModePolicy.startHub(true,true,false,false,true,false),"wait for ready document");
        expect(!ConnectionModePolicy.startHub(true,true,true,false,false,false),"no silent permission request");
        expect(!ConnectionModePolicy.startHub(true,true,true,false,true,true),"no duplicate loop");
        System.out.println("Compact sync status and lifecycle: "+count+" assertions passed");
    }
}

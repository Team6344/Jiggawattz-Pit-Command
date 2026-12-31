/* SPDX-License-Identifier: GPL-3.0-only. Team 6344. */
package org.team6344.pitcommand;

import java.util.Arrays;

/** Allow-list only: no WebView records, device identity, or other app prefs. */
final class LabTabletResetPolicy {
    private LabTabletResetPolicy(){}
    static boolean availableForPackage(String name){
        return "org.team6344.pitcommand".equals(name)||"org.team6344.pitcommand.lab.v2".equals(name);
    }
    static boolean allowed(String name,boolean foreground,boolean settingsVisible,boolean bundledDocument,boolean resetting,String confirmation){
        return availableForPackage(name)&&foreground&&settingsVisible&&bundledDocument&&!resetting&&"RESET".equals(confirmation);
    }
    static boolean forget(String key){
        return Arrays.asList("peerHubMode","peerHubStopped","peerSpoke","peerAuto","peerConflictPending",
            "peerAddress","peerListens","peerHubApproved","peerAckRevision","peerJunctionRevision",
            "lastPeerSync","lastPeerCheck","scoutBridgePinnedPeer").contains(key)
            ||key.startsWith("peerLast:")||key.startsWith("peerError:")
            ||key.startsWith("peerAssignedRole:")||key.equals("peerSetupConfirmed")||key.equals("peerSetupRole")||key.startsWith("peerName:")||key.startsWith("peerId:")||key.startsWith("peerRole:");
    }
}

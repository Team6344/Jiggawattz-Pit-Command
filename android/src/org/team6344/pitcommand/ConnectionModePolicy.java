/* SPDX-License-Identifier: GPL-3.0-only. Team 6344. */
package org.team6344.pitcommand;
import java.util.Arrays;
/** Connection setup only. Does not touch Android bonds or app journal. */
final class ConnectionModePolicy {
    private ConnectionModePolicy(){}
    static boolean legacyStandalone(boolean hub,boolean spoke,boolean savedPartner){return !hub&&!spoke&&savedPartner;}
    static boolean legacyKey(String key){
        return Arrays.asList("peerAddress","peerListens","peerAuto","peerConflictPending","peerAckRevision","peerJunctionRevision","lastPeerSync","lastPeerCheck").contains(key);
    }
    static boolean autoOnConfigure(boolean alreadySpoke,boolean savedAuto,boolean explicitAuto){return !alreadySpoke||!savedAuto||explicitAuto;}
    static boolean startHub(boolean configured,boolean foreground,boolean documentReady,boolean manuallyStopped,boolean radioReady,boolean existingLoop){return configured&&foreground&&documentReady&&!manuallyStopped&&radioReady&&!existingLoop;}
}

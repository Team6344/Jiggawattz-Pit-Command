/* SPDX-License-Identifier: GPL-3.0-only. Team 6344. */
package org.team6344.pitcommand;
final class ApplicationResetPolicy {
    private ApplicationResetPolicy(){}
    interface ClearRequest { boolean clearOwnAppData(); }
    static boolean allowed(boolean foreground,boolean settingsVisible,boolean bundledDocument,boolean resetting,String confirmation){
        return foreground&&settingsVisible&&bundledDocument&&!resetting&&"RESET".equals(confirmation);
    }
    static boolean request(Runnable stopConnections,ClearRequest request){
        stopConnections.run();
        return request.clearOwnAppData();
    }
}

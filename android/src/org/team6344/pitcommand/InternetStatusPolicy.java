// SPDX-License-Identifier: GPL-3.0-only
package org.team6344.pitcommand;
final class InternetStatusPolicy {
    static String state(boolean known,boolean active,boolean internet,boolean validated){
        if(!known)return "unknown";
        if(!active)return "offline";
        return internet&&validated?"online":"unvalidated";
    }
}

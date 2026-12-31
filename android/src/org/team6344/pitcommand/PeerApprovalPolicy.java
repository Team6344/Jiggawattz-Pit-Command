/* SPDX-License-Identifier: GPL-3.0-only */
package org.team6344.pitcommand;
import java.util.*;
final class PeerApprovalPolicy {
    private PeerApprovalPolicy(){}
    static Set<String> change(Set<String> approved,String address,boolean allow,boolean bonded){
        Set<String> next=new HashSet<>(approved);
        if(allow){
            if(!bonded||next.size()>=3&&!next.contains(address))return null;
            next.add(address);
        }else next.remove(address);
        return next;
    }
    static boolean allows(Set<String> approved,String address,boolean bonded){return bonded&&approved.contains(address);}
    static boolean validRole(String role){return Arrays.asList("mechanical","electrical","controls").contains(role);}
    static boolean validAssignment(Map<String,String> assignments,String address,String role){
        if(!validRole(role))return false;
        for(Map.Entry<String,String> entry:assignments.entrySet())if(!address.equals(entry.getKey())&&role.equals(entry.getValue()))return false;
        return true;
    }
    static boolean configurationAckMatches(String expected,String received){return expected!=null&&expected.length()==36&&expected.equals(received);}
}

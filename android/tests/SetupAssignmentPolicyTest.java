/* SPDX-License-Identifier: GPL-3.0-only. Team 6344. */
package org.team6344.pitcommand;
import java.util.*;
public final class SetupAssignmentPolicyTest{
    private static int n;
    private static void expect(boolean value,String detail){n++;if(!value)throw new AssertionError(detail);}
    public static void main(String[] args){
        expect(!PeerApprovalPolicy.validRole("all"),"no client admin");
        expect(!PeerApprovalPolicy.validRole("drive"),"no client drive");
        expect(!PeerApprovalPolicy.validRole(""),"no empty role");
        Map<String,String> assigned=new HashMap<>();
        assigned.put("a","mechanical");assigned.put("b","electrical");
        expect(!PeerApprovalPolicy.validAssignment(assigned,"c","mechanical"),"unique role");
        expect(PeerApprovalPolicy.validAssignment(assigned,"a","mechanical"),"retain role");
        expect(PeerApprovalPolicy.validAssignment(assigned,"c","controls"),"free role");
        expect(!PeerApprovalPolicy.validAssignment(assigned,"a","electrical"),"reject reassignment to occupied role");
        assigned.remove("b");
        expect(PeerApprovalPolicy.validAssignment(assigned,"a","electrical"),"released role available");
        String token="12345678-1234-1234-1234-123456789abc";
        expect(PeerApprovalPolicy.configurationAckMatches(token,token),"exact acknowledgement");
        expect(!PeerApprovalPolicy.configurationAckMatches(token,""),"no confirmation");
        expect(!PeerApprovalPolicy.configurationAckMatches(token,token+"x"),"wrong acknowledgement");
        expect(!PeerApprovalPolicy.configurationAckMatches("x","x"),"not a setup token");
        System.out.println("Setup assignments and confirmation: "+n+" assertions passed");
    }
}

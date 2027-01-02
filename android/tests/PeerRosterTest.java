package org.team6344.pitcommand;
import java.util.*;
public final class PeerRosterTest {
    static int assertions;
    static void check(boolean condition){if(!condition)throw new AssertionError("assertion "+assertions);assertions++;}
    public static void main(String[] args){
        Set<String> roster=new HashSet<>(Arrays.asList("a","b","c"));
        Set<String> next=PeerApprovalPolicy.change(roster,"b",false,false);
        check(next.equals(new HashSet<>(Arrays.asList("a","c"))));check(roster.size()==3);
        check(!PeerApprovalPolicy.allows(next,"b",true));check(PeerApprovalPolicy.allows(next,"a",true));
        check(!PeerApprovalPolicy.allows(next,"a",false));check(PeerApprovalPolicy.change(next,"d",true,false)==null);
        next=PeerApprovalPolicy.change(next,"b",true,true);check(next.equals(roster));
        check(PeerApprovalPolicy.change(next,"d",true,true)==null);
        check(PeerApprovalPolicy.change(next,"a",true,true).equals(next));
        check(PeerApprovalPolicy.change(Collections.singleton("a"),"a",false,false).isEmpty());
        check(PeerIdentity.name("  Pit\ncrew  ").equals("Pitcrew"));
        check(PeerIdentity.name("abc\u202edef").equals("abcdef"));
        check(PeerIdentity.name(String.join("",Collections.nCopies(45,"x"))).length()==40);
        check(PeerIdentity.id("AB12").equals("AB12"));check(PeerIdentity.id("ab12").isEmpty());
        check(PeerIdentity.role("electrical").equals("Electrical"));check(PeerIdentity.role("controls").equals("Programming"));check(PeerIdentity.role("drive").equals("Drive Team"));check(PeerIdentity.role("bogus").isEmpty());
        check(PeerIdentity.display("Bluetooth label","Bench","AB12","mechanical",true).equals("Bench #AB12 · Mechanical"));
        check(PeerIdentity.display("Bluetooth label","","","",false).equals("Bluetooth label · Role unknown"));
        check(PeerIdentity.display("Bluetooth label","Bench","AB12","mechanical",false).endsWith("(last reported)"));
        System.out.println("Peer roster: "+assertions+" assertions");
    }
}

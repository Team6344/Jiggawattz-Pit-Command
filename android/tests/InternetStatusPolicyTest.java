// SPDX-License-Identifier: GPL-3.0-only
package org.team6344.pitcommand;
public class InternetStatusPolicyTest {
    static void check(boolean k,boolean a,boolean i,boolean v,String expected){
       if(!expected.equals(InternetStatusPolicy.state(k,a,i,v)))throw new AssertionError(expected);
    }
    public static void main(String[] args){
        check(true,false,false,false,"offline");
        check(true,true,true,false,"unvalidated");
        check(true,true,false,true,"unvalidated");
        check(true,true,true,true,"online");
        check(false,true,true,true,"unknown");
        System.out.println("5 internet validation policy assertions passed");
    }
}

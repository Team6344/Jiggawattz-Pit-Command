/* SPDX-License-Identifier: GPL-3.0-only. */
package org.team6344.pitcommand;
public final class ApplicationResetPolicyTest {
 static int tests=0;
 static void check(boolean v){tests++;if(!v)throw new AssertionError("Reset policy failed");}
 public static void main(String[] args){
  for(int i=0;i<16;i++){boolean f=(i&1)!=0,s=(i&2)!=0,b=(i&4)!=0,r=(i&8)!=0;check(ApplicationResetPolicy.allowed(f,s,b,r,"RESET")== (f&&s&&b&&!r));}
  for(String bad:new String[]{null,"","reset"," RESET","RESET ","role-reset"})check(!ApplicationResetPolicy.allowed(true,true,true,false,bad));
  StringBuilder order=new StringBuilder();check(ApplicationResetPolicy.request(()->order.append("stop"),()->{order.append("clear");return true;}));check(order.toString().equals("stopclear"));
  check(!ApplicationResetPolicy.request(()->{},()->false));
  boolean[] clear={false};try{ApplicationResetPolicy.request(()->{throw new IllegalStateException();},()->{clear[0]=true;return true;});throw new AssertionError();}catch(IllegalStateException expected){check(!clear[0]);}
  check(IdleDimming.DEFAULT_ENABLED);check(IdleDimming.DEFAULT_DELAY==60);check(IdleDimming.DEFAULT_DROP==80);check(IdleDimming.delayMillis(IdleDimming.DEFAULT_DELAY)==60000);check(Math.abs(IdleDimming.reducedBrightness(1f,255,IdleDimming.DEFAULT_DROP)-.2f)<.00001f);
  System.out.println("Application reset and idle defaults: "+tests+" assertions passed (fake clear request, no real device data erased)");
 }
}

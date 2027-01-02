/* SPDX-License-Identifier: GPL-3.0-only */
package org.team6344.pitcommand;

final class PeerIdentity {
    private PeerIdentity(){}
    static String name(String value){
        if(value==null)return "";
        StringBuilder result=new StringBuilder();
        for(int i=0;i<value.length()&&result.length()<40;i++){
            char c=value.charAt(i);
            if(!Character.isISOControl(c)&&!Character.isSurrogate(c)&&Character.getType(c)!=Character.FORMAT)result.append(c);
        }
        return result.toString().trim();
    }
    static String id(String value){return value!=null&&value.matches("[A-Z0-9]{4}")?value:"";}
    static String role(String value){
        if(value==null)return "";
        switch(value){case "all":return "Admin";case "mechanical":return "Mechanical";case "electrical":return "Electrical";case "controls":return "Programming";case "drive":return "Drive Team";default:return "";}
    }
    static String display(String fallback,String name,String id,String role,boolean connected){
        String result=(name(name).isEmpty()?fallback:name(name))+(id(id).isEmpty()?"":" #"+id(id));
        return result+" · "+(role(role).isEmpty()?"Role unknown":role(role)+(connected?"":" (last reported)"));
    }
}

// SPDX-License-Identifier: GPL-3.0-only
package org.team6344.pitcommand;

import android.app.Activity;
import android.content.Context;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;

// Observe Android's default network; no extra network requests, no credentials.
final class InternetMonitor {
    private final Activity activity;
    private final ConnectivityManager manager;
    private final Runnable change;
    private boolean registered;
    private final ConnectivityManager.NetworkCallback callback=new ConnectivityManager.NetworkCallback(){
        @Override public void onAvailable(Network n){notifyChange();}
        @Override public void onLost(Network n){notifyChange();}
        @Override public void onCapabilitiesChanged(Network n,NetworkCapabilities c){notifyChange();}
    };
    InternetMonitor(Activity activity,Runnable change){
        this.activity=activity;this.change=change;
        this.manager=(ConnectivityManager)activity.getSystemService(Context.CONNECTIVITY_SERVICE);
    }
    private void notifyChange(){activity.runOnUiThread(()->{if(registered)change.run();});}
    void start(){if(registered||manager==null)return;try{manager.registerDefaultNetworkCallback(callback);registered=true;}catch(RuntimeException ignored){}}
    void stop(){if(!registered)return;registered=false;try{manager.unregisterNetworkCallback(callback);}catch(RuntimeException ignored){}}
    String state(){
        if(manager==null)return "unknown";
        try {
            Network n=manager.getActiveNetwork();
            if(n==null)return InternetStatusPolicy.state(true,false,false,false);
            NetworkCapabilities c=manager.getNetworkCapabilities(n);
            if(c==null)return InternetStatusPolicy.state(false,true,false,false);
            return InternetStatusPolicy.state(true,true,c.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET),c.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED));
        }catch(RuntimeException ex){return "unknown";}
    }
}

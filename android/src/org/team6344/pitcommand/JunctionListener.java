/* SPDX-License-Identifier: GPL-3.0-only. Team 6344. */
package org.team6344.pitcommand;

import java.io.Closeable;
import java.io.IOException;
import java.util.function.IntToLongFunction;
import java.util.concurrent.TimeUnit;

/** Owns only the listening socket, not the already authenticated peer sockets.
 * One worker until stopped. Retrying a dead listener never stops healthy peers.
 * No Android dependency: fault injection uses the same recovery loop. */
final class JunctionListener<T extends Closeable> implements Runnable {
    interface Acceptor<T> extends Closeable { T accept() throws Exception; }
    interface Driver<T> {
        Acceptor<T> open() throws Exception;
        void attempting();
        void listening();
        // On successful return, the driver owns/has closed this incoming socket.
        void accepted(T incoming) throws Exception;
        void peerFailure(T incoming, Exception error);
        void recovering(String stage, Exception error,long delay);
    }
    static final long HEALTHY_MS=30000;
    private static final long CLOCK_ORIGIN=System.nanoTime();
    static long retryDelay(int failures){return Math.min(15000,2000L << Math.min(3,Math.max(0,failures-1)));}
    static int nextFailures(int previous,long healthyDuration){return Math.min(4,(healthyDuration>=HEALTHY_MS?0:Math.max(0,previous))+1);}
    private final Driver<T> driver;
    private final IntToLongFunction delayPolicy;
    private final Object waitLock=new Object();
    private volatile boolean stopped;
    private volatile Acceptor<T> current;
    private volatile long retryUntil=-1;
    JunctionListener(Driver<T> driver){this(driver,JunctionListener::retryDelay);}
    JunctionListener(Driver<T> driver,IntToLongFunction delayPolicy){this.driver=driver;this.delayPolicy=delayPolicy;}
    private static long now(){return TimeUnit.NANOSECONDS.toMillis(System.nanoTime()-CLOCK_ORIGIN);}
    boolean listening(){return current!=null&&!stopped&&retryUntil<0;}
    boolean retrying(){return retryUntil>=0&&!stopped;}
    long retryRemaining(){return retrying()?Math.max(0,retryUntil-now()):0;}
    private static void closeQuietly(Closeable socket){if(socket!=null)try{socket.close();}catch(Exception ignored){}}
    void stop(){
        stopped=true;retryUntil=-1;
        synchronized(waitLock){waitLock.notifyAll();}
        closeQuietly(current); // aborts indefinite accept on Android
    }
    private void waitToRetry()throws InterruptedException{
        synchronized(waitLock){
            while(!stopped){
                long remaining=retryRemaining();
                if(remaining<=0)return;
                waitLock.wait(remaining);
            }
        }
    }
    @Override public void run(){
        int failures=0;
        try{
            while(!stopped){
                String stage="Open listener";long readyAt=-1;Exception failure=null;
                Acceptor<T> opened=null;
                try{
                    retryUntil=-1;
                    driver.attempting();
                    if(stopped)break;
                    opened=driver.open();current=opened;
                    // Stop may have happened while open was blocked.
                    if(stopped)break;
                    readyAt=now();stage="Accept connection";driver.listening();
                    while(!stopped){
                        T incoming=opened.accept();
                        if(incoming==null)throw new IOException("No incoming socket");
                        if(stopped){closeQuietly(incoming);break;}
                        try{driver.accepted(incoming);}
                        catch(Exception peerError){
                            // A bad/unapproved incoming socket is not a broken listener.
                            closeQuietly(incoming);
                            if(!stopped)driver.peerFailure(incoming,peerError);
                        }
                    }
                }catch(Exception error){if(!stopped)failure=error;}
                finally{current=null;closeQuietly(opened);}
                if(stopped)break;
                if(failure!=null){
                    failures=nextFailures(failures,readyAt<0?0:now()-readyAt);
                    long delay=Math.max(1,delayPolicy.applyAsLong(failures));
                    retryUntil=now()+delay;
                    driver.recovering(stage,failure,delay);
                    waitToRetry();
                }
            }
        }catch(InterruptedException e){Thread.currentThread().interrupt();}
        finally{stop();}
    }
}

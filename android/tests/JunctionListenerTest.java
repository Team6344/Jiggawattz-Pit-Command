/* SPDX-License-Identifier: GPL-3.0-only. Team 6344. */
package org.team6344.pitcommand;
import java.io.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;

public final class JunctionListenerTest {
    static int checks;
    static void expect(boolean b,String label){checks++;if(!b)throw new AssertionError(label);}
    static final class Peer implements Closeable {
        volatile boolean closed;
        public void close()throws IOException{closed=true;}
    }
    static abstract class Driver implements JunctionListener.Driver<Peer> {
        public void attempting(){}
        public void listening(){}
        public void accepted(Peer incoming)throws Exception{}
        public void peerFailure(Peer incoming,Exception e){}
        public void recovering(String stage,Exception e,long delay){}
    }
    static JunctionListener.Acceptor<Peer> blocking(CountDownLatch accepting,CountDownLatch closed,AtomicInteger closes){
        return new JunctionListener.Acceptor<Peer>(){
            public Peer accept()throws Exception{accepting.countDown();closed.await();throw new IOException("closed by Stop");}
            public void close(){closes.incrementAndGet();closed.countDown();}
        };
    }
    static void join(Thread t)throws Exception{t.join(1000);expect(!t.isAlive(),"listener worker stops promptly");}
    public static void main(String[] args)throws Exception{
        expect(JunctionListener.retryDelay(1)==2000,"first recovery 2 sec");
        expect(JunctionListener.retryDelay(2)==4000,"second 4 sec");
        expect(JunctionListener.retryDelay(3)==8000,"third 8 sec");
        expect(JunctionListener.retryDelay(4)==15000&&JunctionListener.retryDelay(100)==15000,"15 sec hard cap");
        expect(JunctionListener.nextFailures(4,29999)==4,"brief bind success does not reset retry");
        expect(JunctionListener.nextFailures(4,30000)==1,"healthy listener resets backoff");
        final Peer healthy=new Peer(),bad=new Peer(),rejoined=new Peer();
        final AtomicInteger opens=new AtomicInteger(),ready=new AtomicInteger(),peerFailures=new AtomicInteger(),attempts=new AtomicInteger();
        final List<String> stages=Collections.synchronizedList(new ArrayList<>());
        final List<Long> delays=Collections.synchronizedList(new ArrayList<>());
        final CountDownLatch acceptsAfterRecovery=new CountDownLatch(1),lastClosed=new CountDownLatch(1);
        final AtomicInteger lastCloseCount=new AtomicInteger(),badListenerCloses=new AtomicInteger();
        JunctionListener<Peer> loop=new JunctionListener<>(new Driver(){
            public JunctionListener.Acceptor<Peer> open()throws Exception{
                int attempt=opens.incrementAndGet();
                if(attempt==1)throw new IOException("Bluetooth off");
                if(attempt==2)return new JunctionListener.Acceptor<Peer>(){
                    int n;
                    public Peer accept()throws Exception{
                        switch(n++){case 0:return healthy;case 1:return bad;default:throw new IOException("read failed, socket might closed or timeout, read ret: -1");}
                    }
                    public void close(){badListenerCloses.incrementAndGet();}
                };
                return new JunctionListener.Acceptor<Peer>(){
                    boolean first=true;
                    public Peer accept()throws Exception{
                        if(first){first=false;return rejoined;}
                        lastClosed.await();throw new IOException("Stop closed listener");
                    }
                    public void close(){lastCloseCount.incrementAndGet();lastClosed.countDown();}
                };
            }
            public void attempting(){attempts.incrementAndGet();}
            public void listening(){ready.incrementAndGet();}
            public void accepted(Peer incoming)throws Exception{
                if(incoming==bad)throw new IOException("Unapproved peer failed to close");
                if(incoming==rejoined)acceptsAfterRecovery.countDown();
            }
            public void peerFailure(Peer incoming,Exception e){peerFailures.incrementAndGet();}
            public void recovering(String stage,Exception e,long delay){stages.add(stage+": "+e.getMessage());delays.add(delay);}
        },n->n*10L);
        Thread worker=new Thread(loop);worker.start();
        try{
            expect(acceptsAfterRecovery.await(3,TimeUnit.SECONDS),"listener reopens and accepts new Conduit after failures");
            expect(opens.get()==3&&attempts.get()==3&&ready.get()==2,"accurate attempts/readiness");
            expect(bad.closed&&peerFailures.get()==1,"bad accepted peer isolated and closed");
            expect(!healthy.closed&&!rejoined.closed,"healthy peers not closed by listener recovery");
            expect(badListenerCloses.get()==1,"failed listener closed before rebind");
            expect(stages.size()==2&&stages.get(0).startsWith("Open listener:")&&stages.get(1).contains("Accept connection:")&&stages.get(1).endsWith("read ret: -1"),"distinct stages and raw error retained");
            expect(delays.equals(Arrays.asList(10L,20L)),"nonzero progressing injected retry delays");
            expect(loop.listening()&&!loop.retrying(),"ready after successful recovery");
        }finally{loop.stop();join(worker);}
        expect(lastCloseCount.get()>=1,"manual stop closes blocking listener");
        expect(stages.size()==2&&opens.get()==3,"explicit stop neither errors nor restarts");
        expect(!loop.listening()&&!loop.retrying(),"stopped state");
        // Real policy delay: stop while waiting must not wait two seconds or reopen.
        CountDownLatch waiting=new CountDownLatch(1);AtomicInteger waitOpens=new AtomicInteger();
        JunctionListener<Peer> waitingLoop=new JunctionListener<>(new Driver(){
            public JunctionListener.Acceptor<Peer> open()throws Exception{waitOpens.incrementAndGet();throw new SecurityException("permission revoked");}
            public void recovering(String stage,Exception e,long delay){waiting.countDown();}
        });
        Thread stoppedDuringBackoff=new Thread(waitingLoop);stoppedDuringBackoff.start();
        try{
            expect(waiting.await(1,TimeUnit.SECONDS),"permission error backs off");
            expect(waitingLoop.retrying()&&waitingLoop.retryRemaining()>0,"visible recovery countdown");
        }finally{waitingLoop.stop();join(stoppedDuringBackoff);}
        expect(waitOpens.get()==1,"pause/stop cancels retry with no new open");
        // Stop while Android open blocks; even if open completes afterward, never accept.
        CountDownLatch opening=new CountDownLatch(1),finishOpen=new CountDownLatch(1),wouldAccept=new CountDownLatch(1),discarded=new CountDownLatch(1);
        AtomicInteger lateCloses=new AtomicInteger();
        JunctionListener<Peer> late=new JunctionListener<>(new Driver(){
            public JunctionListener.Acceptor<Peer> open()throws Exception{opening.countDown();finishOpen.await();return blocking(wouldAccept,discarded,lateCloses);}
        });
        Thread t=new Thread(late);t.start();
        try{expect(opening.await(1,TimeUnit.SECONDS),"blocked open started");late.stop();}
        finally{finishOpen.countDown();join(t);}
        expect(discarded.getCount()==0&&lateCloses.get()>=1,"late server is closed");
        expect(wouldAccept.getCount()==1,"late server never accepts after stop");
        System.out.println("Junction listener recovery: "+checks+" assertions passed");
    }
}

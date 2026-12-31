/* SPDX-License-Identifier: GPL-3.0-only. Team 6344. */
package org.team6344.pitcommand;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * One reader and serialized frame writes on one persistent RFCOMM stream.
 * Control messages are consumed by the reader; transaction frames stay in
 * order in a bounded queue. A local wake sentinel never crosses the wire.
 */
final class PersistentWire implements Closeable {
    interface Control { boolean handle(String raw) throws Exception; }
    interface Meter { void frame(boolean tx,String raw,long bytes); }
    private static final int MAX_FRAME=2*1024*1024;
    private static final String WAKE="";
    private final DataInputStream in;
    private final DataOutputStream out;
    private final Closeable transport;
    private final Control control;
    private final Meter meter;
    private final BlockingQueue<String> queue=new ArrayBlockingQueue<>(16);
    private volatile boolean closed=false;
    private final AtomicBoolean wakeQueued=new AtomicBoolean();
    private volatile String reason="Connection closed";
    private volatile long lastInbound=System.nanoTime();
    PersistentWire(InputStream input,OutputStream output,Closeable transport,Control control){
        this(input,output,transport,control,(tx,raw,bytes)->{});
    }
    PersistentWire(InputStream input,OutputStream output,Closeable transport,Control control,Meter meter){
        this.in=new DataInputStream(new BufferedInputStream(input));
        this.out=new DataOutputStream(new BufferedOutputStream(output));
        this.transport=transport;this.control=control;this.meter=meter;
    }
    void start(){Thread t=new Thread(this::readLoop,"pit-persistent-reader");t.setDaemon(true);t.start();}
    void send(String frame)throws IOException{
        byte[] bytes=frame.getBytes(StandardCharsets.UTF_8);
        if(bytes.length<2||bytes.length>MAX_FRAME)throw new IOException("Invalid sync frame size");
        synchronized(out){
            if(closed)throw new IOException(reason);
            out.writeInt(bytes.length);out.write(bytes);out.flush();
            meter.frame(true,frame,bytes.length+4L);
        }
    }
    private void readLoop(){
        try{
            while(!closed){
                int n=in.readInt();
                if(n<2||n>MAX_FRAME)throw new IOException("Rejected invalid sync frame");
                byte[] bytes=new byte[n];in.readFully(bytes);
                lastInbound=System.nanoTime();
                String frame=new String(bytes,StandardCharsets.UTF_8);
                meter.frame(false,frame,n+4L);
                if(!control.handle(frame)&&!queue.offer(frame))throw new IOException("Sync frame queue full");
            }
        }catch(Exception e){
            if(!closed)reason=e.getMessage()==null?"Connection interrupted":e.getMessage();
        }finally{close();}
    }
    void wake(){if(!closed&&wakeQueued.compareAndSet(false,true)&&!queue.offer(WAKE))wakeQueued.set(false);}
    // null = idle timeout; empty = in-process wake; any nonempty string is
    // a real transaction frame. Closing unblocks idle workers promptly.
    String next(long timeoutMs)throws Exception{
        String frame=queue.poll(timeoutMs,TimeUnit.MILLISECONDS);
        if(WAKE.equals(frame))wakeQueued.set(false);
        if(closed)throw new IOException(reason);
        return frame;
    }
    String receive(long timeoutMs)throws Exception{
        final long until=System.nanoTime()+TimeUnit.MILLISECONDS.toNanos(timeoutMs);
        while(!closed){
            long remaining=TimeUnit.NANOSECONDS.toMillis(until-System.nanoTime());
            if(remaining<=0)throw new IOException("Bluetooth response timed out");
            String frame=next(Math.min(remaining,1000));
            if(frame!=null&&!frame.isEmpty())return frame;
        }
        throw new IOException(reason);
    }
    long idleMs(){return TimeUnit.NANOSECONDS.toMillis(System.nanoTime()-lastInbound);}
    boolean isClosed(){return closed;}
    String failureReason(){return reason;}
    @Override public void close(){
        if(closed)return;closed=true;
        queue.clear();queue.offer(WAKE);
        try{transport.close();}catch(IOException ignored){}
    }
}

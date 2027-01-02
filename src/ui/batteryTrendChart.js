// SPDX-License-Identifier: GPL-3.0-only. Yale Jiggawattz / Team 6344.
// A bounded, offline, real-time-axis SVG; no invented values or external assets.
const NS="http://www.w3.org/2000/svg";
function svg(tag,attrs={},value){const e=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));if(value!==undefined)e.textContent=value;return e;}
export function trendPoints(tests,key){
 return tests.filter(t=>t.reference&&typeof t[key]==="number"&&Number.isFinite(t[key])&&Number.isFinite(Date.parse(t.at)))
  .map(t=>({value:t[key],at:Date.parse(t.at),result:t.result})).sort((a,b)=>a.at-b.at);
}
export function batteryTrendChart(tests,key,label,description,color){
 const out=document.createElement("section");out.className="health-chart";
 const title=document.createElement("h4");title.textContent=label;out.append(title);
 const p=document.createElement("p");p.className="health-help";p.textContent=description;out.append(p);
 const data=trendPoints(tests,key);
 if(!data.length){const msg=document.createElement("p");msg.className="desk-message";msg.textContent="No comparable readings recorded yet.";out.append(msg);return out;}
 const W=340,H=174,left=48,right=12,top=12,bottom=H-38;
 const min=Math.min(...data.map(t=>t.value)),max=Math.max(...data.map(t=>t.value)),pad=Math.max((max-min)*.12,key==="resistanceMohm"?0.5:0.1);
 const lo=Math.max(0,min-pad),hi=max+pad;
 const start=data[0].at,end=data.at(-1).at;
 const x=t=>start===end?left+(W-left-right)/2:left+(t.at-start)/(end-start)*(W-left-right);
 const y=t=>bottom-(t.value-lo)/(hi-lo)*(bottom-top);
 const num=v=>Number(v.toFixed(3)).toString();
 const date=t=>new Date(t).toLocaleDateString(undefined,{month:"short",day:"numeric",year:"2-digit"});
 const graph=svg("svg",{viewBox:"0 0 "+W+" "+H,role:"img","aria-label":label+" over time, first "+num(data[0].value)+", latest "+num(data.at(-1).value)+", "+data.length+" readings"});
 const desc=svg("desc",{},description+" Time is horizontal; measured value vertical. Exact readings are in test history.");graph.append(desc);
 for(let i=0;i<=2;i++){const v=lo+(hi-lo)*i/2,yy=y({value:v});graph.append(svg("line",{x1:left,x2:W-right,y1:yy,y2:yy,stroke:"#52617f","stroke-dasharray":"3 4"}),svg("text",{x:left-5,y:yy+4,"text-anchor":"end",fill:"#cfd7e8","font-size":10},num(v)));}
 graph.append(svg("line",{x1:left,x2:W-right,y1:bottom,y2:bottom,stroke:"#9ba9bf"}),svg("line",{x1:left,x2:left,y1:top,y2:bottom,stroke:"#9ba9bf"}));
 if(data.length>1)graph.append(svg("polyline",{points:data.map(t=>x(t).toFixed(2)+","+y(t).toFixed(2)).join(" "),fill:"none",stroke:color,"stroke-width":2,"stroke-linejoin":"round","stroke-linecap":"round"}));
 for(const t of data){const point=svg("circle",{cx:x(t),cy:y(t),r:3.2,fill:t.result==="Bad"?"#ff9b9b":color,stroke:"#131b2f","stroke-width":.7});point.append(svg("title",{},new Date(t.at).toLocaleString()+" · "+num(t.value)+" · "+t.result));graph.append(point);}
 graph.append(svg("text",{x:left,y:bottom+16,fill:"#cfd7e8","font-size":10},date(start)),svg("text",{x:W-right,y:bottom+16,"text-anchor":"end",fill:"#cfd7e8","font-size":10},date(end)),svg("text",{x:(left+W-right)/2,y:H-3,"text-anchor":"middle",fill:"#cfd7e8","font-size":10},"Test date"));
 out.append(graph);const stats=document.createElement("p");stats.className="health-help";stats.textContent=data.length===1?num(data[0].value)+" · First reading; more tests show the trend.":num(data[0].value)+" → "+num(data.at(-1).value)+" · "+data.length+" readings";out.append(stats);return out;
}

// Match readings use the order of stored actual assignments, not a test date axis.
// A missing ending reading stays a gap and is never shown as zero.
export function matchVoltageChart(readings){
 const out=document.createElement("section");out.className="health-chart health-match-chart";
 const title=document.createElement("h4");title.textContent="Match: starting & ending voltage (V)";out.append(title);
 const p=document.createElement("p");p.className="health-help";p.textContent="Actual measurements from retained match records. Ending voltage appears once Electrical records the return. Match workloads vary; compare with Beak trends.";out.append(p);
 const data=readings.filter(r=>Number.isFinite(r.start));
 if(!data.length){const msg=document.createElement("p");msg.className="desk-message";msg.textContent="No recorded starting voltages yet.";out.append(msg);return out;}
 const colors={start:"#89d6ff",end:"#ffbb75"};
 const legend=document.createElement("div");legend.className="health-chart-legend";
 for(const [key,label] of [["start","Starting voltage"],["end","Ending voltage"]]){
  const span=document.createElement("span");span.style.color=colors[key];span.textContent=(key==="start"?"● ":"◆ ")+label;legend.append(span);
 }
 out.append(legend);
 const values=data.flatMap(r=>[r.start,r.end].filter(Number.isFinite));
 const min=Math.min(...values),max=Math.max(...values),pad=Math.max((max-min)*.12,.1),lo=Math.max(0,min-pad),hi=max+pad;
 const W=340,H=174,left=42,right=14,top=12,bottom=H-38;
 const x=i=>data.length===1?(left+W-right)/2:left+i/(data.length-1)*(W-left-right);
 const y=v=>bottom-(v-lo)/(hi-lo)*(bottom-top),num=v=>Number(v.toFixed(3)).toString();
 const complete=data.filter(r=>Number.isFinite(r.end)).length;
 const graph=svg("svg",{viewBox:"0 0 "+W+" "+H,role:"img","aria-label":"Match starting and ending voltage, "+data.length+" measured starts, "+complete+" measured ends"});
 graph.append(svg("desc",{},"Horizontal axis is recorded match use order, vertical axis is volts. Blue circles show start; orange diamonds show end. Missing endings are gaps. Exact readings are shown in match history."));
 for(let i=0;i<=2;i++){const v=lo+(hi-lo)*i/2,yy=y(v);graph.append(svg("line",{x1:left,x2:W-right,y1:yy,y2:yy,stroke:"#52617f","stroke-dasharray":"3 4"}),svg("text",{x:left-5,y:yy+4,"text-anchor":"end",fill:"#cfd7e8","font-size":10},num(v)));}
 graph.append(svg("line",{x1:left,x2:W-right,y1:bottom,y2:bottom,stroke:"#9ba9bf"}),svg("line",{x1:left,x2:left,y1:top,y2:bottom,stroke:"#9ba9bf"}));
 for(const [key,label] of [["start","Starting"],["end","Ending"]]){
  let segment=[];
  const flush=()=>{if(segment.length>1)graph.append(svg("polyline",{points:segment.join(" "),fill:"none",stroke:colors[key],"stroke-width":2,"stroke-linejoin":"round"}));segment=[];};
  for(const [i,r] of data.entries()){if(!Number.isFinite(r[key])){flush();continue;}segment.push(x(i).toFixed(2)+","+y(r[key]).toFixed(2));}flush();
  for(const [i,r] of data.entries()){
   if(!Number.isFinite(r[key]))continue;
   const xx=x(i),yy=y(r[key]),attrs={fill:colors[key],stroke:"#131b2f","stroke-width":.8,"data-series":key};
   const point=key==="start"?svg("circle",{...attrs,cx:xx,cy:yy,r:3.4}):svg("polygon",{...attrs,points:[ [xx,yy-4],[xx+4,yy],[xx,yy+4],[xx-4,yy] ].map(p=>p.join(",")).join(" ")});
   point.append(svg("title",{},r.matchLabel+" · "+label+" "+num(r[key])+" V"));graph.append(point);
  }
 }
 // Limit labels on small screens; the full match history is always available.
 const labels=[...new Set([0,...(data.length>2?[Math.floor((data.length-1)/2)]:[]),data.length-1])];
 for(const i of labels){
  const raw=data[i].matchLabel||"Match "+(i+1),label=raw.length>13?raw.slice(0,12)+"…":raw;
  graph.append(svg("text",{x:x(i),y:bottom+16,"text-anchor":data.length===1?"middle":i===0?"start":i===data.length-1?"end":"middle",fill:"#cfd7e8","font-size":10},label));
 }
 graph.append(svg("text",{x:(left+W-right)/2,y:H-3,"text-anchor":"middle",fill:"#cfd7e8","font-size":10},"Recorded match order"));
 out.append(graph);const stats=document.createElement("p");stats.className="health-help";stats.textContent=data.length+" starts · "+complete+" ends"+(complete<data.length?" · "+(data.length-complete)+" pending":"");
 out.append(stats);return out;
}

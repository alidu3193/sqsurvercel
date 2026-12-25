/* Horizon V24 dashboard presentation.
   All aggregates and chart series originate in the existing board() renderer.
   No business state, permissions, API or database access. */
(() => {
    'use strict';
    const active=()=>document.documentElement.dataset.design==='horizon';
    const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    const number=value=>Number.isFinite(Number(value))?Number(value):0;
    const fmt=value=>number(value).toLocaleString('fr-FR');
    const percent=value=>esc(value);
    const visualRatio=(n,d)=>d>0?Math.max(0,Math.min(100,100*n/d)):0;
    const chartInfo={
        c1:{title:'Pareto des défauts',description:'Quantités non conformes, cumul et seuil de 80 %',symbol:'▥'},
        c2:{title:'Pièces entrantes par opération',description:'Volume traité par opération',symbol:'▤'},
        c3:{title:'Répartition des pièces',description:'Volumes par état de qualité',symbol:'◉'},
        c4:{title:'Top 5 des références à cafuter',description:'Références les plus concernées, par quantité',symbol:'▥'},
        c5:{title:'Répartition par unité',description:'Pièces entrantes par unité',symbol:'▦'}
    };
    function metric(cls,icon,label,value,note,rate){
        return '<article class="hzd-metric '+cls+'"><div class="hzd-metric-head"><span class="hzd-metric-icon" aria-hidden="true">'+icon+'</span><span>'+esc(label)+'</span></div><strong>'+fmt(value)+'</strong><div class="hzd-metric-footer">'+(rate==null?'':'<span class="hzd-metric-rate">'+percent(rate)+'</span>')+'<span>'+esc(note)+'</span></div></article>';
    }
    function insight(label,value){return '<div class="hzd-insight"><span>'+esc(label)+'</span><strong>'+fmt(value)+'</strong></div>';}
    function card(id){
        const info=chartInfo[id];
        return '<article class="hzd-chart" data-hzd-id="'+id+'" aria-labelledby="hzd-title-'+id+'"><div class="hzd-chart-head"><span class="hzd-chart-symbol" aria-hidden="true">'+info.symbol+'</span><div><h3 id="hzd-title-'+id+'">'+esc(info.title)+'</h3><p>'+esc(info.description)+'</p></div></div><div class="hzd-plot"><canvas id="'+id+'" role="img" aria-label="'+esc(info.title)+'"></canvas><div class="hzd-fallback" hidden></div></div><div class="hzd-chart-legend" hidden></div><p class="hzd-chart-note" hidden></p><details class="hzd-values"><summary>Valeurs détaillées</summary><div class="hzd-detail-list"></div></details></article>';
    }
    function render(s){
        const ratio=number(s.total)?Math.round(number(s.conforming)/number(s.total)*100):0;
        const gauge=visualRatio(number(s.conforming),number(s.total));
        const chartIds=['c1','c3','c2','c4'].concat(s.hasUnit?['c5']:[]);
        return '<section class="hzd-dashboard" aria-label="Dashboard mensuel"><p class="hzd-source">Sources : '+esc(s.sources)+'</p>'+
            '<details class="hzd-filter-box" '+(s.mobile?'':'open')+'><summary><span>Filtres</span><span class="hzd-filter-hint">Période, source, unité, opération, commentaire</span></summary><div class="hzd-filter-fields">'+s.filterMarkup+'<button type="button" onclick="FM={};render()">Réinitialiser les filtres</button></div></details>'+
            '<section class="hzd-performance" aria-label="Indicateurs de performance"><article class="hzd-rate"><h2>Performance globale</h2><div class="hzd-rate-body"><div class="hzd-gauge" style="--hzd-gauge:'+gauge.toFixed(3)+'%" role="img" aria-label="Taux conforme : '+esc(s.conformRate)+'"><div class="hzd-gauge-inner"><strong>'+fmt(ratio)+' %</strong><small>Conformes</small></div></div><div class="hzd-rate-values"><strong>'+fmt(s.conforming)+'</strong><span>pièces conformes sur '+fmt(s.total)+' entrantes</span><span class="hzd-rate-exact">'+percent(s.conformRate)+' de conformité</span></div></div></article>'+
            '<div class="hzd-tiles">'+
            metric('hzd-entries','↘','Pièces entrantes',s.total,'Volume total',null)+
            metric('hzd-retouch','↻','Retouché',s.retouched,'Taux de retouche',s.retouchRate)+
            metric('hzd-pending','◷','À retoucher (rebut)',s.pending,'Sur les entrantes',s.pendingRate)+
            metric('hzd-scrap','×','À cafuter',s.scrap,'Taux à cafuter',s.scrapRate)+
            '</div></section>'+
            '<section class="hzd-insights" aria-label="Indicateurs complémentaires">'+insight('Lignes analysées',s.lines)+insight('Références distinctes',s.distinctReferences)+insight('Types de défauts recensés',s.defectTypes)+insight('Références à cafuter',s.scrapReferences)+'</section>'+
            '<section class="hzd-chart-section"><h2>Analyse des résultats</h2><div class="hzd-chart-grid">'+chartIds.map(card).join('')+'</div></section></section>';
    }
    function palette(){
        const css=getComputedStyle(document.documentElement);
        const get=(name,fallback)=>css.getPropertyValue(name).trim()||fallback;
        return {text:get('--tx','#24334a'),muted:get('--mut','#5b6c80'),line:get('--line','#dbe3ed'),surface:get('--surf','#ffffff'),
            blue:get('--hz-blue','#527ca5'),green:get('--hz-green','#39876f'),amber:get('--hz-amber','#c8954d'),orange:get('--hz-orange','#bc8051'),red:get('--hz-red','#bf6570'),
            violet:get('--hz-violet','#8b80ad'),teal:get('--hz-teal','#488d91'),ink:get('--hz-blue-ink','#315b82')};
    }
    const short=(value,max)=>{const text=String(value??'');return text.length>max?text.slice(0,Math.max(1,max-1))+'…':text;};
    const unit=(id,dataset)=>id==='c1'&&dataset.yAxisID==='y1'?' %':'';
    function styleSeries(id,data,p){
        const categorical=[p.blue,p.teal,p.violet,p.green,p.amber,p.orange];
        return data.datasets.map((d,i)=>{
            const common={...d}; // data arrays are reused unchanged.
            if(id==='c3')return {...common,backgroundColor:[p.green,p.amber,p.orange,p.red],borderColor:p.surface,borderWidth:2,borderRadius:4,spacing:2,hoverOffset:5};
            if(id==='c1'&&d.type==='line')return {...common,borderColor:i===1?p.teal:p.red,backgroundColor:i===1?p.teal:p.red,borderWidth:i===1?2.6:1.5,pointRadius:i===1?3:0,pointHoverRadius:i===1?5:0,tension:i===1?.27:0};
            const color=id==='c4'?p.red:id==='c1'?p.blue:id==='c5'?p.teal:p.blue;
            return {...common,backgroundColor:id==='c2'||id==='c5'?data.labels.map((_,j)=>categorical[j%categorical.length]):color,borderColor:'transparent',borderWidth:0,borderRadius:5,borderSkipped:false,barPercentage:.83,categoryPercentage:.78,maxBarThickness:id==='c1'?36:28};
        });
    }
    function centerPlugin(p,data){
        return {id:'hzdConformingCenter',afterDraw(chart){
            if(!chart.chartArea)return;
            const {left,right,top,bottom}=chart.chartArea,ctx=chart.ctx,x=(left+right)/2,y=(top+bottom)/2;
            if(!Number.isFinite(x)||!Number.isFinite(y))return;
            const value=fmt(data.datasets[0]?.data[0]??0),size=Math.min(28,Math.max(15,(right-left)*.13),Math.max(13,130/Math.max(1,value.length)));
            ctx.save();ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=p.text;ctx.font='700 '+size+'px Inter, system-ui, sans-serif';ctx.fillText(value,x,y-7);ctx.fillStyle=p.muted;ctx.font='500 11px Inter, system-ui, sans-serif';ctx.fillText('Conformes',x,y+16);ctx.restore();
        }};
    }
    function chartConfig(id,type,title,data,options={}){
        id=id.replace(/^#/,'');
        const p=palette(),mobile=typeof matchMedia==='function'&&matchMedia('(max-width:760px)').matches;
        const styled={...data,datasets:styleSeries(id,data,p)};
        const horizontal=id==='c2'||id==='c4'||id==='c5';
        const cat={grid:{display:false},border:{display:false},ticks:{color:p.muted,font:{size:mobile?10:11,weight:'500'},autoSkip:id==='c1',maxTicksLimit:mobile?6:12,maxRotation:horizontal?0:35,minRotation:0,callback:function(value){return short(this.getLabelForValue(value),horizontal?(mobile?19:31):(mobile?14:22));}}};
        const linear={beginAtZero:true,border:{display:false},grid:{color:p.line,drawTicks:false},ticks:{color:p.muted,font:{size:10},maxTicksLimit:6,callback:value=>fmt(value)}};
        let scales;
        if(id==='c1')scales={x:cat,y:linear,y1:{...options.scales?.y1,position:'right',min:0,max:100,border:{display:false},grid:{drawOnChartArea:false,drawTicks:false},ticks:{...(options.scales?.y1?.ticks||{}),color:p.muted,font:{size:10},stepSize:25,callback:v=>v+' %'}}};
        else if(horizontal)scales={x:linear,y:cat};
        const reduced=document.documentElement.dataset.hzMotion==='reduced'||(typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches);
        const settings={...options,responsive:true,maintainAspectRatio:false,
            animation:reduced?false:{duration:300,easing:'easeOutQuart'},
            layout:{padding:{top:3,right:8,bottom:3,left:4}},
            interaction:{mode:'nearest',intersect:id==='c3'},
            plugins:{...(options.plugins||{}),title:{display:false},legend:{display:false},tooltip:{
                enabled:true,backgroundColor:p.text,titleColor:p.surface,bodyColor:p.surface,padding:11,cornerRadius:8,displayColors:true,boxPadding:3,
                callbacks:{title:items=>String(items[0]?.label??''),label:context=>{
                    const label=context.dataset.label||context.label||'Valeur';
                    return label+' : '+fmt(context.raw)+unit(id,context.dataset);
                }}
            }}
        };
        if(horizontal)settings.indexAxis='y';
        if(scales)settings.scales=scales;
        if(id==='c3'){settings.cutout='72%';settings.radius='97%';}
        return {type,data:styled,options:settings,plugins:id==='c3'?[centerPlugin(p,data)]:[]};
    }
    function legendItem(color,label,value,cls=''){
        return '<span class="hzd-legend-item '+cls+'"><i style="--series-color:'+esc(color)+'" aria-hidden="true"></i><span class="hzd-legend-label">'+esc(label)+(value==null?'':'<strong>'+fmt(value)+'</strong>')+'</span></span>';
    }
    function chartElements(id){
        const node=document.getElementById(id);if(!node)return null;
        const host=node.closest('.hzd-chart');if(!host)return null;
        return {node,host,legend:host.querySelector('.hzd-chart-legend'),details:host.querySelector('.hzd-detail-list'),fallback:host.querySelector('.hzd-fallback'),note:host.querySelector('.hzd-chart-note')};
    }
    function fillDetails(id,data,styled,els){
        const p=palette();
        els.details.innerHTML=data.labels.length?data.labels.map((label,i)=>{
            const values=data.datasets.map(d=>'<span>'+esc(d.label||'Quantité')+' : <b>'+fmt(d.data[i])+unit(id,d)+'</b></span>').join('');
            return '<div class="hzd-detail-row"><span>'+esc(label)+'</span><span class="hzd-detail-values">'+values+'</span></div>';
        }).join(''):'<p class="hzd-fallback-msg">Aucune donnée pour ces filtres.</p>';
        if(id==='c3'){
            els.legend.innerHTML=data.labels.map((label,i)=>legendItem(styled.datasets[0].backgroundColor[i]||p.muted,label,data.datasets[0].data[i])).join('');
            els.legend.hidden=false;
        }else if(id==='c1'){
            els.legend.innerHTML=legendItem(p.blue,'Quantité non conforme',null)+legendItem(p.teal,'% cumulé',null,'line')+legendItem(p.red,'Seuil 80 %',null,'dashed');
            els.legend.hidden=false;
        }else els.legend.hidden=true;
    }
    function message(els,text){els.node.hidden=true;els.fallback.hidden=false;els.fallback.innerHTML='<p class="hzd-fallback-msg">'+esc(text)+'</p>';}
    function offlineNote(els,text){els.note.hidden=false;els.note.textContent=text;}
    /* Local SVG/CSS preview if Chart.js could not load. The same series and raw
       values are used; detailed values remain accessible even in narrow views. */
    function fallbackChart(id,data,config,els){
        const p=palette(),isNarrow=typeof matchMedia==='function'&&matchMedia('(max-width:760px)').matches;
        const values=data.datasets[0]?.data||[];
        if(values.some(v=>number(v)<0)){message(els,'Certaines quantités sont négatives. Consultez les valeurs détaillées.');return;}
        els.node.hidden=true;els.fallback.hidden=false;
        if(id==='c3'){
            const total=values.reduce((a,b)=>a+number(b),0);
            if(!total){message(els,'Aucune pièce à représenter.');return;}
            let angle=0;
            const stops=values.map((value,i)=>{const start=angle;angle+=number(value)/total*100;return config.data.datasets[0].backgroundColor[i]+' '+start+'% '+angle+'%';});
            els.fallback.innerHTML='<div class="hzd-fallback-ring" style="--hzd-ring:conic-gradient('+esc(stops.join(','))+')"><div><strong>'+fmt(values[0])+'</strong><span>Conformes</span></div></div>';
            return;
        }
        const limit=id==='c1'?10:12,labels=data.labels.slice(0,limit),nums=values.slice(0,limit).map(number);
        const max=Math.max(1,...nums),nice=Math.ceil(max/Math.pow(10,Math.floor(Math.log10(max))))*Math.pow(10,Math.floor(Math.log10(max)));
        const w=isNarrow?350:640,h=260,body=[];
        const style='font-family="Inter,system-ui,sans-serif" font-size="'+(isNarrow?10:12)+'" fill="'+esc(p.muted)+'"';
        const line=(x1,y1,x2,y2,color=p.line,dash='')=>'<line x1="'+x1+'" y1="'+y1+'" x2="'+x2+'" y2="'+y2+'" stroke="'+esc(color)+'" stroke-width="1" '+(dash?'stroke-dasharray="'+dash+'"':'')+'/>';
        const label=(x,y,text,anchor='start',extra='')=>'<text x="'+x+'" y="'+y+'" '+style+' text-anchor="'+anchor+'" '+extra+'>'+esc(text)+'</text>';
        const rect=(x,y,width,height,color)=>'<rect x="'+x+'" y="'+y+'" width="'+Math.max(0,width)+'" height="'+Math.max(0,height)+'" rx="3" fill="'+esc(color)+'"/>';
        if(id==='c1'){
            const left=isNarrow?34:44,right=w-34,top=12,bottom=h-55,plotH=bottom-top,step=(right-left)/Math.max(1,labels.length);
            for(let i=0;i<=4;i++){const y=bottom-plotH*i/4;body.push(line(left,y,right,y),label(left-5,y+4,fmt(nice*i/4),'end'),label(right+5,y+4,(i*25)+'%'));}
            labels.forEach((l,i)=>{const x=left+step*(i+.5),bh=plotH*nums[i]/nice;body.push(rect(x-step*.29,bottom-bh,step*.58,bh,p.blue),label(x,bottom+14,short(l,Math.max(4,Math.floor(step/5.4))),'end','transform="rotate(-30 '+x+' '+(bottom+14)+')"'));});
            const path=(arr)=>labels.map((_,i)=>(i?'L':'M')+(left+step*(i+.5))+' '+(bottom-plotH*number(arr[i])/100)).join(' ');
            if(data.datasets[1])body.push('<path d="'+path(data.datasets[1].data)+'" fill="none" stroke="'+esc(p.teal)+'" stroke-width="2.5"/>');
            if(data.datasets[2])body.push('<path d="'+path(data.datasets[2].data)+'" fill="none" stroke="'+esc(p.red)+'" stroke-width="1.5" stroke-dasharray="6 4"/>');
        }else{
            const left=isNarrow?114:184,right=w-47,top=10,bottom=h-30,step=(bottom-top)/Math.max(1,labels.length);
            for(let i=0;i<=4;i++){const x=left+(right-left)*i/4;body.push(line(x,top,x,bottom),label(x,bottom+17,fmt(nice*i/4),'middle'));}
            labels.forEach((l,i)=>{const y=top+step*(i+.5),bw=(right-left)*nums[i]/nice,height=Math.min(24,step*.56),colors=config.data.datasets[0].backgroundColor,color=Array.isArray(colors)?colors[i]||p.blue:colors;body.push(label(left-8,y+4,short(l,isNarrow?17:28),'end'),rect(left,y-height/2,bw,height,color),label(left+bw+5,y+4,fmt(nums[i])));});
        }
        els.fallback.innerHTML='<svg viewBox="0 0 '+w+' '+h+'" role="img" aria-label="'+esc(chartInfo[id].title)+'" preserveAspectRatio="xMidYMid meet">'+body.join('')+'</svg>';
        if(data.labels.length>limit)offlineNote(els,'Aperçu des '+limit+' premières catégories. Retrouvez toutes les valeurs dans les détails.');
    }
    function prepareChart(id,type,title,data,options={}){
        id=id.replace(/^#/,'');
        const els=chartElements(id),config=chartConfig(id,type,title,data,options);
        if(!els)return {config,ready:!!window.Chart};
        fillDetails(id,data,config.data,els);
        const available=data.labels.length>0&&data.datasets[0]?.data?.some(v=>number(v)!==0);
        if(!available){message(els,'Aucune donnée à représenter pour ces filtres.');return {config,ready:false};}
        if(!window.Chart){fallbackChart(id,data,config,els);return {config,ready:false};}
        return {config,ready:true};
    }
    function renderFallback(id,data,config){
        id=id.replace(/^#/,'');
        const els=chartElements(id);
        if(els)fallbackChart(id,data,config,els);
    }
    window.HorizonDashboard=Object.freeze({active,render,prepareChart,chartConfig,renderFallback});
})();

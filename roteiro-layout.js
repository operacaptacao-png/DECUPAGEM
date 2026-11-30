/* CenaCurta / Meu Roteiro — paginação compartilhada para tela, PDF e Word.
 * Não altera o HTML editável nem interfere nos projetos armazenados.
 */
(function () {
  'use strict';
  var api = {};
  var CINEMA = 'cinema';
  var VALID = new Set(['cinema','publicidade','curto','teatro','podcast','youtube','documentario']);

  function textOf(el) {
    return String(el && (el.innerText != null ? el.innerText : el.textContent) || '')
      .replace(/\u00a0/g, ' ').replace(/\r\n?/g, '\n')
      .replace(/[ \t]+\n/g, '\n').replace(/\n{4,}/g, '\n\n\n');
  }
  function normalized(value) {
    return String(value || '').replace(/[ \t]+/g, ' ').trim();
  }
  function safePDF(value) {
    return String(value == null ? '' : value)
      .replace(/[\u2010-\u2015]/g, '-').replace(/[\u2018\u2019]/g, "'")
      .replace(/[\u201c\u201d]/g, '"').replace(/\u2026/g, '...')
      .replace(/\u2022/g, '-').replace(/\u00a0/g, ' ');
  }
  function modeNow() {
    var editor = document.getElementById('editor');
    var classMode = editor && Array.from(editor.classList).find(function(x){return x.indexOf('f-')===0;});
    var mode = classMode ? classMode.slice(2) : (typeof modoAtivo !== 'undefined' ? modoAtivo : CINEMA);
    return VALID.has(mode) ? mode : CINEMA;
  }
  function typeFor(el) {
    var c = el.classList || {contains:function(){return false;}};
    if (c.contains('personagem') || c.contains('rt-character')) return 'character';
    if (c.contains('parenteses') || c.contains('rt-paren')) return 'paren';
    if (c.contains('dialogo') || c.contains('rt-dialogue')) return 'dialogue';
    if (c.contains('transicao') || c.contains('rt-transition')) return 'transition';
    if (c.contains('scene') || c.contains('rt-scene') || c.contains('header')) return 'scene';
    if (c.contains('rt-section')) return 'section';
    return 'action';
  }
  function isScene(text) {
    return /^(?:\d{1,3}[A-Z]?\s*[\.\-]?\s*)?(?:INT\.|EXT\.|INT\/EXT\.|EXT\/INT\.|I\/E\.|INT\s*[-.]|EXT\s*[-.])/i.test(text.trim());
  }
  function blocksFrom(editor) {
    var output = [], nodes = Array.from(editor.childNodes);
    nodes.forEach(function(el, index){
      if (el.nodeType === 8) return;
      if (el.nodeType === 3 && !el.textContent.trim()) return;
      if (el.nodeType === 1 && el.tagName === 'BR') {
        output.push({kind:'blank', text:'', source:el, index:index});return;
      }
      if (el.nodeType === 1 && el.tagName === 'TABLE') {
        var rows = Array.from(el.querySelectorAll('tr')).map(function(tr){
          var cells = Array.from(tr.querySelectorAll('td,th'));
          return [textOf(cells[0]), textOf(cells[1])];
        });
        output.push({kind:'table',rows:rows,source:el,index:index});return;
      }
      var kind = el.nodeType === 1 ? typeFor(el) : 'action';
      var all = textOf(el);
      if (!normalized(all)) {
        output.push({kind:'blank',text:'',source:el,index:index});return;
      }
      if (kind === 'action' && isScene(all)) {
        var parts = all.split('\n');
        var heading = normalized(parts.shift()).replace(/^\d{1,3}[A-Z]?\s*[\.\-]?\s*/, '');
        output.push({kind:'scene',text:heading,source:el,index:index});
        if (normalized(parts.join('\n'))) output.push({kind:'action',text:parts.join('\n').trim(),source:el,index:index});
      } else {
        output.push({kind:kind,text:all.trim(),source:el,index:index});
      }
    });
    return output;
  }
  function layout(editor, title, mode) {
    var PDF=window.jspdf && window.jspdf.jsPDF;
    if (!PDF) throw new Error('O gerador de páginas não carregou. Atualize a página.');
    mode = VALID.has(mode) ? mode : CINEMA;
    var isFilm = mode === CINEMA;
    var doc = new PDF({unit:'mm',format:isFilm?'letter':'a4',orientation:'portrait'});
    var W=doc.internal.pageSize.getWidth(), H=doc.internal.pageSize.getHeight();
    var left=isFilm?38:25, right=isFilm?24:25, top=isFilm?28:27, bottom=isFilm?H-25:H-23;
    var line=isFilm?4.65:5.05;
    var pages=[[]], locations=new Map(), blocks=blocksFrom(editor), page=0, y=top, scene=0;
    var tableHeaderA=mode==='publicidade'?'VÍDEO / IMAGEM':'IMAGEM / VISUAL';
    var tableHeaderB=mode==='publicidade'?'ÁUDIO / LOCUÇÃO':'ÁUDIO / SOM';
    function startNew(){pages.push([]);page=pages.length-1;y=top;}
    function put(item,source) {
      pages[page].push(item);
      if (source) {
        var seen=locations.get(source)||[];
        if (seen.indexOf(page)<0)seen.push(page);
        locations.set(source,seen);
      }
    }
    function setFont(weight,size) {doc.setFont('courier',weight?'bold':'normal');doc.setFontSize(size);}
    function config(kind) {
      if (kind === 'scene') return {x:left,w:W-left-right,gap:7,bold:true,align:'left',size:12};
      if (kind === 'section') return {x:left,w:W-left-right,gap:6,bold:true,align:'left',size:11};
      if (kind === 'character') return {x:isFilm?89:73,w:isFilm?83:64,gap:6,bold:false,align:'left',size:12};
      if (kind === 'dialogue') return {x:isFilm?64:56,w:isFilm?90:95,gap:1,bold:false,align:'left',size:12};
      if (kind === 'paren') return {x:isFilm?78:70,w:isFilm?73:74,gap:0,bold:false,align:'left',size:12};
      if (kind === 'transition') return {x:isFilm?112:105,w:isFilm?80:80,gap:7,bold:false,align:'right',size:12};
      return {x:left,w:W-left-right,gap:2,bold:false,align:'left',size:12};
    }
    function split(text, cfg) {
      setFont(cfg.bold,cfg.size);
      var str=safePDF(text);
      var lines=[];
      str.split('\n').forEach(function(p) {
        if (!p.trim()) {lines.push('');return;}
        doc.splitTextToSize(p,cfg.w).forEach(function(part){lines.push(part);});
      });
      return lines.length?lines:[''];
    }
    function futureMinimum(i) {
      var b=blocks[i+1];
      while(b && b.kind==='blank') {i++;b=blocks[i+1];}
      if(!b || b.kind==='table')return 0;
      var cfg=config(b.kind),height=Math.min(2,split(b.text,cfg).length)*line;
      if(b.kind==='paren' && blocks[i+2] && blocks[i+2].kind==='dialogue')height+=2*line;
      return cfg.gap+height+1;
    }
    function paragraph(b,i) {
      if(b.kind==='blank'){if(y+line>bottom)startNew();else y+=line;put({type:'space'},b.source);return;}
      var cfg=config(b.kind);
      var content=safePDF(b.text);
      if(['scene','character','transition','section'].indexOf(b.kind)>=0)content=content.toUpperCase();
      var lines=split(content,cfg);
      var need=cfg.gap+Math.min(lines.length,2)*line+1;
      if(['scene','character','section'].indexOf(b.kind)>=0)need+=futureMinimum(i);
      if(y+need>bottom)startNew();
      y+=cfg.gap;
      if(b.kind==='scene')scene++;
      var num=(b.kind==='scene'&&isFilm)?scene:null;
      for(var j=0;j<lines.length;j++){
        var available=Math.floor((bottom-y)/line);
        if(available<1 || (available===1 && lines.length-j>1 && y>top+15))startNew();
        if(b.kind==='scene' && j===0 && num!==null){
          put({type:'text',text:String(num),x:18,y:y,size:12,bold:false,align:'left',w:18},b.source);
          put({type:'text',text:String(num),x:W-18,y:y,size:12,bold:false,align:'right',w:18},b.source);
        }
        put({type:'text',text:lines[j],x:cfg.x,y:y,size:cfg.size,bold:cfg.bold,align:cfg.align,w:cfg.w},b.source);
        y+=line;
      }
      y+=b.kind==='dialogue'?1:1.7;
    }
    function wrapTableCell(raw) {
      setFont(false,9.5);
      return safePDF(raw).split('\n').flatMap(function(a){
        return a.trim()?doc.splitTextToSize(a,72):[''];
      });
    }
    function headTable(source,continuation) {
      if(y+14>bottom)startNew();
      put({type:'box',x:25,y:y,w:160,h:10,fill:[244,237,230],stroke:[195,181,168]},source);
      put({type:'line',x1:105,y1:y,x2:105,y2:y+10},source);
      put({type:'text',text:tableHeaderA+(continuation?' (CONT.)':''),x:29,y:y+5.3,size:9,bold:true,align:'left',w:74},source);
      put({type:'text',text:tableHeaderB+(continuation?' (CONT.)':''),x:109,y:y+5.3,size:9,bold:true,align:'left',w:74},source);
      y+=10;
    }
    function table(b) {
      if(y>top+5)y+=3;
      if(y+21>bottom)startNew();
      headTable(b.source,false);
      var rows=b.rows.length?b.rows:[['','']];
      rows.forEach(function(row,r){
        var A=wrapTableCell(row[0]), B=wrapTableCell(row[1]);
        var max=Math.max(A.length,B.length,1),pos=0;
        while(pos<max){
          var room=Math.floor((bottom-y-7)/4.5);
          if(room<2){startNew();headTable(b.source,true);room=Math.floor((bottom-y-7)/4.5);}
          var take=Math.min(room,max-pos),h=take*4.5+7;
          put({type:'box',x:25,y:y,w:160,h:h,fill:r%2?[252,249,246]:null,stroke:[205,193,181]},b.source);
          put({type:'line',x1:105,y1:y,x2:105,y2:y+h},b.source);
          for(var k=0;k<take;k++){
            if(A[pos+k]!==undefined)put({type:'text',text:A[pos+k],x:29,y:y+5+k*4.5,size:9.5,bold:false,align:'left',w:72},b.source);
            if(B[pos+k]!==undefined)put({type:'text',text:B[pos+k],x:109,y:y+5+k*4.5,size:9.5,bold:false,align:'left',w:72},b.source);
          }
          y+=h;pos+=take;
          if(pos<max){startNew();headTable(b.source,true);}
        }
      });
      y+=4;
    }
    blocks.forEach(function(b,i){if(b.kind==='table')table(b);else paragraph(b,i);});
    return {pages:pages,locations:locations,sceneCount:scene,mode:mode,film:isFilm,
      title:normalized(title)||'Roteiro',width:W,height:H,pageSize:isFilm?'letter':'a4'};
  }
  function pageChrome(model,num) {
    var a=[],p=num+1;
    if(model.film){
      if(p>1)a.push({type:'text',text:p+'.',x:model.width-25,y:18,size:12,bold:false,align:'right',w:24});
    } else {
      a.push({type:'text',text:p+' / '+model.pages.length,x:model.width-25,y:17,size:9,bold:false,align:'right',w:28});
      a.push({type:'text',text:model.title.slice(0,58),x:25,y:model.height-11,size:8,bold:false,align:'left',w:model.width-60});
    }
    return a;
  }
  function paint(doc,item){
    if(item.type==='box'){
      doc.setDrawColor.apply(doc,item.stroke||[210,200,190]);
      if(item.fill){doc.setFillColor.apply(doc,item.fill);doc.rect(item.x,item.y,item.w,item.h,'FD');}
      else doc.rect(item.x,item.y,item.w,item.h);
    } else if(item.type==='line'){
      doc.setDrawColor(205,193,181);doc.line(item.x1,item.y1,item.x2,item.y2);
    } else if(item.type==='text' && item.text){
      doc.setFont('courier',item.bold?'bold':'normal');doc.setFontSize(item.size);
      doc.setTextColor(37,33,30);
      doc.text(item.text,item.x,item.y,{align:item.align||'left'});
    }
  }
  function exportPDF(model) {
    var PDF=window.jspdf && window.jspdf.jsPDF;
    if(!PDF)throw new Error('Gerador PDF indisponível.');
    var doc=new PDF({unit:'mm',format:model.pageSize,orientation:'portrait',compress:true});
    model.pages.forEach(function(items,i){
      if(i)doc.addPage(model.pageSize,'portrait');
      items.concat(pageChrome(model,i)).forEach(function(item){paint(doc,item);});
    });
    var file=model.title.normalize('NFD').replace(/[\u0300-\u036f]/g,'')
      .replace(/[^a-zA-Z0-9_-]+/g,'_').slice(0,70)||'Roteiro';
    doc.save(file+'.pdf');
  }
  function addToPage(page,item){
    if(item.type==='space')return;
    var el;
    if(item.type==='text'){
      el=document.createElement('div');el.className='cc-pg-line';el.textContent=item.text||'';
      el.style.left=item.x+'mm';
      el.style.top=(item.y-item.size*0.30)+'mm';
      el.style.fontSize=item.size+'pt';
      el.style.fontWeight=item.bold?'700':'400';
      el.style.textAlign=item.align||'left';
      if(item.align==='right')el.style.transform='translateX(-100%)';
      el.style.whiteSpace='pre';
    } else if(item.type==='box'){
      el=document.createElement('div');el.className='cc-pg-box';
      el.style.left=item.x+'mm';el.style.top=item.y+'mm';
      el.style.width=item.w+'mm';el.style.height=item.h+'mm';
      el.style.border='1px solid #cdbfae';
      if(item.fill)el.style.backgroundColor='#f5eee6';
    } else if(item.type==='line'){
      el=document.createElement('div');el.className='cc-pg-rule';
      el.style.left=item.x1+'mm';el.style.top=item.y1+'mm';
      el.style.height=(item.y2-item.y1)+'mm';
    }
    if(el)page.appendChild(el);
  }
  function renderPreview(model,host){
    host.replaceChildren();
    var fragment=document.createDocumentFragment();
    model.pages.forEach(function(items,i){
      var pg=document.createElement('section');
      pg.className='cc-page-sheet';
      pg.setAttribute('aria-label','Página '+(i+1)+' de '+model.pages.length);
      pg.style.width=model.width+'mm';pg.style.height=model.height+'mm';
      items.concat(pageChrome(model,i)).forEach(function(item){addToPage(pg,item);});
      var number=document.createElement('span');number.className='cc-pg-gutter-number';
      number.textContent='PÁGINA '+(i+1)+' / '+model.pages.length;
      pg.appendChild(number);fragment.appendChild(pg);
    });
    host.appendChild(fragment);
  }
  function exportWord(model){
    function esc(v){return String(v||'').replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
    var pages=model.pages.map(function(items,i){
      var texts=items.filter(function(x){return x.type==='text';}).map(function(x){
        return '<div style="font-family:Courier New,monospace;font-size:'+x.size+'pt;'+
          'margin-left:'+Math.max(0,x.x-22)+'mm;'+
          'margin-top:0;line-height:1.4;white-space:pre">'+esc(x.text||' ')+'</div>';
      }).join('');
      return '<section style="'+(i?'page-break-before:always;':'')+'min-height:245mm">'+
        '<div style="font:12pt Courier New;text-align:right">'+(model.film && i===0?'&nbsp;':(i+1)+'.')+'</div>'+texts+'</section>';
    }).join('');
    var css='<style>@page{size:'+model.pageSize+';margin:25mm 22mm}body{font-family:Courier New,monospace;font-size:12pt;color:#241e1b}section{page-break-inside:avoid}</style>';
    var html='<!doctype html><html><head><meta charset="utf-8">'+css+'</head><body>'+pages+'</body></html>';
    var file=model.title.normalize('NFD').replace(/[\u0300-\u036f]/g,'')
      .replace(/[^a-zA-Z0-9_-]+/g,'_').slice(0,70)||'Roteiro';
    var blob=new Blob(['\ufeff',html],{type:'application/msword;charset=utf-8'});
    var url=URL.createObjectURL(blob),a=document.createElement('a');
    a.href=url;a.download=file+'.doc';document.body.appendChild(a);a.click();a.remove();
    setTimeout(function(){URL.revokeObjectURL(url);},1500);
  }
  api.layout=layout;
  api.exportPDF=exportPDF;
  api.exportWord=exportWord;
  api.renderPreview=renderPreview;
  api.modeNow=modeNow;
  window.CenaCurtaRoteiroPages=api;
})();

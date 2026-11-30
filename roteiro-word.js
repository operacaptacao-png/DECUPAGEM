/* CenaCurta — Word editável com páginas numeradas e colunas preservadas. */
(function(){
'use strict';
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function pageHTML(model,items,i){
 var used=new Set(),previous=24,output=[];
 var chrome=model.film?(i===0?'':String(i+1)+'.'):String(i+1)+' / '+model.pages.length;
 output.push('<div class="pg-number">'+esc(chrome)+'</div>');
 function gap(y){
  var n=Math.max(0,(y-previous)-4.4);
  return 'margin-top:'+n.toFixed(2)+'mm;';
 }
 for(var idx=0;idx<items.length;idx++){
  var item=items[idx];
  if(used.has(idx))continue;
  if(item.type==='box'){
   var left=[],right=[];
   for(var j=idx+1;j<items.length;j++){
    var sub=items[j];
    if(sub.type==='text' && sub.y>=item.y && sub.y<=item.y+item.h+0.4 &&
       (Math.abs(sub.x-29)<1 || Math.abs(sub.x-109)<1)){
      if(Math.abs(sub.x-29)<1)left.push(esc(sub.text));else right.push(esc(sub.text));
      used.add(j);
    }
   }
   output.push('<table class="av" style="'+gap(item.y)+'"><tr><td>'+left.join('<br>')+'</td><td>'+right.join('<br>')+'</td></tr></table>');
   previous=item.y+item.h-4.4;
   continue;
  }
  if(item.type!=='text'||!item.text)continue;
  if(item.x===18 && String(item.text).match(/^\d+$/)){
   var group=items.map(function(el,j){return {el:el,j:j};}).filter(function(rec){
    return rec.j!==idx && rec.el.type==='text' && !used.has(rec.j) && Math.abs(rec.el.y-item.y)<0.02;
   });
   if(group.length>=2){
    var heading=group.find(function(rec){return rec.el.align==='left';});
    var right=group.find(function(rec){return rec.el.align==='right';});
    if(heading&&right){
     used.add(heading.j);used.add(right.j);
     output.push('<table class="slug" style="'+gap(item.y)+'"><tr><td class="slug-no">'+esc(item.text)+'</td><td>'+esc(heading.el.text)+'</td><td class="slug-no right">'+esc(right.el.text)+'</td></tr></table>');
     previous=item.y;continue;
    }
   }
  }
  var indent=Math.max(0,item.x-23);
  var align=item.align==='right'?'text-align:right;':'';
  output.push('<div class="line" style="'+gap(item.y)+'margin-left:'+indent.toFixed(1)+'mm;'+align+
    'font-size:'+item.size+'pt;font-weight:'+(item.bold?'700':'400')+'">'+esc(item.text)+'</div>');
  previous=item.y;
 }
 return '<div class="pg"'+(i?' style="page-break-before:always"':'')+'>'+output.join('')+'</div>';
}
function downloadWord(){
 var engine=window.CenaCurtaRoteiroPages;
 if(!engine){alert('Gerador de documento indisponível. Atualize a página.');return;}
 try{
  var ed=document.getElementById('editor'),title=document.getElementById('input-titulo').value||'Roteiro';
  if(typeof salvarNoBanco==='function')salvarNoBanco();
  var model=engine.layout(ed,title,engine.modeNow());
  var pages=model.pages.map(function(items,i){return pageHTML(model,items,i);}).join('');
  var format=model.film?'8.5in 11in':'210mm 297mm';
  var css='<style>@page{size:'+format+';margin:24mm 22mm}'+
    'body{font-family:"Courier New",Courier,monospace;color:#221e1a;font-size:12pt}'+
    '.pg{page-break-inside:auto}.pg-number{font:12pt "Courier New",monospace;text-align:right;min-height:8mm}'+
    '.line{font-family:"Courier New",monospace;line-height:12.4pt;white-space:pre-wrap;page-break-inside:avoid}'+
    'table{border-collapse:collapse}table.av{width:100%;table-layout:fixed;font:9.5pt "Courier New",monospace}'+
    'table.av td{width:50%;vertical-align:top;border:1px solid #b8a99b;padding:3mm 2.5mm;word-wrap:break-word}'+
    'table.slug{width:100%;table-layout:fixed;font:12pt "Courier New",monospace}'+
    'table.slug td{border:0}.slug-no{width:12%}.slug-no.right{text-align:right}'+
    '</style>';
  var html='<!doctype html><html><head><meta charset="utf-8">'+css+'</head><body>'+pages+'</body></html>';
  var file=title.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9_-]+/g,'_').slice(0,70)||'Roteiro';
  var blob=new Blob(['\ufeff',html],{type:'application/msword;charset=utf-8'});
  var url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download=file+'.doc';document.body.appendChild(a);a.click();a.remove();
  setTimeout(function(){URL.revokeObjectURL(url);},1500);
 }catch(e){console.error('Exportar Word:',e);alert('Falha no Word: '+e.message);}
}
window.baixarWord=downloadWord;
})();

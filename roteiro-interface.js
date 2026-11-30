/* CenaCurta — contador de páginas, navegação e prévia fiel ao PDF.
   O conteúdo original continua no único editor contenteditable para preservar o cursor
   e o armazenamento antigo. A prévia é apenas leitura, sem alterar o roteiro. */
(function(){
'use strict';
var editor=document.getElementById('editor');
var preview=document.getElementById('cc-pages-preview');
var status=document.getElementById('cc-page-status');
var button=document.getElementById('cc-toggle-preview');
var title=document.getElementById('input-titulo');
var screen=document.getElementById('tela-editor');
if(!editor || !preview || !status || !button)return;
var engine=window.CenaCurtaRoteiroPages,model=null,timer=null,showing=false;

function isVisible() {return screen.style.display==='flex';}
function selectedBlock(){
  var selection=window.getSelection();
  if(!selection || !selection.rangeCount || !editor.contains(selection.anchorNode))return null;
  var el=selection.anchorNode;
  while(el && el.parentNode!==editor)el=el.parentNode;
  if(!el)return null;
  var fraction=0;
  try{
    var range=document.createRange();
    range.selectNodeContents(el);
    var total=range.toString().length;
    var start=document.createRange();
    start.selectNodeContents(el);
    start.setEnd(selection.anchorNode,selection.anchorOffset);
    fraction=total?Math.max(0,Math.min(1,start.toString().length/total)):0;
  }catch(_){}
  return {el:el,fraction:fraction};
}
function countPage(){
  if(!model)return 1;
  var pos=selectedBlock();
  if(!pos)return 1;
  var pages=model.locations.get(pos.el);
  if(!pages || !pages.length)return 1;
  return pages[Math.min(pages.length-1,Math.floor(pos.fraction*pages.length))]+1;
}
function current(){
  if(!model)return;
  var n=countPage();
  status.textContent=(showing?'Visualização — ':'Escrevendo — ')+
    'página '+n+' de '+model.pages.length+' · '+model.sceneCount+' cena'+(model.sceneCount===1?'':'s');
}
function refresh(){
  timer=null;
  if(!isVisible())return;
  try{
    model=engine.layout(editor,title.value,engine.modeNow());
    if(showing)engine.renderPreview(model,preview);
    current();
  }catch(e){status.textContent='Prévia indisponível: '+e.message;console.warn('Paginação:',e);}
}
function schedule(){
  clearTimeout(timer);
  timer=setTimeout(refresh,260);
}
function enterPreview(){
  if(!model)refresh();
  if(!model)return;
  showing=true;
  editor.hidden=true;preview.hidden=false;
  engine.renderPreview(model,preview);
  button.textContent='Voltar à escrita';
  button.setAttribute('aria-pressed','true');
  current();
}
function exitPreview(){
  showing=false;
  editor.hidden=false;preview.hidden=true;
  button.textContent='Visualizar páginas';
  button.setAttribute('aria-pressed','false');
  editor.focus({preventScroll:true});
  current();
}
button.addEventListener('click',function(){if(showing)exitPreview();else enterPreview();});
editor.addEventListener('input',schedule);
editor.addEventListener('keyup',function(e){if(e.key==='Tab'||e.key==='Enter')schedule();else current();});
editor.addEventListener('click',current);
editor.addEventListener('focus',current);
title.addEventListener('input',schedule);
document.addEventListener('selectionchange',function(){if(isVisible())current();});
window.addEventListener('resize',schedule);
window.addEventListener('pageshow',schedule);
/* Abertura de novo roteiro e de projetos antigos sem regravar ou manipular o HTML. */
var openNew=window.confirmarNovo,openOld=window.carregar,goBack=window.voltarNavegacao;
if(typeof openNew==='function')window.confirmarNovo=function(){
  if(showing)exitPreview();openNew.apply(this,arguments);schedule();
};
if(typeof openOld==='function')window.carregar=function(){
  if(showing)exitPreview();openOld.apply(this,arguments);schedule();
};
if(typeof goBack==='function')window.voltarNavegacao=function(){
  if(showing)exitPreview();goBack.apply(this,arguments);
};
window.baixarWord=function(){
  try{
    var fresh=engine.layout(editor,title.value,engine.modeNow());
    if(typeof salvarNoBanco==='function')salvarNoBanco();
    engine.exportWord(fresh);
  }catch(e){console.error('Word:',e);alert('Não foi possível exportar Word: '+e.message);}
};
window.CenaCurtaPageUI={schedule:schedule,refresh:refresh,getModel:function(){refresh();return model;}};
})();

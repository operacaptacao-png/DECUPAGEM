/* CenaCurta — PDF do roteiro usa a mesma paginação que a prévia do editor. */
(function(){
'use strict';
window.renderizarBaixar=function(){
  var engine=window.CenaCurtaRoteiroPages;
  if(!engine){alert('Sistema de paginação indisponível. Atualize a página.');return;}
  try{
    var editor=document.getElementById('editor');
    var title=document.getElementById('input-titulo').value||'Roteiro';
    if(typeof salvarNoBanco==='function')salvarNoBanco();
    engine.exportPDF(engine.layout(editor,title,engine.modeNow()));
  }catch(e){console.error('Exportar roteiro:',e);alert('Não foi possível gerar o PDF: '+e.message);}
};
})();

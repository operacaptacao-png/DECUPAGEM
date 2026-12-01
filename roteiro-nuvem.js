/* CenaCurta — sincronização opcional D1. O banco local permanece como cópia offline. */
(function () {
  'use strict';
  const API = 'https://cenacurta-roteiros-api.costarevson.workers.dev';
  const KEY = 'cc_roteiros_chave_v1';
  const ACK = 'cc_roteiros_chave_confirmada_v1';
  const QUEUE = 'cc_roteiros_fila_v1';
  const VERSIONS = 'cc_roteiros_versoes_v1';
  const LOCAL = 'meu_roteiro_bd';
  const panel = document.getElementById('cc-cloud-panel');
  if (!panel) return;

  const $ = id => document.getElementById(id);
  let token = localStorage.getItem(KEY) || '';
  let queue = readJSON(QUEUE, {});
  let versions = readJSON(VERSIONS, {});
  let ready = false, busy = false, timer = null, initializing = false;
  const originalSave = window.salvarNoBanco;
  const originalDelete = window.excluir;
  const originalBatchDelete = window.excluirSelecionados;

  function readJSON(key, fallback) {
    try {
      const value = JSON.parse(localStorage.getItem(key) || 'null');
      return value && typeof value === 'object' && !Array.isArray(value) ? value : fallback;
    } catch (_) { return fallback; }
  }
  function writeJSON(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  }
  function localProjects() { return readJSON(LOCAL, {}); }
  function status(message) {
    $('cc-cloud-status').textContent = message;
  }
  function marker(message) {
    const indicator = $('cc-save-indicator');
    if (indicator) indicator.textContent = '● ' + message;
  }
  function configureButtons() {
    const linked = Boolean(token);
    const active = linked && localStorage.getItem(ACK) === 'yes';
    $('cc-cloud-create').hidden = linked;
    $('cc-cloud-recover').hidden = linked;
    $('cc-cloud-key').hidden = !linked;
    $('cc-cloud-sync').hidden = !active;
    $('cc-cloud-unlink').hidden = !linked;
    if (!linked) status('Seus roteiros estão salvos neste navegador. Ative a nuvem gratuitamente para ter recuperação por chave.');
    else if (!active) status('Nuvem criada. Guarde e confirme sua chave para iniciar a sincronização.');
    else if (!ready) status('Conectando com sua nuvem...');
  }
  async function call(method, path, payload, key) {
    const headers = { 'Accept': 'application/json' };
    if (payload !== undefined) headers['Content-Type'] = 'application/json';
    if (key) headers.Authorization = 'Bearer ' + key;
    const response = await fetch(API + path, {
      method, headers, cache: 'no-store',
      body: payload === undefined ? undefined : JSON.stringify(payload)
    });
    let data;
    try { data = await response.json(); }
    catch (_) { throw new Error('O servidor não retornou uma resposta válida.'); }
    if (!response.ok || !data.ok) {
      const error = new Error(data.error || 'Falha ao acessar a nuvem.');
      error.code = response.status;
      throw error;
    }
    return data;
  }
  function newId() {
    return 'proj_' + Date.now() + '_' + crypto.randomUUID().replace(/-/g, '').slice(0, 14);
  }
  function equalProject(local, remote) {
    return String(local.titulo || '') === String(remote.titulo || '') &&
      String(local.conteudo || '') === String(remote.conteudo || '') &&
      String(local.classe || '') === String(remote.classe || '') &&
      String(local.tipo || 'cinema') === String(remote.tipo || 'cinema');
  }
  function fromRemote(p) {
    return {
      titulo: p.titulo,
      conteudo: p.conteudo,
      classe: p.classe || 'folha-roteiro f-cinema',
      tipo: p.tipo || 'cinema',
      atualizado: Number(p.atualizado_em || 0) * 1000
    };
  }
  function storeQueue() { writeJSON(QUEUE, queue); }
  function enqueue(id, action) {
    if (!ready || !token) return;
    queue[id] = { action, stamp: crypto.randomUUID() };
    try { storeQueue(); }
    catch (error) { status('Não foi possível registrar a fila offline: exporte um backup.'); return; }
    status('Alterações guardadas no navegador; aguardando sincronização...');
    clearTimeout(timer);
    timer = setTimeout(flush, 1700);
  }
  function markDeleted(ids) {
    if (!ready) return;
    for (const id of ids) enqueue(id, 'delete');
  }

  // A função original continua sendo a responsável pelo salvamento imediato local.
  window.salvarNoBanco = function () {
    originalSave.apply(this, arguments);
    const id = typeof idAtual !== 'undefined' ? idAtual : null;
    if (id && Object.prototype.hasOwnProperty.call(localProjects(), id)) {
      enqueue(id, 'upsert');
    }
  };
  window.excluir = function (id) {
    const existed = Object.prototype.hasOwnProperty.call(localProjects(), id);
    originalDelete.apply(this, arguments);
    if (existed && !Object.prototype.hasOwnProperty.call(localProjects(), id)) markDeleted([id]);
  };
  window.excluirSelecionados = function () {
    const before = new Set(Object.keys(localProjects()));
    originalBatchDelete.apply(this, arguments);
    const after = localProjects();
    markDeleted([...before].filter(id => !Object.prototype.hasOwnProperty.call(after, id)));
  };

  function keyDialog() {
    let dialog = $('cc-cloud-dialog');
    if (dialog) return dialog;
    dialog = document.createElement('dialog');
    dialog.id = 'cc-cloud-dialog';
    dialog.className = 'cc-cloud-dialog';
    dialog.innerHTML =
      '<h3>Sua chave privada de recuperação</h3>' +
      '<p>Guarde esta chave em lugar seguro. Ela permite acessar seus roteiros em outro dispositivo. Quem possuir a chave poderá ler os seus projetos. Não há recuperação por e-mail.</p>' +
      '<textarea id="cc-cloud-secret" rows="3" readonly aria-label="Chave privada"></textarea>' +
      '<div class="cc-cloud-dialog-actions">' +
      '<button type="button" id="cc-cloud-copy">Copiar chave</button>' +
      '<button type="button" id="cc-cloud-confirm">Já guardei minha chave</button>' +
      '<button type="button" id="cc-cloud-close">Fechar</button></div>';
    document.body.append(dialog);
    $('cc-cloud-copy').addEventListener('click', async () => {
      const field = $('cc-cloud-secret');
      try {
        await navigator.clipboard.writeText(field.value);
        $('cc-cloud-copy').textContent = 'Copiado!';
      } catch (_) {
        field.focus();
        field.select();
        document.execCommand('copy');
        $('cc-cloud-copy').textContent = 'Chave selecionada';
      }
    });
    $('cc-cloud-confirm').addEventListener('click', () => {
      localStorage.setItem(ACK, 'yes');
      dialog.close();
      configureButtons();
      start();
    });
    $('cc-cloud-close').addEventListener('click', () => dialog.close());
    return dialog;
  }
  function showKey() {
    if (!token) return;
    const dialog = keyDialog();
    $('cc-cloud-secret').value = token;
    $('cc-cloud-copy').textContent = 'Copiar chave';
    dialog.showModal();
  }
  async function createAccount() {
    if (!confirm('Ativar armazenamento em nuvem gratuito? Será criada uma chave privada. Sem essa chave, não há como recuperar os roteiros em outro aparelho.')) return;
    $('cc-cloud-create').disabled = true;
    status('Criando sua chave privada...');
    try {
      const data = await call('POST', '/v1/account');
      token = data.token;
      localStorage.setItem(KEY, token);
      localStorage.removeItem(ACK);
      queue = {};
      versions = {};
      writeJSON(QUEUE, queue);
      writeJSON(VERSIONS, versions);
      configureButtons();
      showKey();
    } catch (error) { status('Não foi possível ativar a nuvem: ' + error.message); }
    finally { $('cc-cloud-create').disabled = false; }
  }
  async function recover() {
    const input = prompt('Cole sua chave privada de recuperação (começa com mr1_):');
    if (input === null) return;
    const key = input.trim();
    if (!/^mr1_[A-Za-z0-9_-]{43}$/.test(key)) {
      alert('Formato de chave inválido. Confira a cópia e tente novamente.');
      return;
    }
    status('Verificando sua chave...');
    try {
      await call('GET', '/v1/account', undefined, key);
      token = key;
      localStorage.setItem(KEY, token);
      localStorage.setItem(ACK, 'yes');
      versions = {};
      queue = {};
      writeJSON(VERSIONS, versions);
      writeJSON(QUEUE, queue);
      configureButtons();
      await start();
    } catch (error) { status('Não foi possível recuperar: ' + error.message); }
  }
  function disconnect() {
    if (!confirm('Desvincular a nuvem deste navegador? Os roteiros locais serão preservados. Certifique-se de ter guardado sua chave privada.')) return;
    token = '';
    ready = false;
    clearTimeout(timer);
    localStorage.removeItem(KEY);
    localStorage.removeItem(ACK);
    localStorage.removeItem(VERSIONS);
    localStorage.removeItem(QUEUE);
    versions = {};
    queue = {};
    configureButtons();
  }
  async function start() {
    if (!token || localStorage.getItem(ACK) !== 'yes' || initializing) return;
    initializing = true;
    ready = false;
    status('Conectando ao Cloudflare D1...');
    try {
      await call('GET', '/v1/account', undefined, token);
      const result = await call('GET', '/v1/projects', undefined, token);
      const database = localProjects();
      let preserved = 0;
      const remoteIds = new Set();
      const previousQueue = queue;
      for (const remote of result.projects || []) {
        remoteIds.add(remote.id);
        if (previousQueue[remote.id]?.action === 'delete') continue;
        const item = fromRemote(remote);
        const old = database[remote.id];
        if (old && !equalProject(old, item)) {
          // Nunca apague uma edição local divergente. Salve-a como outro roteiro.
          const copyId = newId();
          database[copyId] = {
            ...old,
            titulo: (old.titulo || 'Sem título') + ' (cópia local)',
            atualizado: Date.now()
          };
          previousQueue[copyId] = { action: 'upsert', stamp: crypto.randomUUID() };
          if (typeof idAtual !== 'undefined' && idAtual === remote.id) idAtual = copyId;
          preserved++;
        }
        database[remote.id] = item;
        versions[remote.id] = Number(remote.versao) || 1;
      }
      for (const id of Object.keys(database)) {
        if (!remoteIds.has(id) && previousQueue[id]?.action !== 'delete') {
          previousQueue[id] = { action: 'upsert', stamp: crypto.randomUUID() };
        }
      }
      // Persistir a fusão antes de liberar envios. Se a gravação local falhar, não envie.
      writeJSON(LOCAL, database);
      writeJSON(VERSIONS, versions);
      queue = previousQueue;
      storeQueue();
      ready = true;
      window.atualizarLista();
      status(preserved
        ? 'Nuvem conectada. ' + preserved + ' edição(ões) local(is) preservada(s) como cópia.'
        : 'Nuvem conectada. Seus roteiros estão protegidos localmente e serão sincronizados.');
      if (Object.keys(queue).length) {
        timer = setTimeout(flush, 300);
      }
    } catch (error) {
      ready = false;
      status('Nuvem indisponível: ' + error.message + '. Os roteiros locais continuam intactos.');
    } finally { initializing = false; }
  }
  async function forkConflict(id) {
    const old = localProjects();
    const local = old[id];
    if (!local) return;
    let remote = null;
    try {
      const data = await call('GET', '/v1/projects/' + encodeURIComponent(id), undefined, token);
      remote = data.project;
    } catch (_) { /* Se o roteiro remoto não existir, preservar só a cópia. */ }
    const copyId = newId();
    old[copyId] = {
      ...local,
      titulo: (local.titulo || 'Sem título') + ' (cópia de conflito)',
      atualizado: Date.now()
    };
    if (remote) {
      old[id] = fromRemote(remote);
      versions[id] = Number(remote.versao) || 1;
    } else {
      delete old[id];
      delete versions[id];
    }
    writeJSON(LOCAL, old);
    if (typeof idAtual !== 'undefined' && idAtual === id) idAtual = copyId;
    delete queue[id];
    queue[copyId] = { action: 'upsert', stamp: crypto.randomUUID() };
    writeJSON(VERSIONS, versions);
    storeQueue();
    window.atualizarLista();
    status('Conflito detectado: sua edição foi preservada como roteiro separado.');
  }
  async function flush() {
    if (!ready || !token || busy || !navigator.onLine) return;
    busy = true;
    try {
      while (ready && token && navigator.onLine) {
        const first = Object.entries(queue)[0];
        if (!first) {
          status('Todos os roteiros sincronizados com a nuvem ✓');
          marker('Salvo no navegador e na nuvem ✓');
          break;
        }
        const [id, job] = first;
        const key = token;
        status('Enviando alterações para a nuvem...');
        try {
          if (job.action === 'delete') {
            await call('DELETE', '/v1/projects/' + encodeURIComponent(id), undefined, key);
            delete versions[id];
          } else {
            const data = localProjects()[id];
            if (!data) {
              queue[id] = { action: 'delete', stamp: crypto.randomUUID() };
              storeQueue();
              continue;
            }
            if (String(data.conteudo || '').length > 200000) {
              throw new Error('Este roteiro ultrapassa o limite de 200 mil caracteres da nuvem. Faça um backup local.');
            }
            const payload = {
              titulo: data.titulo || 'Sem título',
              conteudo: data.conteudo || '',
              classe: data.classe || 'folha-roteiro f-cinema',
              tipo: data.tipo || 'cinema'
            };
            if (versions[id] != null) payload.baseVersion = versions[id];
            const result = await call('PUT', '/v1/projects/' + encodeURIComponent(id), payload, key);
            versions[id] = Number(result.version) || 1;
          }
          if (token !== key) break;
          writeJSON(VERSIONS, versions);
          if (queue[id] && queue[id].stamp === job.stamp) delete queue[id];
          storeQueue();
        } catch (error) {
          if (error.code === 409 && job.action === 'upsert') {
            await forkConflict(id);
            continue;
          }
          marker('Salvo neste navegador; nuvem pendente');
          status('Nuvem pendente: ' + error.message + '. Seu trabalho permanece no navegador.');
          break;
        }
      }
    } catch (error) {
      status('Falha de sincronização: ' + error.message + '. Faça um backup local.');
    } finally { busy = false; }
  }

  $('cc-cloud-create').addEventListener('click', createAccount);
  $('cc-cloud-recover').addEventListener('click', recover);
  $('cc-cloud-key').addEventListener('click', showKey);
  $('cc-cloud-sync').addEventListener('click', () => {
    if (ready) flush();
    else start();
  });
  $('cc-cloud-unlink').addEventListener('click', disconnect);
  window.addEventListener('online', () => { if (ready) flush(); else if (token) start(); });
  window.addEventListener('load', () => {
    configureButtons();
    if (token && localStorage.getItem(ACK) === 'yes') start();
  });
})();
/* StudyFlow — dados e ajustes: backup, restauração e limpeza. */
(function () {
  'use strict';

  const SF = window.SF, U = SF.u, ui = SF.ui;

  function exportData() {
    const json = JSON.stringify(Object.assign({ app: 'StudyFlow', exportedAt: new Date().toISOString() }, SF.data), null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'studyflow-backup-' + U.today() + '.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    ui.toast('Backup gerado: ' + a.download);
  }

  function importData() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json,.json';
    input.addEventListener('change', () => {
      const file = input.files && input.files[0];
      if (!file) return;
      if (file.size > 5 * 1024 * 1024) { ui.toast('Arquivo grande demais para ser um backup do StudyFlow.', { error: true }); return; }
      const reader = new FileReader();
      reader.onload = () => {
        let data;
        try {
          data = SFStorage.sanitize(JSON.parse(String(reader.result)));
        } catch (e) {
          ui.toast('Não foi possível importar: ' + (e instanceof SyntaxError ? 'o arquivo não é um JSON válido.' : e.message), { error: true });
          return;
        }
        ui.confirm({
          title: 'Restaurar backup?',
          message: 'O arquivo <b>' + U.esc(file.name) + '</b> contém ' +
            [U.plural(data.subjects.length, 'matéria', 'matérias'), U.plural(data.tasks.length, 'tarefa', 'tarefas'), U.plural(data.exams.length, 'prova', 'provas'), U.plural(data.blocks.length, 'bloco de estudo', 'blocos de estudo'), U.plural(data.prepPlans.length, 'planejamento', 'planejamentos')].join(', ') +
            '. Os dados atuais serão substituídos. Você poderá desfazer logo em seguida.',
          confirmLabel: 'Restaurar',
          danger: false,
          onConfirm() { SF.commit((d) => { Object.assign(d, data); }, { undo: 'Backup restaurado.' }); }
        });
      };
      reader.onerror = () => ui.toast('Não foi possível ler o arquivo.', { error: true });
      reader.readAsText(file);
    });
    input.click();
  }

  function clearAll() {
    ui.confirm({
      title: 'Apagar todos os dados?',
      message: 'Todas as matérias, tarefas, provas, blocos de estudo e planejamentos para provas serão apagados deste navegador. Recomendamos exportar um backup antes. Você ainda poderá desfazer logo após apagar.',
      confirmLabel: 'Apagar tudo',
      onConfirm() { SF.commit((d) => { Object.assign(d, SFStorage.emptyData()); }, { undo: 'Todos os dados foram apagados.' }); }
    });
  }

  Object.assign(SF.actions, { 'data-export': exportData, 'data-import': importData, 'data-clear': clearAll });

  SF.views.ajustes = {
    title: 'Dados e ajustes',
    render() {
      const d = SF.data;
      const kb = SFStorage.bytesUsed() / 1024;
      const empty = !d.subjects.length && !d.tasks.length && !d.exams.length && !d.blocks.length && !(d.prepPlans || []).length;
      return '<div class="page-head"><div><h1>Dados e ajustes</h1><p>Tudo fica salvo automaticamente neste navegador, sem conta e sem internet.</p></div></div>' +
        '<div class="stack">' +
        (SF.saveOk ? '' : '<p class="form-error">O navegador não está conseguindo salvar. Exporte um backup para não perder suas alterações.</p>') +
        '<section class="card"><div class="card-head"><h2>Seus dados</h2><span class="muted" style="font-size:13px">' + (kb < 1 ? '< 1' : U.num(Math.round(kb * 10) / 10)) + ' KB usados</span></div>' +
        '<div class="kv">' +
        '<div><b>' + d.subjects.length + '</b><span>matérias</span></div>' +
        '<div><b>' + d.tasks.length + '</b><span>tarefas</span></div>' +
        '<div><b>' + d.exams.length + '</b><span>provas</span></div>' +
        '<div><b>' + d.blocks.length + '</b><span>blocos de estudo</span></div>' +
        '<div><b>' + (d.prepPlans || []).length + '</b><span>planejamentos para provas</span></div>' +
        '</div></section>' +
        '<section class="card">' +
        '<div class="settings-item"><div><h3>Exportar backup</h3><p>Baixa um arquivo .json com todos os seus dados. Use para guardar uma cópia ou levar para outro computador.</p></div>' +
        '<button type="button" class="btn btn-secondary" data-action="data-export"' + (empty ? ' disabled title="Não há dados para exportar"' : '') + '>' + ui.icon('download') + 'Exportar</button></div>' +
        '<div class="settings-item"><div><h3>Importar backup</h3><p>Restaura um arquivo exportado pelo StudyFlow. Substitui os dados atuais.</p></div>' +
        '<button type="button" class="btn btn-secondary" data-action="data-import">' + ui.icon('upload') + 'Importar</button></div>' +
        '<div class="settings-item"><div><h3>Apagar todos os dados</h3><p>Remove tudo deste navegador. Não afeta backups exportados.</p></div>' +
        '<button type="button" class="btn btn-secondary" data-action="data-clear"' + (empty ? ' disabled title="Não há dados para apagar"' : '') + ' style="color:var(--danger)">' + ui.icon('trash') + 'Apagar tudo</button></div>' +
        '</section>' +
        '<section class="card"><div class="card-head"><h2>Sobre o armazenamento</h2></div>' +
        '<p class="muted" style="font-size:14px">Os dados ficam no <b>localStorage</b> deste navegador. Eles continuam salvos ao fechar a página, mas são apagados se você limpar os dados de navegação ou usar uma janela anônima. Faça backups com frequência.</p></section>' +
        '</div>';
    }
  };
})();

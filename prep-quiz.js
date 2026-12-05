/* StudyFlow — Simulados do "Planejamento para Provas".
   Três modos, todos usando SOMENTE os conteúdos cadastrados pelo estudante:
   - Autoavaliação: 3 perguntas por conteúdo sobre o quanto você domina (funciona sem internet).
   - Minhas perguntas: perguntas e respostas que o próprio estudante cadastra (funciona sem internet).
   - Perguntas com IA: múltipla escolha geradas por um servidor de IA (ver ai.js).
     DESLIGADO TEMPORARIAMENTE para o lançamento. Para religar: AI_ENABLED = true aqui
     e descomente o <script src="assets/js/ai.js"> no index.html.
   Ao terminar, o resultado é corrigido, explicado e atualiza as prioridades do cronograma. */
(function () {
  'use strict';

  const AI_ENABLED = false;
  const SF = window.SF, U = SF.u, ui = SF.ui, E = SF.prep;
  const state = { quiz: null, aiLoading: false, aiError: '' };

  const SELF_Q = [
    (n) => 'Você consegue explicar “' + n + '” com suas palavras, sem olhar o material?',
    (n) => 'Você consegue resolver um exercício de “' + n + '” sozinho(a), do começo ao fim?',
    (n) => 'Se cair uma questão difícil de “' + n + '” na prova, você saberia por onde começar?'
  ];
  const SELF_OPTS = [['Sim, com segurança', 1], ['Mais ou menos', 0.5], ['Ainda não', 0]];
  const MODE = { self: 'Autoavaliação', own: 'Minhas perguntas', ai: 'Perguntas com IA' };

  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  /* ---------- iniciar ---------- */
  function start(p, mode, items) {
    if (!items.length) { ui.toast('Não há perguntas para este simulado.', { error: true }); return; }
    state.quiz = { planId: p.id, mode, items, i: 0, answers: [], revealed: false, selected: null, finished: false, summary: null };
    SF.render();
    focusQuiz();
  }
  function focusQuiz() {
    const el = document.querySelector('.quiz [data-quiz-focus]') || document.querySelector('.quiz');
    if (el) el.focus({ preventScroll: true });
  }

  function selfItems(p) {
    const items = [];
    E.priorities(p).forEach((x) => SELF_Q.forEach((f) => items.push({ topicId: x.topic.id, text: f(x.topic.name) })));
    return items;
  }
  function ownItems(p) {
    // conteúdos com menor domínio primeiro; ordem aleatória dentro de cada conteúdo
    const order = E.priorities(p).map((x) => x.topic.id);
    return order.flatMap((id) => shuffle(p.questions.filter((q) => q.topicId === id)))
      .map((q) => ({ topicId: q.topicId, text: q.question, answer: q.answer, explanation: q.explanation }));
  }

  async function startAI(p, topicIds, count) {
    const topics = p.topics.filter((t) => topicIds.includes(t.id));
    if (!topics.length) { ui.toast('Escolha pelo menos um conteúdo.', { error: true }); return; }
    state.aiLoading = true; state.aiError = '';
    SF.render();
    try {
      const subject = SF.q.subject(p.subjectId);
      const qs = await SF.ai.generateQuestions(subject ? subject.name : '', topics, count);
      state.aiLoading = false;
      start(p, 'ai', qs.map((q) => ({ topicId: q.topicId, text: q.question, options: q.options, correctIndex: q.correctIndex, explanation: q.explanation })));
    } catch (e) {
      state.aiLoading = false;
      state.aiError = e.message || 'Não foi possível gerar as perguntas.';
      SF.render();
    }
  }

  /* ---------- responder ---------- */
  function answer(value) {
    const q = state.quiz;
    q.answers[q.i] = value;
    next();
  }
  function next() {
    const q = state.quiz;
    q.revealed = false; q.selected = null;
    if (q.i < q.items.length - 1) { q.i++; SF.render(); focusQuiz(); return; }
    finish();
  }

  function finish() {
    const q = state.quiz;
    const p = E.get(q.planId);
    if (!p) { state.quiz = null; SF.render(); return; }
    const per = {};
    q.items.forEach((it, i) => {
      const a = q.answers[i];
      if (a == null) return;
      const r = per[it.topicId] || (per[it.topicId] = { topicId: it.topicId, correct: 0, total: 0 });
      if (q.mode === 'self') { r.correct += a * 2; r.total += 2; } // meio ponto vira inteiro
      else { r.correct += a ? 1 : 0; r.total += 1; }
    });
    const results = Object.values(per);
    if (!results.length) { state.quiz = null; SF.render(); return; }
    const record = { id: U.uid(), at: Date.now(), mode: q.mode, results };
    const canRebuild = E.daysLeft(p) > 0;
    SF.commit(() => {
      p.quizzes.push(record);
      if (canRebuild) {
        const copy = JSON.parse(JSON.stringify(p));
        const res = E.build(copy);
        if (!res.error) E.apply(p, res);
      }
    }, { undo: canRebuild ? 'Simulado salvo e prioridades do cronograma atualizadas.' : 'Simulado salvo.' });
    q.finished = true;
    q.summary = { results, rebuilt: canRebuild };
    SF.render();
    focusQuiz();
  }

  /* ---------- telas do simulado ---------- */
  function recommendation(name, ratio) {
    if (ratio < 0.5) return 'Prioridade alta: estude de novo a teoria de “' + name + '” e refaça exercícios básicos antes dos mais difíceis.';
    if (ratio < 0.8) return 'Revise “' + name + '” e faça mais exercícios, principalmente do tipo que você errou.';
    return 'Bom domínio de “' + name + '”. Mantenha com revisões rápidas.';
  }

  function renderRunner(p) {
    const q = state.quiz;
    const it = q.items[q.i];
    const topic = E.topic(p, it.topicId);
    const pct = Math.round((q.i / q.items.length) * 100);
    let body = '';
    if (q.mode === 'self') {
      body = '<div class="quiz-options">' + SELF_OPTS.map(([l, v], i) =>
        '<button type="button" class="quiz-opt" data-action="quiz-answer" data-v="' + v + '"' + (i === 0 ? ' data-quiz-focus' : '') + '>' + l + '</button>').join('') + '</div>';
    } else if (q.mode === 'own') {
      body = q.revealed
        ? '<div class="quiz-answer"><span class="label">Resposta</span><p>' + U.esc(it.answer) + '</p>' + (it.explanation ? '<span class="label">Explicação</span><p>' + U.esc(it.explanation) + '</p>' : '') + '</div>' +
          '<p class="hint">Compare com o que você pensou e seja sincero(a):</p>' +
          '<div class="quiz-actions"><button type="button" class="btn btn-secondary" data-action="quiz-answer" data-v="0">' + ui.icon('x') + 'Errei</button>' +
          '<button type="button" class="btn btn-primary" data-action="quiz-answer" data-v="1" data-quiz-focus>' + ui.icon('check') + 'Acertei</button></div>'
        : '<div class="field"><label for="quiz-own">Sua resposta <span class="muted">(opcional, para você comparar)</span></label><textarea class="textarea" id="quiz-own" rows="3" data-quiz-focus></textarea></div>' +
          '<div class="quiz-actions"><button type="button" class="btn btn-primary" data-action="quiz-reveal">Ver resposta</button></div>';
    } else {
      const answered = q.revealed;
      body = '<div class="quiz-options" role="radiogroup" aria-label="Alternativas">' + it.options.map((o, i) => {
        let cls = '';
        if (answered && i === it.correctIndex) cls = ' correct';
        else if (answered && i === q.selected) cls = ' wrong';
        else if (!answered && i === q.selected) cls = ' selected';
        return '<button type="button" class="quiz-opt' + cls + '" role="radio" aria-checked="' + (i === q.selected) + '" data-action="quiz-select" data-i="' + i + '"' + (answered ? ' disabled' : '') + (i === 0 ? ' data-quiz-focus' : '') + '>' +
          '<span class="quiz-letter">' + 'ABCDEF'[i] + '</span>' + U.esc(o) + '</button>';
      }).join('') + '</div>' +
        (answered
          ? '<div class="quiz-feedback ' + (q.selected === it.correctIndex ? 'ok' : 'bad') + '" role="status"><b>' + (q.selected === it.correctIndex ? 'Correto!' : 'Incorreto. A resposta certa é a ' + 'ABCDEF'[it.correctIndex] + '.') + '</b>' +
            (it.explanation ? '<p>' + U.esc(it.explanation) + '</p>' : '') + '</div>' +
            '<div class="quiz-actions"><button type="button" class="btn btn-primary" data-action="quiz-next" data-quiz-focus>' + (q.i < q.items.length - 1 ? 'Próxima pergunta' : 'Ver resultado') + '</button></div>'
          : '<div class="quiz-actions"><button type="button" class="btn btn-primary" data-action="quiz-confirm"' + (q.selected == null ? ' disabled' : '') + '>Confirmar resposta</button></div>');
    }
    return '<section class="card quiz" tabindex="-1">' +
      '<div class="quiz-head"><span class="tag tag-primary">' + MODE[q.mode] + '</span><span class="muted num">Pergunta ' + (q.i + 1) + ' de ' + q.items.length + '</span>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-action="quiz-exit">Sair</button></div>' +
      '<div class="bar"><span style="--p:' + pct / 100 + '"></span></div>' +
      (topic ? '<p class="quiz-topic">' + U.esc(topic.name) + '</p>' : '') +
      '<h2 class="quiz-q">' + U.esc(it.text) + '</h2>' + body + '</section>';
  }

  function renderResult(p) {
    const q = state.quiz;
    const res = q.summary.results.slice().sort((a, b) => a.correct / a.total - b.correct / b.total);
    const c = res.reduce((s, r) => s + r.correct, 0), t = res.reduce((s, r) => s + r.total, 0);
    const pct = U.pct(c, t);
    const rows = res.map((r) => {
      const topic = E.topic(p, r.topicId);
      const ratio = r.correct / r.total;
      return '<div class="result-row"><div class="goal-line"><span style="color:var(--text);font-weight:600">' + U.esc(topic ? topic.name : 'Conteúdo removido') + '</span><span class="num">' + Math.round(ratio * 100) + '%</span></div>' +
        '<div class="bar' + (ratio >= 0.8 ? ' ok' : '') + '"><span style="--p:' + ratio + '"></span></div>' +
        '<p class="hint">' + U.esc(recommendation(topic ? topic.name : 'este conteúdo', ratio)) + '</p></div>';
    }).join('');
    let review = '';
    if (q.mode !== 'self') {
      review = '<section class="card"><div class="card-head"><h2>Correção</h2></div><div class="list">' + q.items.map((it, i) => {
        const okA = !!q.answers[i];
        return '<div class="row"><span class="tag ' + (okA ? 'tag-success' : 'tag-danger') + '">' + (okA ? 'Acertou' : 'Errou') + '</span><div class="row-main"><div class="row-title">' + U.esc(it.text) + '</div>' +
          (q.mode === 'ai' ? '<div class="row-meta">Resposta certa: ' + U.esc(it.options[it.correctIndex]) + '</div>' : '<div class="row-meta">Resposta: ' + U.esc(it.answer) + '</div>') +
          (it.explanation ? '<div class="row-meta">' + U.esc(it.explanation) + '</div>' : '') + '</div></div>';
      }).join('') + '</div></section>';
    }
    return '<div class="stack"><section class="card quiz" tabindex="-1"><div class="ring-row">' +
      '<div class="ring" style="--p:' + pct + '" role="img" aria-label="Resultado: ' + pct + '%"><div><div><b>' + pct + '%</b><span>' + (q.mode === 'self' ? 'de domínio' : 'de acertos') + '</span></div></div></div>' +
      '<div><h2 data-quiz-focus tabindex="-1">Resultado: ' + MODE[q.mode] + '</h2><p class="muted" style="margin-top:4px">' +
      (q.mode === 'self' ? 'A autoavaliação mostra como você se sente em cada conteúdo. Ela não substitui exercícios, mas ajuda a decidir o que revisar.' : c + ' de ' + t + ' corretas.') + '</p>' +
      (q.summary.rebuilt ? '<p class="goal-note" style="margin:10px 0 0">' + ui.icon('week', 'ic-sm') + '<span>Prioridades atualizadas: o cronograma a partir de hoje foi reorganizado com base neste resultado.</span></p>' : '') +
      '</div></div></section>' +
      '<section class="card"><div class="card-head"><h2>Conteúdos com maior dificuldade e revisões recomendadas</h2></div>' + rows + '</section>' + review +
      '<div class="quiz-actions"><button type="button" class="btn btn-secondary" data-action="quiz-exit">Voltar aos simulados</button>' +
      '<a class="btn btn-primary" href="#/preparacao/' + p.id + '/cronograma">Ver cronograma</a></div></div>';
  }

  function renderHome(p) {
    const aiOn = AI_ENABLED && !!SF.ai;
    const st = aiOn ? SF.ai.cached() : null;
    if (aiOn && !st) SF.ai.status().then(() => { if (/^#\/preparacao\/[^/]+\/simulados/.test(location.hash) && !state.quiz) SF.render(); });
    const topicChecks = p.topics.map((t) => '<label class="check-line"><input type="checkbox" name="ai-topic" value="' + t.id + '" checked><span>' + U.esc(t.name) + '</span></label>').join('');
    let aiBody;
    if (state.aiLoading) aiBody = '<p class="muted" role="status">Gerando perguntas sobre os seus conteúdos…</p>';
    else if (!st) aiBody = '<p class="muted" role="status">Verificando se há um servidor de IA configurado…</p>';
    else if (!st.available) {
      aiBody = '<p class="muted">' + U.esc(st.reason) + ' Para gerar perguntas automaticamente, o app precisa de um pequeno servidor que guarde a chave da API com segurança. A chave nunca fica no navegador. Veja a seção "Integração com IA" no README.</p>' +
        '<button type="button" class="btn btn-secondary" disabled>' + ui.icon('target') + 'IA não configurada</button>';
    } else {
      aiBody = '<form id="ai-form" class="stack" style="gap:12px"><div class="chip-wrap">' + topicChecks + '</div>' +
        '<div class="form-grid"><div class="field"><label for="ai-count">Quantidade de perguntas</label><select class="select" id="ai-count">' +
        [5, 10, 15].map((n) => '<option value="' + n + '"' + (n === 10 ? ' selected' : '') + '>' + n + ' perguntas</option>').join('') + '</select></div></div>' +
        (state.aiError ? '<p class="form-error">' + U.esc(state.aiError) + '</p>' : '') +
        '<div><button type="button" class="btn btn-primary" data-action="quiz-ai" data-plan="' + p.id + '">' + ui.icon('target') + 'Gerar perguntas com IA</button></div>' +
        '<p class="hint">As perguntas são pedidas só sobre os conteúdos marcados. Respostas fora da lista são descartadas.</p></form>';
    }

    const byTopic = p.topics.map((t) => {
      const list = p.questions.filter((q) => q.topicId === t.id);
      return list.length ? '<div class="own-group"><p class="today-label">' + U.esc(t.name) + ' · ' + list.length + '</p>' + list.map((q) =>
        '<div class="row"><div class="row-main"><div class="row-title">' + U.esc(q.question) + '</div><div class="row-meta">' + U.esc(q.answer.length > 90 ? q.answer.slice(0, 90) + '…' : q.answer) + '</div></div>' +
        '<div class="row-actions"><button type="button" class="icon-btn" data-action="own-edit" data-plan="' + p.id + '" data-q="' + q.id + '" aria-label="Editar pergunta">' + ui.icon('edit') + '</button>' +
        '<button type="button" class="icon-btn danger" data-action="own-delete" data-plan="' + p.id + '" data-q="' + q.id + '" aria-label="Excluir pergunta">' + ui.icon('trash') + '</button></div></div>').join('') + '</div>' : '';
    }).join('');

    const weak = E.priorities(p).filter((x) => x.mastery != null && x.mastery < 0.8).sort((a, b) => a.mastery - b.mastery);
    const weakCard = '<section class="card"><div class="card-head"><h2>Assuntos com maior dificuldade</h2></div>' +
      (weak.length ? '<div class="list">' + weak.map((x) => '<div class="row"><div class="countdown ' + (x.mastery < 0.5 ? 'soon' : 'near') + '"><b>' + Math.round(x.mastery * 100) + '%</b><span>domínio</span></div>' +
        '<div class="row-main"><div class="row-title">' + U.esc(x.topic.name) + '</div><div class="row-meta">' + U.esc(recommendation(x.topic.name, x.mastery)) + '</div></div></div>').join('') + '</div>'
        : '<p class="empty-sm">' + (p.quizzes.length || p.tasks.some((t) => t.score) ? 'Nenhum conteúdo abaixo de 80% de domínio. Continue revisando!' : 'Faça um simulado ou registre os acertos dos exercícios para descobrir onde focar.') + '</p>') + '</section>';

    const history = p.quizzes.slice().reverse().slice(0, 10).map((qz) => {
      const c = qz.results.reduce((s, r) => s + r.correct, 0), t = qz.results.reduce((s, r) => s + r.total, 0);
      const d = new Date(qz.at);
      return '<div class="row"><div class="row-main"><div class="row-title">' + MODE[qz.mode] + '</div><div class="row-meta">' + d.toLocaleDateString('pt-BR') + ' às ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) + ' · ' + U.plural(qz.results.length, 'conteúdo', 'conteúdos') + '</div></div><b class="num">' + U.pct(c, t) + '%</b></div>';
    }).join('');

    const selfCard = '<section class="card"><div class="card-head"><h2>Autoavaliação</h2><span class="tag">' + U.plural(p.topics.length * 3, 'pergunta', 'perguntas') + '</span></div>' +
      '<p class="muted" style="margin-bottom:14px">Responda com sinceridade como você está em cada conteúdo. Leva uns 2 minutos e funciona sem internet.</p>' +
      '<button type="button" class="btn btn-primary" data-action="quiz-self" data-plan="' + p.id + '">' + ui.icon('check') + 'Começar autoavaliação</button></section>';
    return (aiOn
      ? '<div class="grid grid-2 quiz-grid">' + selfCard +
        '<section class="card"><div class="card-head"><h2>Perguntas com IA</h2>' + (st && st.available ? '<span class="tag tag-success">Disponível</span>' : '<span class="tag">Opcional</span>') + '</div>' + aiBody + '</section>' +
        '</div>'
      : selfCard) +
      '<section class="card" style="margin-top:16px"><div class="card-head"><h2>Minhas perguntas</h2><span class="muted" style="font-size:13px">' + U.plural(p.questions.length, 'pergunta', 'perguntas') + '</span></div>' +
      '<p class="muted" style="margin-bottom:12px">Cadastre perguntas do seu material (lista, livro, provas antigas) com a resposta. O StudyFlow pergunta, mostra a resposta e registra seus acertos.</p>' +
      '<div class="quiz-actions" style="justify-content:flex-start;margin-bottom:8px"><button type="button" class="btn btn-secondary" data-action="own-new" data-plan="' + p.id + '">' + ui.icon('plus') + 'Adicionar pergunta</button>' +
      '<button type="button" class="btn btn-primary" data-action="quiz-own" data-plan="' + p.id + '"' + (p.questions.length ? '' : ' disabled') + '>' + ui.icon('target') + 'Praticar minhas perguntas</button></div>' +
      byTopic + '</section>' +
      '<div class="grid grid-2" style="margin-top:16px">' + weakCard +
      '<section class="card"><div class="card-head"><h2>Histórico de simulados</h2></div>' + (history ? '<div class="list">' + history + '</div>' : '<p class="empty-sm">Nenhum simulado feito ainda.</p>') + '</section></div>';
  }

  function ownForm(p, q) {
    const cur = q || { topicId: E.priorities(p)[0].topic.id, question: '', answer: '', explanation: '' };
    ui.modal({
      title: q ? 'Editar pergunta' : 'Nova pergunta',
      submitLabel: q ? 'Salvar' : 'Adicionar pergunta',
      body: '<div class="form-grid">' +
        ui.select({ label: 'Conteúdo', name: 'topicId', value: cur.topicId, full: true, options: p.topics.map((t) => ({ value: t.id, label: t.name })) }) +
        ui.field({ label: 'Pergunta', name: 'question', type: 'textarea', value: cur.question, required: true, full: true, attrs: 'maxlength="500" rows="3" autofocus' }) +
        ui.field({ label: 'Resposta', name: 'answer', type: 'textarea', value: cur.answer, required: true, full: true, attrs: 'maxlength="1000" rows="3"' }) +
        ui.field({ label: 'Explicação', name: 'explanation', type: 'textarea', value: cur.explanation, full: true, hint: 'Por que essa é a resposta. Aparece na correção.', attrs: 'maxlength="1000" rows="2"' }) + '</div>',
      onSubmit(form) {
        const f = form.elements;
        const vals = { topicId: f.topicId.value, question: f.question.value.trim(), answer: f.answer.value.trim(), explanation: f.explanation.value.trim() };
        const errors = {};
        if (!E.topic(p, vals.topicId)) errors.topicId = 'Escolha um conteúdo.';
        if (!vals.question) errors.question = 'Escreva a pergunta.';
        if (!vals.answer) errors.answer = 'Escreva a resposta.';
        if (!ui.setErrors(form, errors)) return false;
        if (q) SF.commit(() => { Object.assign(q, vals); }, { toast: 'Pergunta atualizada.' });
        else SF.commit(() => { p.questions.push(Object.assign({ id: U.uid() }, vals)); }, { toast: 'Pergunta adicionada.' });
      }
    });
  }

  Object.assign(SF.actions, {
    'quiz-self'(el) { const p = E.get(el.dataset.plan); if (p) start(p, 'self', selfItems(p)); },
    'quiz-own'(el) { const p = E.get(el.dataset.plan); if (p) start(p, 'own', ownItems(p)); },
    'quiz-ai'(el) {
      const p = E.get(el.dataset.plan);
      if (!p || !AI_ENABLED || !SF.ai) return;
      const ids = [...document.querySelectorAll('#ai-form input[name="ai-topic"]:checked')].map((i) => i.value);
      startAI(p, ids, Number(document.getElementById('ai-count').value));
    },
    'quiz-answer'(el) { answer(Number(el.dataset.v)); },
    'quiz-reveal'() { state.quiz.revealed = true; SF.render(); focusQuiz(); },
    'quiz-select'(el) { state.quiz.selected = Number(el.dataset.i); SF.render(); const b = document.querySelector('[data-action="quiz-confirm"]'); if (b) b.focus(); },
    'quiz-confirm'() {
      const q = state.quiz;
      if (q.selected == null) return;
      q.answers[q.i] = q.selected === q.items[q.i].correctIndex ? 1 : 0;
      q.revealed = true;
      SF.render(); focusQuiz();
    },
    'quiz-next'() {
      const q = state.quiz;
      if (q.i < q.items.length - 1) { q.i++; q.revealed = false; q.selected = null; SF.render(); focusQuiz(); } else finish();
    },
    'quiz-exit'() {
      const q = state.quiz;
      if (q && !q.finished && q.answers.length) {
        ui.confirm({ title: 'Sair do simulado?', message: 'As respostas deste simulado não serão salvas.', confirmLabel: 'Sair', onConfirm() { state.quiz = null; SF.render(); } });
        return;
      }
      state.quiz = null; SF.render();
    },
    'own-new'(el) { const p = E.get(el.dataset.plan); if (p) ownForm(p, null); },
    'own-edit'(el) { const p = E.get(el.dataset.plan); const q = p && p.questions.find((x) => x.id === el.dataset.q); if (q) ownForm(p, q); },
    'own-delete'(el) {
      const p = E.get(el.dataset.plan);
      if (p) SF.commit(() => { p.questions = p.questions.filter((x) => x.id !== el.dataset.q); }, { undo: 'Pergunta excluída.' });
    }
  });

  SF.prepQuiz = {
    state,
    render(p) {
      if (state.quiz && state.quiz.planId !== p.id) state.quiz = null;
      if (state.quiz) return state.quiz.finished ? renderResult(p) : renderRunner(p);
      return renderHome(p);
    }
  };
})();

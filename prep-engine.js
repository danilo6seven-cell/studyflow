/* StudyFlow — motor do "Planejamento para Provas".
   Algoritmo determinístico que roda no navegador (não usa IA nem internet):
   distribui os conteúdos nos dias disponíveis, prioriza os mais difíceis e os de menor domínio,
   alterna estudo / exercícios / revisão, reserva simulado e descanso e respeita o tempo diário. */
(function () {
  'use strict';

  const SF = window.SF, U = SF.u;
  const E = {};
  SF.prep = E;

  E.COUNTED = ['study', 'practice', 'review', 'simulado'];
  E.KIND = {
    study: { label: 'Estudo', icon: 'book' },
    practice: { label: 'Exercícios', icon: 'edit' },
    review: { label: 'Revisão', icon: 'copy' },
    simulado: { label: 'Simulado', icon: 'target' },
    rest: { label: 'Descanso', icon: 'clock' },
    pause: { label: 'Pausa', icon: 'clock' }
  };
  E.DIFF = { 1: 'Fácil', 2: 'Médio', 3: 'Difícil' };
  E.STATUS = { '': 'Não informado', good: 'Vou bem na matéria', ok: 'Mais ou menos', struggling: 'Estou com dificuldade' };
  E.WEEKDAYS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

  const r5 = (m) => Math.round(m / 5) * 5;
  const counted = (t) => E.COUNTED.includes(t.kind);

  E.plans = () => SF.data.prepPlans || (SF.data.prepPlans = []);
  E.get = (id) => E.plans().find((p) => p.id === id) || null;
  E.topic = (p, id) => p.topics.find((t) => t.id === id) || null;
  E.daysLeft = (p) => U.diffDays(U.today(), p.examDate);

  /* ---------- domínio de cada conteúdo (a partir de exercícios, simulados e autoavaliações) ---------- */
  E.evidence = function (p, topicId) {
    const ev = [];
    p.tasks.forEach((t) => {
      if (t.done && t.score && t.topicId === topicId) ev.push({ ratio: t.score.correct / t.score.total, at: t.doneAt || 0 });
    });
    p.quizzes.forEach((q) => q.results.forEach((r) => {
      if (r.topicId === topicId) ev.push({ ratio: r.correct / r.total, at: q.at });
    }));
    return ev.sort((a, b) => a.at - b.at);
  };
  /* Média das 3 evidências mais recentes (0 a 1) ou null se ainda não há dados */
  E.mastery = function (p, topicId) {
    const ev = E.evidence(p, topicId).slice(-3);
    return ev.length ? ev.reduce((s, x) => s + x.ratio, 0) / ev.length : null;
  };
  /* Peso de prioridade: dificuldade + "mais difícil para mim" + baixo domínio + situação na matéria */
  E.weight = function (p, t) {
    let w = t.difficulty + (t.hard ? 1.5 : 0);
    const m = E.mastery(p, t.id);
    if (m != null) w *= 1.6 - m;
    if (p.status === 'struggling') w += 0.5;
    return w;
  };
  E.priorities = function (p) {
    return p.topics.map((t) => ({ topic: t, weight: E.weight(p, t), mastery: E.mastery(p, t.id) }))
      .sort((a, b) => b.weight - a.weight);
  };

  /* ---------- dias disponíveis ---------- */
  E.availableDays = function (p, from) {
    const out = [];
    for (let d = from; d < p.examDate; d = U.addDays(d, 1)) {
      if (p.weekdays.includes(U.weekdayIndex(d))) out.push(d);
    }
    return out;
  };

  /* Quanto da preparação priorizar em exercícios, conforme a meta (objetivo, não garantia) */
  function practiceBias(p) {
    if (p.targetGrade == null) return 0;
    const r = p.targetGrade / p.maxGrade;
    return r >= 0.85 ? 0.1 : r >= 0.7 ? 0.05 : 0;
  }

  function mk(date, kind, topicId, minutes, title, detail) {
    return { id: U.uid(), date, kind, topicId: topicId || null, minutes, title, detail: detail || '', done: false, doneAt: null, score: null };
  }

  /* Divide "total" minutos pelas proporções, em múltiplos de 5 e com no mínimo 10 min por parte.
     O arredondamento é ajustado na maior parte para a soma bater exatamente. */
  function split(total, shares) {
    const parts = shares.map((s) => Math.max(10, r5(total * s)));
    let diff = total - parts.reduce((a, b) => a + b, 0);
    while (diff !== 0) {
      const i = diff > 0 ? parts.indexOf(Math.max.apply(null, parts)) : parts.lastIndexOf(Math.max.apply(null, parts));
      const step = diff > 0 ? Math.min(diff, 5) : -Math.min(-diff, 5, parts[i] - 10);
      if (step === 0) break;
      parts[i] += step; diff -= step;
    }
    return parts;
  }

  /* Bloco de um conteúdo: estudo → exercícios → revisão (proporções mudam na 1ª vez e conforme a meta).
     Blocos curtos (< 35 min) ficam com só 2 atividades para não picotar o tempo. */
  function topicBlock(p, date, t, minutes, first) {
    const bias = practiceBias(p);
    const hard = t.difficulty === 3 || t.hard;
    const name = t.name;
    const study = (m) => mk(date, 'study', t.id, m, (first ? 'Estudar ' : 'Aprofundar ') + name,
      first ? 'Leia a teoria no seu material, faça um resumo com os pontos principais e anote as dúvidas.'
        : 'Releia seu resumo e estude de novo os pontos em que você errou ou teve dúvida.');
    const practice = (m) => mk(date, 'practice', t.id, m, 'Exercícios de ' + name,
      (hard ? 'Comece por exemplos resolvidos e depois tente sozinho(a). ' : '') +
      'Use a lista do(a) professor(a), o livro ou provas anteriores. Ao concluir, registre quantas acertou.');
    const review = (m) => mk(date, 'review', t.id, m, 'Revisar erros de ' + name, 'Refaça as questões que errou e anote o motivo de cada erro.');

    if (minutes < 20) return [first ? study(minutes) : practice(minutes)];
    if (minutes < 35) {
      if (first) { const [a, b] = split(minutes, [0.55, 0.45]); return [study(a), practice(b)]; }
      const [a, b] = split(minutes, [0.65, 0.35]); return [practice(a), review(b)];
    }
    const sh = first ? [0.5 - bias, 0.35 + bias, 0.15] : [0.25 - bias, 0.55 + bias, 0.2];
    const [a, b, c] = split(minutes, sh);
    return [study(a), practice(b), review(c)];
  }

  /* ---------- geração / reorganização ----------
     Mantém as tarefas concluídas e redistribui todo o resto a partir de hoje.
     Retorna { tasks, info } ou { error }. */
  E.build = function (p, today) {
    today = today || U.today();
    const M = p.dailyMinutes;
    const doneTasks = p.tasks.filter((t) => t.done);
    const doneOn = (d) => doneTasks.filter((t) => t.date === d && counted(t)).reduce((s, t) => s + t.minutes, 0);

    let days = E.availableDays(p, today).map((d) => ({ date: d, cap: M - doneOn(d), role: 'study' })).filter((x) => x.cap >= 15);
    if (!days.length) {
      return { error: E.daysLeft(p) <= 0
        ? 'A data da prova já chegou. Não há dias para planejar.'
        : 'Nenhum dos dias escolhidos para estudar cai antes da prova. Marque mais dias da semana.' };
    }
    if (!p.topics.length) return { error: 'Cadastre pelo menos um conteúdo.' };

    /* Papéis dos dias */
    const n = days.length;
    if (n === 1) days[0].role = 'only';
    else if (n === 2) { days[0].role = 'study'; days[1].role = 'simfinal'; }
    else {
      days[n - 1].role = 'final';
      days[n - 2].role = 'simulado';
      // Descanso: depois de 6 dias seguidos de estudo, o 7º vira descanso
      let streak = 0;
      for (let i = 0; i < n - 2; i++) {
        const adj = i > 0 && U.diffDays(days[i - 1].date, days[i].date) === 1;
        streak = adj ? streak + 1 : 1;
        if (streak === 7) { days[i].role = 'rest'; streak = 0; }
      }
      // Garante pelo menos um dia de estudo
      if (!days.some((d) => d.role === 'study')) days[0].role = 'study';
    }

    const pri = E.priorities(p);
    const weightOf = {};
    pri.forEach((x) => { weightOf[x.topic.id] = x.weight; });
    const sumW = pri.reduce((s, x) => s + x.weight, 0);

    /* Necessidade de cada conteúdo: participação ideal do tempo total menos o que já foi feito */
    const studyDays = days.filter((d) => d.role === 'study');
    const R = studyDays.reduce((s, d) => s + d.cap, 0);
    const doneMin = {}, studied = new Set(), lastDate = {}, lastSpaced = {};
    p.topics.forEach((t) => { doneMin[t.id] = 0; });
    doneTasks.forEach((t) => {
      if (t.topicId && doneMin[t.topicId] != null && counted(t)) {
        doneMin[t.topicId] += t.minutes;
        if (t.kind === 'study') studied.add(t.topicId);
        if (!lastDate[t.topicId] || t.date > lastDate[t.topicId]) lastDate[t.topicId] = t.date;
      }
    });
    const doneAll = Object.values(doneMin).reduce((s, x) => s + x, 0);
    const need = {};
    p.topics.forEach((t) => {
      need[t.id] = Math.max(0, (weightOf[t.id] / sumW) * (doneAll + R) - doneMin[t.id]);
      if (!studied.has(t.id)) need[t.id] = Math.max(need[t.id], Math.min(30, R / p.topics.length)); // todo conteúdo é visto ao menos uma vez
    });
    const sumNeed = Object.values(need).reduce((s, x) => s + x, 0) || 1;
    Object.keys(need).forEach((k) => { need[k] = (need[k] / sumNeed) * R; });

    const perDay = Math.min(3, Math.max(1, Math.ceil(p.topics.length / Math.max(1, studyDays.length))));
    const tasks = [];
    let prevTopics = [];
    const topBy = (k) => pri.slice(0, k).map((x) => x.topic);
    const simDate = (days.find((d) => d.role === 'simulado' || d.role === 'simfinal') || {}).date;

    days.forEach((day) => {
      const d = day.date, cap = day.cap;
      if (day.role === 'rest') {
        tasks.push(mk(d, 'rest', null, 0, 'Dia de descanso', 'Você estudou vários dias seguidos. Descansar ajuda a memorizar o que estudou.'));
        return;
      }
      if (day.role === 'simulado') {
        const sim = Math.max(15, r5(cap * 0.65));
        tasks.push(mk(d, 'simulado', null, sim, 'Simulado com todos os conteúdos', 'Resolva questões de todos os conteúdos da prova com o tempo marcado, sem consultar. Pode usar a aba Simulados. Ao concluir, registre quantas acertou.'));
        if (cap - sim >= 10) tasks.push(mk(d, 'review', null, cap - sim, 'Corrigir o simulado', 'Confira as respostas e anote os conteúdos em que mais errou.'));
        return;
      }
      if (day.role === 'final' || day.role === 'simfinal' || day.role === 'only') {
        let budget = day.role === 'final' ? Math.min(cap, Math.max(20, r5(M * 0.6))) : cap;
        if (day.role === 'simfinal' || day.role === 'only') {
          const sim = Math.max(10, r5(budget * 0.4));
          tasks.push(mk(d, 'simulado', null, sim, 'Mini simulado', 'Resolva algumas questões de cada conteúdo, com tempo marcado. Ao concluir, registre quantas acertou.'));
          budget -= sim;
        } else if (simDate) {
          tasks.push(mk(d, 'review', null, 15, 'Revisar os erros do simulado', 'Releia os erros anotados e as explicações.'));
          budget -= 15;
        }
        const tops = topBy(Math.min(3, Math.max(1, Math.floor(budget / 15))));
        if (budget >= 10) {
          const parts = tops.length > 1 ? split(budget, tops.map(() => 1 / tops.length)) : [budget];
          tops.forEach((t, i) => tasks.push(mk(d, 'review', t.id, parts[i], 'Revisão geral: ' + t.name, 'Releia o resumo e refaça 2 ou 3 exercícios que você errou antes.')));
        }
        if (day.role !== 'study') tasks.push(mk(d, 'rest', null, 0, 'Descanse e durma bem', 'Véspera da prova: nada de conteúdo novo. Um bom descanso faz diferença.'));
        return;
      }

      /* Dia de estudo */
      let avail = cap;
      // Pausas para não sobrecarregar: 10 min a cada hora (a partir de 1h30)
      const nPause = cap >= 90 ? Math.floor((cap - 1) / 60) : 0;
      avail -= nPause * 10;
      // Revisão espaçada: algo estudado 1 a 3 dias antes e que não foi revisado nos últimos 2 dias (rodízio)
      let spaced = null;
      if (cap >= 45) {
        const cands = p.topics.filter((t) => lastDate[t.id] && U.diffDays(lastDate[t.id], d) >= 1 && U.diffDays(lastDate[t.id], d) <= 3 &&
          (!lastSpaced[t.id] || U.diffDays(lastSpaced[t.id], d) > 2));
        cands.sort((a, b) => weightOf[b.id] - weightOf[a.id]);
        spaced = cands[0] || null;
      }
      const spacedMin = spaced ? Math.max(10, r5(cap * 0.12)) : 0;
      avail -= spacedMin;
      if (spaced) lastSpaced[spaced.id] = d;

      // Escolhe os conteúdos do dia (no mínimo 25 min cada): maior necessidade, evitando repetir o de ontem
      let k = Math.min(perDay, Math.max(1, Math.floor(avail / 25)));
      let cand = p.topics.slice().sort((a, b) => need[b.id] - need[a.id] || weightOf[b.id] - weightOf[a.id]);
      const fresh = cand.filter((t) => !prevTopics.includes(t.id) && need[t.id] > 5);
      if (fresh.length >= k) cand = fresh.concat(cand.filter((t) => !fresh.includes(t)));
      if (spaced) cand = cand.filter((t) => t.id !== spaced.id).concat(spaced); // não revisar e estudar o mesmo no dia
      const chosen = cand.slice(0, k);
      const sumN = chosen.reduce((s, t) => s + Math.max(need[t.id], 1), 0);

      if (spaced) tasks.push(mk(d, 'review', spaced.id, spacedMin, 'Revisão rápida: ' + spaced.name, 'Releia seu resumo e tente lembrar os pontos principais antes de olhar.'));
      let left = avail, pausesLeft = nPause;
      chosen.forEach((t, i) => {
        const rest = chosen.length - 1 - i; // conteúdos que ainda vão receber tempo
        const m = rest === 0 ? left : Math.min(left - 25 * rest, Math.max(25, r5(avail * Math.max(need[t.id], 1) / sumN)));
        left -= m;
        const block = topicBlock(p, d, t, m, !studied.has(t.id));
        block.forEach((b, j) => {
          tasks.push(b);
          // pausa entre blocos (ou no meio, se houver um só conteúdo)
          const between = chosen.length > 1 ? (j === 2 && i < chosen.length - 1) : (j === 0 || j === 1);
          if (pausesLeft > 0 && between) { tasks.push(mk(d, 'pause', null, 10, 'Pausa de 10 minutos', 'Levante, beba água e descanse a vista.')); pausesLeft--; }
        });
        need[t.id] = Math.max(0, need[t.id] - m);
        studied.add(t.id);
        lastDate[t.id] = d;
      });
      for (; pausesLeft > 0; pausesLeft--) tasks.push(mk(d, 'pause', null, 10, 'Pausa de 10 minutos', 'Levante, beba água e descanse a vista.'));
      prevTopics = chosen.map((t) => t.id);
    });

    return {
      tasks: doneTasks.concat(tasks),
      info: {
        days: n,
        studyDays: studyDays.length,
        restDays: days.filter((x) => x.role === 'rest').length,
        simulado: simDate || null,
        minutes: tasks.filter(counted).reduce((s, t) => s + t.minutes, 0)
      }
    };
  };

  /* Aplica o resultado no plano (usar dentro de SF.commit) */
  E.apply = function (p, result) {
    p.tasks = result.tasks;
    p.generatedAt = Date.now();
  };

  /* Conteúdos que não couberam no cronograma (nenhuma tarefa, feita ou planejada) */
  E.uncovered = (p) => p.topics.filter((t) => !p.tasks.some((x) => x.topicId === t.id && E.COUNTED.includes(x.kind)));

  /* ---------- acompanhamento ---------- */
  E.overdue = (p) => p.tasks.filter((t) => counted(t) && !t.done && t.date < U.today());
  E.stats = function (p) {
    const c = p.tasks.filter(counted);
    const done = c.filter((t) => t.done);
    const totalMin = c.reduce((s, t) => s + t.minutes, 0);
    const doneMin = done.reduce((s, t) => s + t.minutes, 0);
    const studied = p.topics.filter((t) => done.some((x) => x.topicId === t.id && (x.kind === 'study' || x.kind === 'practice')));
    let corr = 0, tot = 0;
    p.tasks.forEach((t) => { if (t.done && t.score) { corr += t.score.correct; tot += t.score.total; } });
    let qc = 0, qt = 0;
    p.quizzes.filter((q) => q.mode !== 'self').forEach((q) => q.results.forEach((r) => { qc += r.correct; qt += r.total; }));
    return {
      pct: U.pct(doneMin, totalMin), doneMin, totalMin,
      tasksDone: done.length, tasksTotal: c.length,
      studied, pending: p.topics.filter((t) => !studied.includes(t)),
      exercises: tot ? { correct: corr, total: tot, pct: U.pct(corr, tot) } : null,
      quiz: qt ? { correct: qc, total: qt, pct: U.pct(qc, qt) } : null,
      overdue: E.overdue(p).length,
      daysLeft: E.daysLeft(p)
    };
  };
})();

/* StudyFlow — integração opcional com IA para gerar perguntas de simulado.

   O navegador NUNCA guarda nem envia chave de API. Ele só conversa com um servidor próprio,
   no mesmo endereço do app, que é quem guarda a chave e chama o provedor de IA:

     GET  api/ai/status     → { "available": true, "provider": "nome" }
     POST api/ai/questions  ← { "subject": "...", "topics": [{ "id": "...", "name": "..." }], "count": 8, "language": "pt-BR" }
                            → { "questions": [{ "topicId": "...", "question": "...", "options": ["a","b","c","d"],
                                                "correctIndex": 0, "explanation": "..." }] }

   Na Vercel, quem responde é a função api/ai.mjs (Gemini, plano grátis), que só diz "available: true"
   quando a GEMINI_API_KEY está configurada. Localmente, server/server.mjs faz o mesmo com a Anthropic.
   Sem servidor (serve.ps1 ou file://), o app mostra que a IA não está configurada e oferece os
   simulados que funcionam sem IA. */
(function () {
  'use strict';

  const SF = window.SF;
  const BASE = 'api/ai/';
  let cache = null; // { available, reason }

  function withTimeout(promise, ms) {
    return Promise.race([promise, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
  }

  async function status(force) {
    if (cache && !force) return cache;
    if (location.protocol === 'file:') {
      cache = { available: false, reason: 'O app foi aberto direto do arquivo (file://). A IA precisa de um servidor.' };
      return cache;
    }
    try {
      const res = await withTimeout(fetch(BASE + 'status', { headers: { Accept: 'application/json' }, cache: 'no-store' }), 4000);
      if (!res.ok) throw new Error('http ' + res.status);
      const body = await res.json();
      cache = body && body.available === true
        ? { available: true, provider: String(body.provider || '') }
        : { available: false, reason: 'O servidor deste app não tem IA configurada.' };
    } catch (e) {
      cache = { available: false, reason: 'Nenhum servidor de IA configurado para este app.' };
    }
    return cache;
  }

  /* Valida a resposta: só aceita perguntas dos conteúdos enviados (nada inventado fora da lista) */
  function validate(questions, topics) {
    const ids = new Set(topics.map((t) => t.id));
    return (Array.isArray(questions) ? questions : []).filter((q) =>
      q && ids.has(q.topicId) && typeof q.question === 'string' && q.question.trim() &&
      Array.isArray(q.options) && q.options.length >= 2 && q.options.length <= 6 && q.options.every((o) => typeof o === 'string' && o.trim()) &&
      Number.isInteger(q.correctIndex) && q.correctIndex >= 0 && q.correctIndex < q.options.length
    ).map((q) => ({
      topicId: q.topicId,
      question: q.question.trim().slice(0, 600),
      options: q.options.map((o) => o.trim().slice(0, 300)),
      correctIndex: q.correctIndex,
      explanation: typeof q.explanation === 'string' ? q.explanation.trim().slice(0, 1200) : ''
    }));
  }

  async function generateQuestions(subject, topics, count) {
    const st = await status();
    if (!st.available) throw new Error(st.reason);
    const res = await withTimeout(fetch(BASE + 'questions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ subject, topics: topics.map((t) => ({ id: t.id, name: t.name })), count, language: 'pt-BR' })
    }), 60000);
    const body = await res.json().catch(() => null);
    if (!res.ok) {
      const msg = body && typeof body.error === 'string' ? body.error.slice(0, 300) : '';
      throw new Error(msg || 'O servidor de IA respondeu com erro (' + res.status + ').');
    }
    const qs = validate(body && body.questions, topics);
    if (!qs.length) throw new Error('A IA não retornou perguntas válidas para os seus conteúdos.');
    return qs;
  }

  SF.ai = { status, generateQuestions, validate, cached: () => cache };
})();

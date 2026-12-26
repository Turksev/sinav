/* İç Hizmet Kanunu. Çevrimdışı çalışma ve değerlendirme, kullanıcı kaydı ders verisinden ayrıdır. */
(() => {
  'use strict';

  const copy = x => typeof structuredClone === 'function'
    ? structuredClone(x) : JSON.parse(JSON.stringify(x));
  const valid = (condition, message = 'Çalışma kaydı geçersiz.') => {
    if (!condition) throw new Error(message);
  };
  const isRecord = x => x !== null && typeof x === 'object' && !Array.isArray(x);
  const string = (x, max) => {
    valid(typeof x === 'string' && x.length <= max);
    return x;
  };
  const id = x => {
    valid(Number.isSafeInteger(x) && x > 0 && x < Number.MAX_SAFE_INTEGER);
    return x;
  };
  const timestamp = x => {
    valid(typeof x === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?$/.test(x)
      && Number.isFinite(Date.parse(x.slice(0,19))));
    return x.slice(0,19);
  };
  const bool = x => {
    valid([true, false, 1, 0].includes(x));
    return Number(x);
  };
  // Local wall time, matching the desktop SQLite records and the calendar shown in the UI.
  function localIso(date) {
    const part = v => String(v).padStart(2, '0');
    return date.getFullYear() + '-' + part(date.getMonth()+1) + '-' + part(date.getDate())
      + 'T' + part(date.getHours()) + ':' + part(date.getMinutes()) + ':' + part(date.getSeconds());
  }
  function schedule(stamp, grade, confidence, prev) {
    const time = new Date(stamp);
    let streak = 0;
    if (grade === 'pending') {
      time.setDate(time.getDate() + 1);
    } else if (grade !== 'ok') {
      time.setMinutes(time.getMinutes() + 10);
    } else {
      const retryToday = prev && !prev.correct && prev.stamp.slice(0, 10) === stamp.slice(0, 10);
      if (!retryToday && confidence === 2) streak = (prev?.streak || 0) + 1;
      const days = retryToday || confidence === 0 ? 1 : confidence === 1 ? 3 :
        streak === 1 ? 7 : streak === 2 ? 15 : 30;
      time.setDate(time.getDate() + days);
      time.setHours(0, 0, 0, 0);
    }
    return {due: localIso(time), streak};
  }

  const written = q => q.kind === 'O' || q.kind === 'B';
  const statuses = new Set(['ok', 'wrong', 'partial', 'blank', 'pending']);
  const flags = new Set(['', 'Uygun', 'Zor', 'Kolay', 'Belirsiz']);
  const pending = () => ['pending', 'Yanıtın anlamını kontrol etmek için ayrıntılı inceleme gerekiyor.'];
  const blank = () => ['blank', 'Bu soruyu boş bıraktın.'];
  function norm(text) {
    return text.toLowerCase().replace(/ı/g, 'i').normalize('NFKD').replace(/\p{M}/gu, '')
      .replace(/(\d)[.,](?=\d)/g, '$1 ondalik ')
      .replace(/(^|[^\p{L}\p{N}_])[−-](?=\d)/gu, '$1eksi ')
      .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  }

  // Only explicit variants from the desktop rubric are graded automatically.
  const variants = {
    'IHK-1B1': {wrong: ['sonuna','arkasina','sonrasina'], partial: ['onune','oncesine']},
    'IHK-1B2': {wrong: ['amir','maiyet','ust','ast','rutbe']},
    'IHK-1B3': {partial: ['astcavus'], wrong: ['astsubay cavus','astsubay kidemli bascavus','cavus']},
    'IHK-1B4': {ok: ['kd yuzbasi'], wrong: ['yuzbasi','binbasi','ustegmen']},
    'IHK-2B1': {ok: ['disiplin','askerligin temeli disiplindir'], wrong: [
      'mutlak itaat','itaat','mutlak itaattir','mutlak itaatir','itaattir','itaatir','emir','emre itaat'
    ]},
    'IHK-2B2': {wrong: ['idari','mali','hukuki']},
    'IHK-2B3': {partial: ['adalet'], wrong: ['tarafsizlik','bitaraflik']},
    'IHK-2B4': {partial: ['ozel'], wrong: ['genel','umumi']},
    'IHK-3B1': {partial: ['zabit','tutanak','tutanakla','bir tutanakla'], ok: ['bir zabitla','zabit ile','bir zabit ile']},
    'IHK-3B2': {partial: ['silsile','emir komuta zinciri','mertebe silsilesi']},
    'IHK-3B3': {partial: ['asgari','asgari olarak'], wrong: ['en fazla','en cok','azami','tam']},
    'IHK-3B4': {partial: ['ozluk dosyasi','ozluk dosyalari','ozluk dosyasinda']}
  };

  function compareRanks(text) {
    if (/\b(?:degil|yok|olma|bulunma|vereme|vermez|yetkisiz|dayanma|gelmez|dogma|edeme|etmez|hatal|yanlis)\w*\b/.test(text))
      return pending();
    if (/^amir(?:lik)? makam (?:ve )?memuriyet(?:ten dogan)? (?:emir verme|emretme) yetkisi ust(?:luk)? rutbe (?:veya|ya da) kidem buyuklugu$/.test(text))
      return ['ok', 'Amirlik ve üstlük için iki ayrı ölçütü doğru ayırdın.'];
    const parts = /^amir(?:lik)? (.+?) ust(?:luk)? (.+)$/.exec(text);
    if (parts && /\b(?:emir|emret\w*)\b/.test(parts[1]) && /\byetki/.test(parts[1])
        && /\b(?:rutbe|kidem)/.test(parts[2]) && parts[1].includes('sicil')
        && !/\b(?:makam|memuriyet)/.test(parts[1])) {
      return ['partial', 'Emir yetkisini yakaladın. Amirlikte makam ve memuriyeti, üstlükte rütbe veya kıdem büyüklüğünü belirt. Sicil, tanımın ölçütü değildir.'];
    }
    return pending();
  }

  function grade(q, answer) {
    const raw = String(answer ?? '').trim();
    if (/^[ \t\n._…-]*$/.test(raw)) return blank();
    const key = q.answer;
    if (!written(q))
      return q.opts.includes(raw) ? [raw === key ? 'ok' : 'wrong', q.why || 'Doğru yanıt ' + key + '.'] : pending();
    const text = norm(raw);
    if (['bilmiyorum','bos','hatirlamiyorum','pas'].includes(text)) return blank();
    if (!text || /[≠<>¬]/.test(raw)) return pending();
    if (text === norm(key)) return ['ok', 'Yanıtın cevap anahtarıyla uyuşuyor.'];
    if (q.id === 'IHK-3O1') {
      const match = /^(?:(?:bence|sanirim) )?(?:(?:en gec|azami|en fazla) )?((?:1|bir) ay(?:dir)?|(?:30|otuz) gun(?:dur)?)(?: olmasi (?:lazim|gerek|gerekiyor)| diye (?:biliyorum|hatirliyorum)| icinde)?$/.exec(text);
      if (match) return match[1].includes('gun')
        ? ['wrong', 'Kanundaki üst süre bir aydır. Ayın gün sayısı değişebilir.']
        : ['ok', 'Üst süreyi kanundaki birimle doğru yazdın.'];
    }
    if (q.id === 'IHK-1O1') return compareRanks(text);
    for (const [status, values] of Object.entries(variants[q.id] || {})) {
      if (!values.includes(text)) continue;
      if (status === 'partial') return [status, 'Kavrama yaklaştın. Boşluğa metindeki “' + key + '” ifadesi gelmeli.'];
      if (status === 'wrong') return [status, 'Aranan ifade “' + key + '”. ' + (q.why || '')];
      return [status, 'Yanıtın metindeki “' + key + '” ifadesini karşılıyor.'];
    }
    return pending();
  }

  function checkItems(data, items) {
    valid(Array.isArray(items) && items.length > 0 && items.length <= 300
      && items.length === new Set(items).size && items.every(key =>
        typeof key === 'string' && Object.hasOwn(data.questions, key)), 'Soru listesi geçersiz.');
    return items.slice();
  }
  function newState() {
    return {runs: [], history: [], drafts: [], comments: [], notebook: {}, bookmark: null,
      curr: [{no:12, stage:1}]};
  }
  function checkDraft(data, run, v, stamp) {
    valid(run && !run.finish && !run.archived, 'Oturum teslim edilmiş veya arşivlenmiş.');
    const {position, confidence} = v;
    valid(Number.isInteger(position) && position >= 0 && position < run.items.length, 'Soru bulunamadı.');
    const q = data.questions[run.items[position]];
    const answer = string(v.answer, 1950).trim(), feedback = v.feedback ?? '';
    valid([-1,0,1,2].includes(confidence) && flags.has(feedback)
      && (!answer || written(q) || q.opts.includes(answer)), 'Geçersiz yanıt.');
    return {run:run.id, position, answer, confidence:answer ? confidence : -1,
      feedback, stamp:timestamp(stamp)};
  }
  function validate(data, sections, raw) {
    const s = newState();
    if (raw == null) return s;
    valid(isRecord(raw) && isRecord(raw.notebook)
      && ['runs','history','drafts','comments'].every(key => Array.isArray(raw[key])));
    if (raw.curr !== undefined) {
      valid(Array.isArray(raw.curr));
      const curr = raw.curr.find(row => row.no === 12);
      valid(curr && Number.isInteger(curr.stage) && curr.stage >= 0 && curr.stage <= 7);
      s.curr[0].stage = curr.stage;
    }
    if (raw.bookmark != null) {
      valid(sections.has(raw.bookmark));
      s.bookmark = raw.bookmark;
    }
    for (const [section, v] of Object.entries(raw.notebook)) {
      valid(sections.has(section) && isRecord(v) && (v.section === undefined || v.section === section));
      s.notebook[section] = {section, complete:bool(v.complete), note:string(v.note, 5000), stamp:timestamp(v.stamp)};
    }
    const byId = new Map(), seen = new Set(), attempted = new Map();
    for (const r of raw.runs) {
      valid(isRecord(r) && !byId.has(r.id));
      const record = {id:id(r.id), name:string(r.name, 90), start:timestamp(r.start),
        finish:r.finish ? timestamp(r.finish) : null, items:checkItems(data, r.items),
        archived:r.archived ? string(r.archived, 1000) : null};
      byId.set(r.id, record);
      s.runs.push(record);
    }
    s.runs.sort((a,b) => b.id - a.id);
    let lastId = 0;
    for (const a of raw.history.slice().sort((a,b) => a.id - b.id)) {
      const r = byId.get(a.run);
      const position = attempted.get(a.run) || 0;
      valid(r && position === a.position && r.items[position] === a.qid && position < r.items.length
        && id(a.id) > lastId && statuses.has(a.grade) && [-1,0,1,2].includes(a.confidence)
        && Number.isSafeInteger(a.streak) && a.streak >= 0);
      const correct = Number(a.grade === 'ok');
      s.history.push({id:a.id, run:r.id, position, qid:a.qid,
        stamp:timestamp(a.stamp), due:timestamp(a.due), streak:a.streak,
        original:bool(a.original ?? correct), correct, confidence:a.confidence,
        answer:string(a.answer, 2000), feedback:string(a.feedback ?? '', 240),
        grade:a.grade, source:string(a.source ?? '', 100), reason:string(a.reason ?? '', 5000),
        archived:r.archived});
      attempted.set(r.id, position+1);
      lastId = a.id;
    }
    for (const r of s.runs) {
      valid(Boolean(r.finish) === (attempted.get(r.id) === r.items.length));
    }
    for (const d of raw.drafts) {
      const draft = checkDraft(data, byId.get(d.run), d, d.stamp);
      const key = d.run + '/' + d.position;
      valid(!seen.has(key) && d.position >= (attempted.get(d.run) || 0));
      s.drafts.push(draft);
      seen.add(key);
    }
    for (const c of raw.comments) {
      valid(byId.has(c.run) && !seen.has(c.run));
      s.comments.push({run:c.run, rating:string(c.rating,35), note:string(c.note,1400)});
      seen.add(c.run);
    }
    return s;
  }
  function replace(list, entry, matches) {
    const i = list.findIndex(matches);
    if (i < 0) list.push(entry);
    else list[i] = entry;
  }

  class ExamEngine {
    constructor(data, raw=null, clock=() => new Date()) {
      valid(data?.questions && data?.guide?.parts && data?.guide?.tables, 'Ders verisi yüklenemedi.');
      this.data = data;
      this.clock = clock;
      this.sections = new Set([
        ...data.guide.parts.map((_,i) => 'p' + i),
        ...data.guide.tables.slice(1).map((_,i) => 't' + (i+1))
      ]);
      this.s = validate(data, this.sections, raw);
    }
    static grade(q, answer) { return grade(q, answer); }
    snapshot() {
      return copy(this.s);
    }
    state() {
      const s = this.snapshot();
      s.now = localIso(this.clock());
      s.drafts.sort((a,b) => a.run-b.run || a.position-b.position);
      for (const a of s.history) {
        if (!a.reason && a.grade !== 'blank' && a.source === 'Cevap anahtarı')
          a.reason = this.data.questions[a.qid].why || '';
      }
      return s;
    }
    op(method, v={}) {
      const s = this.s, stamp = localIso(this.clock());
      if (method === 'init') return {data:this.data, state:this.state()};
      if (method === 'state') return this.state();
      if (['note','studied','bookmark'].includes(method)) {
        const key = v.section;
        valid(this.sections.has(key), 'Bölüm bulunamadı.');
        if (method === 'bookmark') {
          s.bookmark = key;
          return true;
        }
        const row = {section:key, complete:0, note:'', ...s.notebook[key], stamp};
        if (method === 'note') {
          valid(typeof v.note === 'string' && v.note.length <= 5000, 'Not 5000 karakteri geçemez.');
          s.notebook[key] = {...row, note:v.note};
          return true;
        }
        valid(typeof v.complete === 'boolean', 'Geçersiz işaret.');
        s.notebook[key] = {...row, complete:Number(v.complete)};
        const done = [...this.sections].filter(k => s.notebook[k]?.complete);
        if (s.curr[0].stage <= 3) {
          const first = this.data.guide.parts.every((_,i) => s.notebook['p'+i]?.complete);
          s.curr[0].stage = done.length === this.sections.size ? 3 : first && done.includes('t1') ? 2 : 1;
        }
        return this.state();
      }
      if (method === 'new') {
        valid(typeof v.name === 'string');
        const next = id((s.runs[0]?.id ?? 0)+1);
        s.runs.unshift({id:next, name:v.name.slice(0,90), items:checkItems(this.data,v.items),
          start:stamp, finish:null, archived:null});
        return this.state();
      }
      if (method === 'track') {
        valid(v.no === 12 && Number.isInteger(v.stage) && v.stage >= 0 && v.stage <= 7);
        s.curr[0].stage = v.stage;
        return this.state();
      }
      if (method === 'review') return this.review(v, stamp);
      if (method === 'feedback') {
        const a = s.history.find(a => a.id === v.id);
        valid(a && !a.archived);
        a.feedback = string(v.text,240);
        return this.state();
      }
      if (method === 'poll') throw new Error('Bekleyen çevrimiçi değerlendirme yok.');
      const run = s.runs.find(r => r.id === v.run);
      valid(run, 'Oturum bulunamadı.');
      valid(!run.archived, 'Arşivlenen deneme değiştirilemez.');
      if (method === 'reflect') {
        replace(s.comments, {run:run.id, rating:string(v.rating,35), note:string(v.note,1400)},
          c => c.run === run.id);
        return this.state();
      }
      valid(!run.finish, 'Oturum zaten teslim edilmiş.');
      if (method === 'draft' || method === 'commit') {
        valid(run.items[v.position] === v.qid, 'Soru eşleşmedi.');
        const d = checkDraft(this.data, run, v, stamp);
        const matches = a => a.run === run.id && a.position === d.position;
        valid(!s.history.some(matches), 'Yanıt zaten değerlendirildi.');
        if (method === 'draft') {
          replace(s.drafts, d, matches);
          return true;
        }
        // Compatibility with the desktop's older single-answer flow.
        valid(d.position === s.history.filter(a => a.run === run.id).length && v.confidence >= 0);
        this.finalize(run, [d], stamp, Boolean(v.correct));
        return this.state();
      }
      if (method === 'submit') {
        const submitted = s.history.filter(a => a.run === run.id).length;
        const drafts = s.drafts.filter(d => d.run === run.id).sort((a,b) => a.position-b.position);
        valid(drafts.length === run.items.length-submitted && drafts.length > 0
          && drafts.every((d,i) => d.position === submitted+i && (!d.answer || d.confidence >= 0)),
          'Tüm soruları gözden geçir ve yanıtlarında eminlik düzeyini seç.');
        valid(!v.online || !drafts.some(d => d.answer && written(this.data.questions[run.items[d.position]])),
          'Çevrimiçi değerlendirme bağlı değil. Yanıtların taslak olarak saklanıyor.');
        this.finalize(run, drafts, stamp);
        return {ready:true};
      }
      throw new Error('Desteklenmeyen işlem.');
    }

    finalize(run, drafts, stamp, legacy) {
      const s = this.s;
      const latest = new Map();
      for (const a of s.history) if (!a.archived) latest.set(a.qid, a);
      let next = s.history.at(-1)?.id || 0;
      // Evaluate all answers before changing the run, so a failed submission is retryable.
      const results = drafts.map(d => {
        const qid = run.items[d.position], q = this.data.questions[qid];
        let [mark, reason] = grade(q, d.answer);
        let source = written(q) && d.answer ? 'Cihaz' : 'Cevap anahtarı';
        if (legacy !== undefined) {
          if (written(q)) mark = legacy && d.answer ? 'ok' : d.answer ? 'wrong' : 'blank';
          source = 'İlk kayıt';
          reason = '';
        }
        const correct = Number(mark === 'ok');
        return {...d, id:id(++next), qid, stamp, grade:mark, correct, original:correct, source,
          reason:reason === q.why ? '' : reason, archived:null,
          ...schedule(stamp, mark, d.confidence, latest.get(qid))};
      });
      const positions = new Set(results.map(a => a.position));
      s.drafts = s.drafts.filter(d => d.run !== run.id || !positions.has(d.position));
      s.history.push(...results);
      if (results.at(-1).position === run.items.length-1) run.finish = stamp;
    }

    review(v, stamp) {
      const s = this.s, a = s.history.find(item => item.id === v.id);
      valid(a && !a.archived && written(this.data.questions[a.qid]) && a.answer.trim()
        && ['ok','partial','wrong'].includes(v.grade), 'Bu yanıt yeniden değerlendirilemez.');
      const reason = string(v.reason || '', 5000);
      const attempts = s.history.filter(x => x.qid === a.qid && !x.archived);
      const start = attempts.indexOf(a);
      const changes = [];
      let prev = attempts[start-1];
      for (let i=start; i<attempts.length; i++) {
        const entry = attempts[i], mark = i === start ? v.grade : entry.grade;
        const when = i === start && i === attempts.length-1 ? stamp : entry.stamp;
        const plan = schedule(when, mark, entry.confidence, prev);
        changes.push([entry, plan]);
        prev = {...entry, ...plan, correct:Number(mark === 'ok')};
      }
      for (const [entry,plan] of changes) Object.assign(entry,plan);
      Object.assign(a, {grade:v.grade, correct:Number(v.grade === 'ok'), source:'Kendi kontrolün', reason});
      return this.state();
    }
  }

  globalThis.ExamEngine = ExamEngine;
})();

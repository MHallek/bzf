/* BZF I: Auswahl, Fehlerprofil und lokale Wiederholungen. Kein Netzwerk. */
(() => {
  'use strict';
  const D = globalThis.BzfReaderData;
  const texts = D.scenes.flatMap(s => s.texts.map(t => ({ ...t, scene: s.id, topic: s.topic,
    mode: s.mode, level: s.level, title: s.title, chunks: t.chunks.map(id => s.sentences[id]) })));
  const byId = new Map(texts.map(t => [t.id, t]));
  const scenes = new Map(D.scenes.map(s => [s.id, s]));
  const train = texts.filter(t => t.mode === 'train');
  const exam = texts.filter(t => t.mode === 'exam');
  const intervals = [1, 3, 7, 14];
  const dailyLimit = 5;
  const dayOf = (date = new Date()) => Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
  const asObject = x => x && typeof x === 'object' && !Array.isArray(x);
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const grade = x => x === 1 || x === 0 || x === -1;
  // Generic names aren't automatically analogous. Keep them within that scene.
  const generic = new Set(['info', 'termin', 'karte', 'meldung', 'ort']);
  const skillOf = (t, ch) => generic.has(ch.skill) ? `${ch.skill}:${t.scene}` : ch.skill;
  const index = new Map();
  for (const s of D.scenes.filter(s => s.mode === 'train')) {
    for (const ch of Object.values(s.sentences)) {
      const skill = skillOf({ scene: s.id }, ch);
      if (!index.has(skill)) index.set(skill, []);
      index.get(skill).push({ ...ch, scene: s.id, topic: s.topic });
    }
  }
  function getPrompt(scene, key) {
    const sentences = scenes.get(scene)?.sentences;
    return sentences && has(sentences,key) ? sentences[key] : null;
  }
  const empty = () => ({ v: 1, opened: {}, completed: {}, freshScenes: {}, attempts: [], errors: {}, draft: null, day: null, reviews: 0 });
  function normalize(raw) {
    if (!asObject(raw) || raw.v !== 1) return empty();
    const s = empty();
    if (asObject(raw.opened)) for (const id of Object.keys(raw.opened)) if (byId.has(id) && raw.opened[id] === true) s.opened[id] = true;
    if (asObject(raw.completed)) for (const id of Object.keys(raw.completed)) if (byId.has(id) && raw.completed[id] === true) { s.completed[id] = true; s.opened[id] = true; }
    if (asObject(raw.freshScenes)) for (const id of Object.keys(raw.freshScenes)) if (scenes.get(id)?.mode === 'exam' && raw.freshScenes[id] === true) s.freshScenes[id] = true;
    if (Array.isArray(raw.attempts)) for (const a of raw.attempts.slice(0, 300)) {
      const t = asObject(a) ? byId.get(a.id) : null;
      if (!t || !Array.isArray(a.marks) || a.marks.length !== t.chunks.length || !a.marks.every(grade) || !Number.isInteger(a.day)) continue;
      s.opened[t.id] = true; s.completed[t.id] = true;
      if (a.fresh === true && t.mode === 'exam') s.freshScenes[t.scene] = true;
      s.attempts.push(result(t, a.marks, a.day, a.fresh === true));
    }
    if (asObject(raw.errors)) for (const [skill, x] of Object.entries(raw.errors)) {
      if (!asObject(x) || !has(D.skills, skill.split(':')[0]) || !getPrompt(x.scene, x.key) || !Number.isInteger(x.due)) continue;
      const ch = getPrompt(x.scene, x.key);
      if (skillOf({ scene: x.scene }, ch) !== skill) continue;
      s.errors[skill] = { scene:x.scene, key:x.key, due:x.due, step:Number.isInteger(x.step) ? Math.max(0, Math.min(x.step, intervals.length)) : 0,
        misses:Number.isInteger(x.misses) ? Math.max(1, Math.min(x.misses, 9999)) : 1,
        critical:Boolean(x.critical), changed:Boolean(x.changed), last:typeof x.last === 'string' ? x.last : '',
        reviews:Number.isInteger(x.reviews) ? Math.max(0, Math.min(x.reviews, 9999)) : 0 };
    }
    if (Number.isInteger(raw.day)) s.day = raw.day;
    if (Number.isInteger(raw.reviews)) s.reviews = Math.min(dailyLimit, Math.max(0, raw.reviews));
    if (asObject(raw.draft)) {
      const d = raw.draft;
      const t = byId.get(d.id);
      if (t && d.mode === t.mode) {
        s.opened[t.id] = true;
        s.draft = { id:t.id, mode:t.mode, fresh:d.fresh === true, reveal:d.reveal === true,
          marks: d.reveal && Array.isArray(d.marks) && d.marks.length === t.chunks.length ? d.marks.map(x => grade(x) ? x : null) : t.chunks.map(() => null) };
      } else if (d.mode === 'drill' && has(s.errors, d.skill) && getPrompt(d.scene, d.key)) {
        s.draft = { mode:'drill', skill:d.skill, scene:d.scene, key:d.key, reveal:d.reveal === true };
      }
    }
    return s;
  }
  function result(t, marks, day, fresh) {
    return { id:t.id, mode:t.mode, topic:t.topic, scene:t.scene, level:t.level, day,
      fresh, marks:[...marks], kept: marks.filter(x => x === 1).length, total:marks.length,
      critical:marks.filter((x,i) => x !== 1 && t.chunks[i].critical).length };
  }
  function chooseText(s, mode, topic = '') {
    if (mode !== 'train' && mode !== 'exam') return null;
    const bank = (mode === 'train' ? train : exam).filter(t => mode === 'exam' || !topic || t.topic === topic);
    if (!bank.length) return null;
    const sceneHits = new Map(), topicHits = new Map(), picked = new Map();
    for (const id of Object.keys(s.opened)) {
      if (!s.opened[id]) continue;
      const t = byId.get(id);
      if (!t || t.mode !== mode) continue;
      sceneHits.set(t.scene, (sceneHits.get(t.scene) || 0) + 1);
      topicHits.set(t.topic, (topicHits.get(t.topic) || 0) + 1);
    }
    const past = s.attempts.filter(a => a.mode === mode);
    const recent = past.slice(0, 3);
    const target = mode === 'exam' ? 3 : !recent.length ? 1 :
      recent.every(a => a.kept / a.total >= 0.85 && !a.critical) ? Math.min(3, Math.max(...recent.map(a => a.level)) + (recent.length >= 2 ? 1 : 0)) :
      recent.some(a => a.critical || a.kept / a.total < 0.65) ? Math.max(1, recent[0].level - 1) : recent[0].level;
    const weakness = new Map();
    for (const x of Object.values(s.errors)) {
      const k = scenes.get(x.scene)?.topic;
      weakness.set(k, (weakness.get(k) || 0) + (x.critical ? 2 : 1));
    }
    for (const [i,a] of past.entries()) if (!picked.has(a.id)) picked.set(a.id, i);
    return bank.slice().sort((a,b) => {
      // New exact texts first; new scenarios are preferred to familiar variants.
      const seen = Number(Boolean(s.opened[a.id])) - Number(Boolean(s.opened[b.id]));
      if (seen) return seen;
      const scenesSeen = (sceneHits.get(a.scene) || 0) - (sceneHits.get(b.scene) || 0);
      if (scenesSeen) return scenesSeen;
      const priority = t => Math.abs(t.level - target) * (mode === 'train' ? 2 : 0)
        + Math.min(5, topicHits.get(t.topic) || 0) * 0.75 + (recent[0]?.topic === t.topic ? 2.5 : 0)
        - (mode === 'train' ? Math.min(3, weakness.get(t.topic) || 0) * 0.55 : 0);
      return priority(a) - priority(b) || (picked.get(b.id) ?? 500) - (picked.get(a.id) ?? 500) || a.id.localeCompare(b.id);
    })[0];
  }
  function openText(s, t) {
    if (!t || !byId.has(t.id)) return false;
    const fresh = !texts.some(x => x.scene === t.scene && s.opened[x.id]);
    s.opened[t.id] = true;
    s.draft = { id:t.id, mode:t.mode, fresh, reveal:false, marks:t.chunks.map(() => null) };
    return true;
  }
  function saveText(s, day) {
    const d = s.draft, t = byId.get(d?.id);
    if (!t || !d.reveal || !d.marks.every(grade) || d.marks.length !== t.chunks.length) return null;
    const r = result(t, d.marks, day, d.fresh);
    const misses = new Map();
    for (const [i,mark] of r.marks.entries()) {
      if (mark === 1) continue;
      const ch = t.chunks[i], skill = skillOf(t, ch), prior = misses.get(skill);
      if (!prior || Number(ch.critical)*2 + Number(mark===-1) > Number(prior.ch.critical)*2 + Number(prior.mark===-1)) misses.set(skill, { ch, mark });
    }
    for (const [skill, {ch,mark}] of misses) {
      const prev = s.errors[skill];
      s.errors[skill] = { due:Math.min(prev?.due ?? Infinity, day+1), step:0, scene:t.scene, key:ch.key,
        reviews:prev?.reviews || 0, misses:(prev?.misses || 0)+1, critical:(prev?.critical || ch.critical), changed:mark===-1, last:ch.key };
    }
    s.completed[t.id] = true;
    if (r.fresh && t.mode === 'exam') s.freshScenes[t.scene] = true;
    s.attempts.unshift(r);
    if (s.attempts.length > 300) s.attempts.length = 300;
    s.draft = null;
    return r;
  }
  function due(s, day) {
    const relative = x => (day - x.due) / intervals[Math.min(x.step, intervals.length-1)];
    return Object.entries(s.errors).filter(([,x]) => day >= x.due).sort(([a,x],[b,y]) =>
      Number(y.critical) - Number(x.critical) || relative(y) - relative(x) || Number(y.changed) - Number(x.changed) || y.misses-x.misses || a.localeCompare(b));
  }
  function budget(s, day) { return Math.max(0, dailyLimit - (s.day === day ? s.reviews : 0)); }
  function openReview(s, day) {
    const [skill, x] = due(s, day)[0] || [];
    if (!skill || !budget(s,day)) return false;
    const candidates = index.get(skill) || [];
    const preferred = candidates.filter(ch => ch.scene !== x.scene && ch.key !== x.last);
    const alternatives = preferred.length ? preferred : candidates.filter(ch => ch.key !== x.last);
    const p = alternatives.length ? alternatives[x.reviews % alternatives.length] : getPrompt(x.scene,x.key);
    if (!p) return false;
    s.draft = { mode:'drill', skill, scene:p.scene || x.scene, key:p.key, reveal:false };
    return true;
  }
  function saveReview(s, day, correct) {
    const d = s.draft, x = d?.mode === 'drill' ? s.errors[d.skill] : null;
    if (!x || !d.reveal || !budget(s,day)) return null;
    if (s.day !== day) { s.day = day; s.reviews = 0; }
    s.reviews++;
    x.last = d.key; x.reviews++;
    if (!correct) { x.step = 0; x.due = day + intervals[0]; x.misses++; }
    if (correct) {
      if (x.step >= intervals.length-1) {
        delete s.errors[d.skill];
        s.draft = null;
        return { learned:true };
      }
      x.due = day + intervals[x.step+1]; x.step++;
    }
    s.draft = null;
    return { learned:false, due:x.due };
  }
  function summary(s, day) {
    const fresh = Object.keys(s.freshScenes).length;
    const covered = mode => Object.keys(s.completed).filter(id => byId.get(id)?.mode === mode).length;
    return { due:due(s,day).length, remaining:budget(s,day), train:covered('train'), exam:covered('exam'), fresh,
      unseenExam:exam.filter(t => !s.opened[t.id]).length, unseenTrain:train.filter(t => !s.opened[t.id]).length };
  }
  globalThis.BzfReaderCore = { byId, train, exam, dayOf, empty, normalize, chooseText, openText, saveText, due,
    budget, openReview, saveReview, getPrompt, summary };
})();

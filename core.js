(function (root) {
  'use strict';
  const VERSION = 3;
  const DATA_KEY = 'family-workout-tracker-data-v3';
  const ROLLBACK_KEY = 'family-workout-tracker-rollback-v3';
  const RESET_KEY = 'family-workout-tracker-reset-v3';
  const CONVENTIONS = { stack: 'Stack reading (lb)', 'stack-per-side': 'Each stack (lb)', assistance: 'Assistance (lb; more = easier)', bodyweight: 'Added weight (lb; enter 0 for bodyweight only)', 'per-dumbbell': 'Per dumbbell (lb)', 'plates-per-side': 'Added plates per side (lb)', 'total-added': 'Total added weight (lb)', total: 'Total weight (lb, including bar)' };
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const clone = x => JSON.parse(JSON.stringify(x));
  const id = prefix => `${prefix}-${globalThis.crypto.randomUUID()}`;
  const plain = x => x !== null && typeof x === 'object' && !Array.isArray(x);
  const text = x => typeof x === 'string' && x.trim().length > 0;
  const integer = (x, min, max) => Number.isInteger(x) && x >= min && x <= max;
  const number = (x, min, max) => typeof x === 'number' && Number.isFinite(x) && x >= min && x <= max;
  const str = { type: 'string', minLength: 1, maxLength: 500 };
  const note = { type: 'string', maxLength: 5000 };
  const int = (minimum, maximum) => ({ type: 'integer', minimum, maximum });
  const arr = (items, minItems = 1, maxItems = 500) => ({ type: 'array', items, minItems, maxItems });
  const obj = properties => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
  const prescriptionSchema = obj({ week: int(1, 52), sets: int(1, 30), repMin: int(1, 200), repMax: int(1, 200), restSeconds: int(0, 1800), rir: { type: 'number', minimum: 0, maximum: 10 }, notes: note });
  const PROGRAM_SCHEMA = {
    $schema: 'https://json-schema.org/draft/2020-12/schema', title: 'Family Workout Program v1',
    ...obj({ schemaVersion: { const: 1 }, name: str, durationWeeks: int(1, 52), startDate: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' }, notes: note,
      weeks: arr(obj({ week: int(1, 52), deload: { type: 'boolean' }, notes: note }), 1, 52),
      days: arr(obj({ id: str, name: str, weekday: int(0, 6), defaultGymId: str, gymIds: { ...arr(str, 1, 20), uniqueItems: true },
        slots: arr(obj({ id: str, variants: arr(obj({ gymId: str, exerciseId: str, setupId: str }), 1, 20), prescriptions: arr(prescriptionSchema, 1, 52) }), 1, 40)
      }), 1, 7)
    })
  };
  function schemaErrors(value, schema, path = 'program') {
    const errors = [];
    if ('const' in schema && value !== schema.const) errors.push(`${path}: expected ${schema.const}`);
    const valid = !schema.type || ({ object: plain(value), array: Array.isArray(value), string: typeof value === 'string', boolean: typeof value === 'boolean', integer: Number.isInteger(value), number: typeof value === 'number' && Number.isFinite(value) })[schema.type];
    if (!valid) return [`${path}: expected ${schema.type}`];
    if (schema.type === 'object') {
      for (const key of schema.required || []) if (!Object.hasOwn(value, key)) errors.push(`${path}.${key}: required`);
      for (const key of Object.keys(value)) {
        if (schema.properties[key]) errors.push(...schemaErrors(value[key], schema.properties[key], `${path}.${key}`));
        else if (schema.additionalProperties === false) errors.push(`${path}.${key}: unsupported field`);
      }
    }
    if (schema.type === 'array') {
      if (value.length < schema.minItems || value.length > schema.maxItems) errors.push(`${path}: expected ${schema.minItems}–${schema.maxItems} items`);
      if (schema.uniqueItems && new Set(value).size !== value.length) errors.push(`${path}: duplicate items`);
      value.forEach((v, i) => errors.push(...schemaErrors(v, schema.items, `${path}[${i}]`)));
    }
    if (schema.type === 'string') {
      if (schema.minLength && !value.trim()) errors.push(`${path}: cannot be blank`);
      if (value.length > schema.maxLength) errors.push(`${path}: too long`);
      if (schema.pattern && !new RegExp(schema.pattern).test(value)) errors.push(`${path}: invalid format`);
    }
    if (['integer', 'number'].includes(schema.type) && (value < schema.minimum || value > schema.maximum)) errors.push(`${path}: expected ${schema.minimum}–${schema.maximum}`);
    return errors;
  }
  function validDate(value) {
    return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(`${value}T12:00:00Z`).toISOString().slice(0, 10) === value;
  }
  function availability(catalog, setup) {
    if (!setup) return { status: 'Unavailable', reasons: ['Unknown setup'] };
    const missing = [], unsure = [];
    if (!setup.verified) unsure.push(setup.notes || 'Setup needs verification');
    for (const req of setup.requirements) {
      const e = catalog.equipment.find(item => item.id === req.equipmentId);
      if (!e) missing.push(`Missing equipment: ${req.equipmentId}`);
      else if (e.gymId !== setup.gymId || e.retired || !e.capabilities.includes(req.capability)) missing.push(`${e.name}: ${e.retired ? 'retired' : 'required capability or gym does not match'}`);
      else if (!e.verified) unsure.push(`${e.name}: needs verification`);
    }
    return { status: missing.length ? 'Unavailable' : unsure.length ? 'Needs verification' : 'Available', reasons: [...missing, ...unsure] };
  }
  function validateCatalog(c) {
    const errors = [];
    if (!plain(c) || c.version !== 1 || !['gyms', 'equipment', 'exercises', 'setups'].every(k => Array.isArray(c[k]))) return ['Invalid catalog format'];
    if (!c.gyms.length) return ['The catalog needs at least one gym'];
    for (const kind of ['gyms', 'equipment', 'exercises', 'setups']) {
      const ids = new Set();
      for (const entry of c[kind]) {
        if (!plain(entry) || !text(entry.id)) { errors.push(`${kind}: missing ID`); continue; }
        if (ids.has(entry.id)) errors.push(`${kind}: duplicate ID ${entry.id}`);
        ids.add(entry.id);
      }
    }
    if (errors.length) return errors;
    c.gyms.forEach(g => { if (!text(g.name)) errors.push(`${g.id}: missing gym name`); });
    c.exercises.forEach(e => { if (!text(e.name) || !text(e.group)) errors.push(`${e.id}: exercise needs name and group`); });
    c.equipment.forEach(e => {
      if (!c.gyms.some(g => g.id === e.gymId) || !text(e.name) || !Array.isArray(e.capabilities) || !e.capabilities.length || !e.capabilities.every(text) || typeof e.verified !== 'boolean' || typeof e.retired !== 'boolean') errors.push(`${e.id}: invalid equipment`);
      if (!['brand', 'loading', 'area', 'notes', 'source', 'range', 'increment'].every(k => typeof e[k] === 'string')) errors.push(`${e.id}: invalid equipment details`);
    });
    c.setups.forEach(s => {
      if (!c.gyms.some(g => g.id === s.gymId) || !c.exercises.some(e => e.id === s.exerciseId) || !Object.hasOwn(CONVENTIONS, s.convention) || typeof s.verified !== 'boolean' || typeof s.notes !== 'string' || !Array.isArray(s.requirements) || !s.requirements.length) { errors.push(`${s.id}: invalid setup`); return; }
      for (const r of s.requirements) {
        if (!plain(r) || !text(r.capability) || !c.equipment.some(e => e.id === r.equipmentId && e.gymId === s.gymId)) errors.push(`${s.id}: missing equipment or wrong gym`);
      }
      if (!s.requirements.some(r => r?.equipmentId === s.loadEquipmentId)) errors.push(`${s.id}: load equipment must be a requirement`);
    });
    return errors;
  }
  function validateProgram(program, catalog, allowUnavailable = false) {
    const errors = schemaErrors(program, PROGRAM_SCHEMA), warnings = [];
    if (errors.length) return { errors, warnings };
    if (!validDate(program.startDate)) errors.push('startDate: enter a real calendar date');
    const coverage = (items, label) => {
      const weeks = items.map(w => w.week);
      if (items.length !== program.durationWeeks || new Set(weeks).size !== weeks.length || weeks.some(w => w > program.durationWeeks)) errors.push(`${label}: include each week 1–${program.durationWeeks} exactly once`);
    };
    coverage(program.weeks, 'weeks');
    const dayIds = new Set(), weekdays = new Set(), slotIds = new Set();
    for (const day of program.days) {
      if (dayIds.has(day.id) || weekdays.has(day.weekday)) errors.push(`${day.name}: duplicate day ID or weekday`);
      dayIds.add(day.id); weekdays.add(day.weekday);
      if (!day.gymIds.includes(day.defaultGymId)) errors.push(`${day.name}: default gym must be an allowed gym`);
      day.gymIds.forEach(g => { if (!catalog.gyms.some(x => x.id === g)) errors.push(`${day.name}: unknown gym ${g}`); });
      for (const slot of day.slots) {
        if (slotIds.has(slot.id)) errors.push(`Duplicate exercise-slot ID: ${slot.id}`);
        slotIds.add(slot.id); coverage(slot.prescriptions, slot.id);
        slot.prescriptions.forEach(p => { if (p.repMin > p.repMax) errors.push(`${slot.id}, week ${p.week}: minimum reps exceeds maximum`); });
        if (slot.variants.length !== day.gymIds.length || new Set(slot.variants.map(v => v.gymId)).size !== slot.variants.length) errors.push(`${slot.id}: exactly one variant is required for each allowed gym`);
        for (const v of slot.variants) {
          const s = catalog.setups.find(x => x.id === v.setupId);
          if (!day.gymIds.includes(v.gymId) || !s || s.exerciseId !== v.exerciseId || s.gymId !== v.gymId) { errors.push(`${slot.id}: unknown or incompatible exercise/setup ${v.setupId}`); continue; }
          const a = availability(catalog, s);
          if (a.status !== 'Available') (allowUnavailable ? warnings : errors).push(`${slot.id}: ${a.status} — ${a.reasons.join('; ')}`);
        }
      }
    }
    if (!program.weeks.some(w => w.deload)) warnings.push('No deload week is prescribed. Confirm this is intentional.');
    else if (!program.weeks.find(w => w.week === program.durationWeeks)?.deload) warnings.push('The final week is not marked as a deload.');
    return { errors, warnings };
  }
  function exampleProgram(catalog) {
    const gym = catalog.gyms.find(g => catalog.setups.some(s => s.gymId === g.id && availability(catalog, s).status === 'Available'));
    if (!gym) throw new Error('Add at least one verified, available equipment setup before exporting a planning packet.');
    const s = catalog.setups.find(x => x.gymId === gym.id && availability(catalog, x).status === 'Available');
    return { schemaVersion: 1, name: 'Format example — replace with your complete program', durationWeeks: 2, startDate: new Date().toISOString().slice(0, 10), notes: 'Example only, not a training recommendation.',
      weeks: [{ week: 1, deload: false, notes: 'Training' }, { week: 2, deload: true, notes: 'Deload' }],
      days: [{ id: 'day-1', name: 'Example day', weekday: 1, defaultGymId: gym.id, gymIds: [gym.id], slots: [{ id: 'slot-1', variants: [{ gymId: gym.id, exerciseId: s.exerciseId, setupId: s.id }], prescriptions: [1, 2].map(week => ({ week, sets: week === 1 ? 3 : 1, repMin: 8, repMax: 12, restSeconds: 120, rir: week === 1 ? 2 : 4, notes: '' })) }] }] };
  }
  function emptyData(catalog) { return { version: VERSION, catalog: clone(catalog), templates: [], profiles: { cory: { runs: [], sessions: [], activeRunId: null }, via: { runs: [], sessions: [], activeRunId: null } } }; }
  function loadData(storage, catalog) {
    const saved = storage.getItem(DATA_KEY);
    // Never silently replace corrupt new-version data.
    if (saved !== null) {
      const value = JSON.parse(saved);
      const errors = validateData(value);
      if (errors.length) throw new Error(`Saved data could not be opened: ${errors[0]}. Export the stored data before resetting.`);
      const revision = value.catalog.seedRevision || 1;
      for (const patch of catalog.seedUpdates || []) {
        if (patch.revision <= revision) continue;
        for (const kind of ['equipment', 'exercises', 'setups']) {
          for (const entryId of patch[kind]) {
            if (value.catalog[kind].some(e => e.id === entryId)) continue;
            const entry = catalog[kind].find(e => e.id === entryId);
            if (entry.gymId && !value.catalog.gyms.some(g => g.id === entry.gymId)) continue;
            // Respect components a user removed; do not recreate old equipment.
            if (kind === 'setups' && (!value.catalog.exercises.some(e => e.id === entry.exerciseId) || entry.requirements.some(r => !value.catalog.equipment.some(e => e.id === r.equipmentId && e.gymId === entry.gymId)))) continue;
            value.catalog[kind].push(clone(entry));
          }
        }
        value.catalog.seedRevision = patch.revision;
      }
      if ((value.catalog.seedRevision || 1) !== revision) {
        const migrationErrors = validateData(value);
        if (migrationErrors.length) throw new Error(`Catalog update could not be applied: ${migrationErrors[0]}`);
        storage.setItem(DATA_KEY, JSON.stringify(value));
      }
      finishReset(storage);
      return value;
    }
    const data = emptyData(catalog);
    storage.setItem(DATA_KEY, JSON.stringify(data));
    finishReset(storage);
    return data;
  }
  function finishReset(storage) {
    if (storage.getItem(RESET_KEY)) return;
    ['family-workout-tracker-history:cory:v1', 'family-workout-tracker-history:via:v1', 'family-workout-tracker-import-rollback-v1'].forEach(k => storage.removeItem(k));
    storage.setItem(RESET_KEY, 'complete');
  }
  function makeRun(template, startDate) {
    if (!validDate(startDate)) throw new Error('Choose a valid start date.');
    const program = clone(template.program); program.startDate = startDate;
    return { id: id('run'), templateId: template.id, createdAt: new Date().toISOString(), program };
  }
  function scheduledDate(startDate, week, weekday) {
    const date = new Date(`${startDate}T12:00:00`);
    date.setDate(date.getDate() + (week - 1) * 7 + (weekday - date.getDay() + 7) % 7);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }
  function makeSession(run, profileId, week, dayId, gymId) {
    const day = run.program.days.find(d => d.id === dayId);
    if (!day || !day.gymIds.includes(gymId) || !integer(week, 1, run.program.durationWeeks)) throw new Error('Invalid workout selection.');
    return { id: id('session'), profileId, runId: run.id, week, dayId, gymId, date: scheduledDate(run.program.startDate, week, day.weekday), startedAt: new Date().toISOString(), day: clone(day), weekInfo: clone(run.program.weeks.find(w => w.week === week)), choices: [], sets: [] };
  }
  function attribution(catalog, setup) {
    return { setupId: setup.id, gymId: setup.gymId, exerciseId: setup.exerciseId, convention: setup.convention, loadEquipmentId: setup.loadEquipmentId, requirements: clone(setup.requirements),
      exerciseName: catalog.exercises.find(e => e.id === setup.exerciseId).name,
      equipmentName: setup.requirements.map(r => { const e = catalog.equipment.find(e => e.id === r.equipmentId); return [e.brand, e.name, e.area].filter(Boolean).join(' · '); }).join(' + ')
    };
  }
  function signature(a) { return JSON.stringify([a.exerciseId, a.gymId, a.setupId, a.convention, a.loadEquipmentId, a.requirements.map(r => [r.equipmentId, r.capability]).sort()]); }
  function priorPerformance(profile, attr, currentSessionId) {
    const sig = signature(attr);
    const current = profile.sessions.find(s => s.id === currentSessionId);
    return profile.sessions.filter(s => s.id !== currentSessionId && (!current || s.date < current.date || (s.date === current.date && s.startedAt < current.startedAt))).sort((a, b) => b.date.localeCompare(a.date) || b.startedAt.localeCompare(a.startedAt)).flatMap(s => s.sets.filter(set => signature(set.attribution) === sig && set.done && set.weight !== null && set.reps !== null).map(set => ({ date: s.date, ...set })));
  }
  function historySummary(profile) {
    const groups = new Map();
    for (const s of [...profile.sessions].sort((a, b) => b.date.localeCompare(a.date))) for (const set of s.sets) {
      if (!set.done) continue;
      const key = signature(set.attribution);
      if (!groups.has(key)) groups.set(key, { ...clone(set.attribution), recentSets: [] });
      const group = groups.get(key);
      if (group.recentSets.length < 12) group.recentSets.push({ date: s.date, weight: set.weight, reps: set.reps, rir: set.rir, notes: set.notes });
    }
    return [...groups.values()];
  }
  function planningPacket(data, profileId, preferences, includeHistory) {
    return `# Family Workout planning packet\n\nHelp me create a program through conversation. Ask about missing goals, experience, constraints, program length, weekdays, gym choices, and preferred weekly volume progression. Do not invent equipment. Propose a gradual volume build appropriate to my requested duration and a final deload by default; let me review the rationale. Use pounds. Never equate loads across machines. Assistance is not lifted weight.\n\nReturn a downloadable .json file and, if requested, the same JSON in a code block. Follow the schema exactly. Use existing exercise and setup IDs; every day needs one variant per allowed gym for every slot. Include every week exactly once, both in weeks and each slot's prescriptions. Days and slots need distinct stable IDs. Only use setups marked Available. If a desired exercise is missing, ask me to add/verify its setup in the app and export a new packet. Do not supply guessed IDs. Start date anchors seven-day program weeks; each weekday occurs once within each such week.\n\n## My planning brief (${profileId})\n${JSON.stringify(preferences, null, 2)}\n\n## Catalog\n${JSON.stringify({ ...data.catalog, setups: data.catalog.setups.map(s => ({ ...s, availability: availability(data.catalog, s) })) }, null, 2)}\n\n## Program JSON Schema\n${JSON.stringify(PROGRAM_SCHEMA, null, 2)}\n\n## Valid format example (not my requested program)\n${JSON.stringify(exampleProgram(data.catalog), null, 2)}\n\n## Optional machine-specific recent performance\n${includeHistory ? JSON.stringify(historySummary(data.profiles[profileId]), null, 2) : 'Not included.'}\n`;
  }
  function deletionBlock(data, profileId, kind, id) {
    const profile = data.profiles[profileId];
    if (kind === 'runs') {
      if (profile.activeRunId === id) return 'Archive the active run first.';
    } else if (Object.values(data.profiles).some(p => p.runs.some(r => r.templateId === id))) {
      return 'A run still uses this shared template.';
    }
    return '';
  }
  function deletionImpact(profile, items) {
    const ids = new Set(items.filter(item => item.kind === 'runs').map(item => item.id));
    const exercises = new Set();
    let workouts = 0, sets = 0;
    for (const session of profile.sessions) {
      if (!ids.has(session.runId)) continue;
      workouts++;
      sets += session.sets.length;
      for (const set of session.sets) exercises.add(set.attribution.exerciseId);
    }
    return { workouts, exercises: exercises.size, sets, requiresTyping: workouts >= 5 };
  }
  function managePrograms(data, profileId, items, action, confirmation) {
    const profile = data.profiles[profileId];
    if (!['archive', 'restore', 'delete'].includes(action)) throw new Error('Unknown program action');
    // Check the entire selection before changing either profile.
    for (const {kind, id} of items) {
      const list = kind === 'runs' ? profile.runs : kind === 'templates' ? data.templates : [];
      if (!list.some(item => item.id === id)) throw new Error('Program no longer exists.');
      if (action === 'delete') {
        const reason = deletionBlock(data, profileId, kind, id);
        if (reason) throw new Error(reason);
      }
      if (kind === 'runs' && id === profile.activeRunId && items.length > 1) throw new Error('Manage the active run separately.');
    }
    if (action === 'delete') {
      const { workouts, requiresTyping } = deletionImpact(profile, items);
      if (requiresTyping && confirmation !== 'DELETE') throw new Error('Type DELETE to confirm.');
      if (workouts && !requiresTyping && confirmation !== true) throw new Error('Confirm deletion of saved workouts.');
      const ids = new Set(items.filter(item => item.kind === 'runs').map(item => item.id));
      profile.sessions = profile.sessions.filter(session => !ids.has(session.runId));
    }
    for (const {kind, id} of items) {
      if (action === 'delete') {
        const owner = kind === 'runs' ? profile : data;
        owner[kind] = owner[kind].filter(item => item.id !== id);
      }
      const affected = action === 'delete' && kind === 'templates' ? Object.values(data.profiles) : [profile];
      for (const p of affected) {
        if (action === 'archive') {
          if (kind === 'runs' && p.activeRunId === id) p.activeRunId = null;
          p.archive ??= { runs: [], templates: [] };
          if (!p.archive[kind].includes(id)) p.archive[kind].push(id);
        } else if (p.archive) p.archive[kind] = p.archive[kind].filter(key => key !== id);
      }
    }
  }
  function validateProfile(profile, catalog, profileId) {
    if (!plain(profile) || !Array.isArray(profile.runs) || !Array.isArray(profile.sessions)) return [`${profileId}: invalid profile`];
    const errors = [], runIds = new Set(), sessionIds = new Set();
    for (const r of profile.runs) {
      if (!plain(r) || !text(r.id) || runIds.has(r.id) || !text(r.templateId) || !text(r.createdAt)) { errors.push('Invalid or duplicate run'); continue; }
      runIds.add(r.id); errors.push(...validateProgram(r.program, catalog, true).errors);
    }
    if (profile.activeRunId !== null && !runIds.has(profile.activeRunId)) errors.push('Active run does not exist');
    if (profile.archive !== undefined) {
      const a = profile.archive;
      if (!plain(a) || !['runs', 'templates'].every(k => Array.isArray(a[k]) && a[k].every(text) && new Set(a[k]).size === a[k].length)
        || a.runs.some(id => !runIds.has(id) || id === profile.activeRunId)) errors.push('Invalid program archive');
    }
    for (const s of profile.sessions) {
      if (!plain(s) || !text(s.id) || sessionIds.has(s.id) || !runIds.has(s.runId) || s.profileId !== profileId || !validDate(s.date) || !text(s.startedAt) || !integer(s.week, 1, 52) || !plain(s.weekInfo) || s.weekInfo.week !== s.week || typeof s.weekInfo.deload !== 'boolean' || !Array.isArray(s.sets)) { errors.push('Invalid workout session'); continue; }
      sessionIds.add(s.id);
      const dayErrors = schemaErrors(s.day, PROGRAM_SCHEMA.properties.days.items, 'session.day');
      errors.push(...dayErrors);
      if (dayErrors.length) continue;
      if (s.day.id !== s.dayId || !s.day.gymIds.includes(s.gymId) || s.day.slots.some(slot => !slot.prescriptions.some(p => p.week === s.week))) errors.push('Session day/week mismatch');
      if (s.choices !== undefined && (!Array.isArray(s.choices) || s.choices.some(choice => !plain(choice) || !s.day.slots.some(slot => slot.id === choice.slotId) || !s.day.gymIds.includes(choice.gymId) || !catalog.setups.some(setup => setup.id === choice.setupId && setup.gymId === choice.gymId)))) errors.push('Invalid workout equipment choice');
      const setKeys = new Set();
      for (const set of s.sets) {
        if (!plain(set)) { errors.push('Invalid set'); continue; }
        const slot = s.day.slots.find(x => x.id === set.slotId);
        const attr = set.attribution;
        if (!slot || !integer(set.setNumber, 1, slot?.prescriptions.find(p => p.week === s.week)?.sets || 0) || setKeys.has(`${set.slotId}|${set.setNumber}`)) errors.push('Invalid or duplicate set position');
        setKeys.add(`${set.slotId}|${set.setNumber}`);
        if (!(set.weight === null || number(set.weight, 0, 10000)) || !(set.reps === null || integer(set.reps, 1, 200)) || !(set.rir === null || number(set.rir, 0, 10)) || typeof set.done !== 'boolean' || typeof set.notes !== 'string' || (set.done && (set.weight === null || set.reps === null))) errors.push('Invalid set values');
        if (!plain(attr) || !text(attr.setupId) || !text(attr.exerciseId) || !text(attr.gymId) || !text(attr.loadEquipmentId) || !Object.hasOwn(CONVENTIONS, attr.convention) || !text(attr.exerciseName) || !text(attr.equipmentName) || !Array.isArray(attr.requirements) || !attr.requirements.length || !attr.requirements.every(r => plain(r) && text(r.equipmentId) && text(r.capability))) errors.push('Invalid set attribution');
        else if (!catalog.setups.some(x => x.id === attr.setupId) || !catalog.exercises.some(x => x.id === attr.exerciseId) || !s.day.gymIds.includes(attr.gymId) || !attr.requirements.some(r => r.equipmentId === attr.loadEquipmentId) || !attr.requirements.every(r => catalog.equipment.some(e => e.id === r.equipmentId && e.gymId === attr.gymId))) errors.push('Set references missing catalog entries');
      }
    }
    return errors;
  }
  function validateData(data) {
    if (!plain(data) || data.version !== VERSION || !Array.isArray(data.templates) || !plain(data.profiles)) return ['Unsupported data version'];
    const errors = validateCatalog(data.catalog);
    if (errors.length) return errors;
    const ids = new Set();
    for (const t of data.templates) {
      if (!plain(t) || !text(t.id) || ids.has(t.id) || !text(t.createdAt)) { errors.push('Invalid or duplicate template'); continue; }
      ids.add(t.id); errors.push(...validateProgram(t.program, data.catalog, true).errors);
    }
    for (const p of ['cory', 'via']) {
      errors.push(...validateProfile(data.profiles[p], data.catalog, p));
      const archived = data.profiles[p]?.archive?.templates;
      if (Array.isArray(archived) && archived.some(id => !ids.has(id))) errors.push('Archived template is missing');
      if (Array.isArray(data.profiles[p]?.runs)) data.profiles[p].runs.forEach(r => { if (!ids.has(r?.templateId)) errors.push('Run references missing template'); });
    }
    return errors;
  }
  function exportBundle(data, profileId = null) {
    return { app: 'Family Workout Tracker', version: VERSION, kind: profileId ? 'profile' : 'library', profileId, createdAt: new Date().toISOString(), catalog: clone(data.catalog), templates: clone(data.templates), ...(profileId ? { profile: clone(data.profiles[profileId]) } : {}) };
  }
  function mergeBundle(data, bundle, policy = 'keep') {
    if (!plain(bundle) || bundle.app !== 'Family Workout Tracker' || bundle.version !== VERSION || !['profile', 'library'].includes(bundle.kind) || !Array.isArray(bundle.templates)) throw new Error('Unsupported transfer file. Use a new-version library or profile export.');
    const catErrors = validateCatalog(bundle.catalog);
    if (catErrors.length) throw new Error(catErrors[0]);
    for (const template of bundle.templates) {
      if (!plain(template) || !text(template.id) || !text(template.createdAt)) throw new Error('Invalid incoming template');
      const errors = validateProgram(template.program, bundle.catalog, true).errors;
      if (errors.length) throw new Error(`Invalid incoming template: ${errors[0]}`);
    }
    const next = clone(data), conflicts = [];
    function merge(local, incoming, label) {
      const seen = new Set();
      for (const item of incoming) {
        if (!plain(item) || !text(item.id) || seen.has(item.id)) throw new Error(`${label}: missing or duplicate ID`);
        seen.add(item.id);
        const index = local.findIndex(x => x.id === item.id);
        if (index < 0) local.push(clone(item));
        else if (JSON.stringify(local[index]) !== JSON.stringify(item)) {
          conflicts.push(`${label}: ${item.name || item.program?.name || item.id}`);
          if (policy === 'incoming') local[index] = clone(item);
        }
      }
    }
    for (const kind of ['gyms', 'equipment', 'exercises', 'setups']) merge(next.catalog[kind], bundle.catalog[kind], kind);
    merge(next.templates, bundle.templates, 'Programs');
    if (bundle.kind === 'profile') {
      if (!['cory', 'via'].includes(bundle.profileId)) throw new Error('Unknown profile');
      const pErrors = validateProfile(bundle.profile, bundle.catalog, bundle.profileId);
      if (pErrors.length) throw new Error(pErrors[0]);
      const target = next.profiles[bundle.profileId];
      if (bundle.profile.archive) {
        if (bundle.profile.archive.templates.some(id => !bundle.templates.some(t => t.id === id))) {
          throw new Error('Archived template is missing from backup');
        }
        const archive = target.archive ??= { runs: [], templates: [] };
        for (const kind of ['runs', 'templates']) {
          const local = kind === 'runs' ? target.runs : data.templates;
          const incoming = kind === 'runs' ? bundle.profile.runs : bundle.templates;
          const hidden = new Set(archive[kind]);
          for (const item of incoming) {
            const archived = bundle.profile.archive[kind].includes(item.id);
            if (hidden.has(item.id) === archived) continue;
            const activeHere = kind === 'runs' && item.id === target.activeRunId;
            if (activeHere || (data.profiles[bundle.profileId].archive && local.some(x => x.id === item.id))) {
              conflicts.push('Archive status: ' + item.program.name);
              if (policy !== 'incoming') continue;
            }
            if (archived) hidden.add(item.id); else hidden.delete(item.id);
          }
          archive[kind] = [...hidden];
        }
      }
      merge(target.runs, bundle.profile.runs, 'Runs'); merge(target.sessions, bundle.profile.sessions, 'Workouts');
      if (policy === 'incoming' || (target.activeRunId === null && !target.archive?.runs.includes(bundle.profile.activeRunId))) target.activeRunId = bundle.profile.activeRunId;
      if (target.archive) target.archive.runs = target.archive.runs.filter(id => id !== target.activeRunId);
    }
    const errors = validateData(next);
    if (errors.length) throw new Error(`Transfer cannot be applied: ${errors[0]}`);
    return { next, conflicts };
  }
  function parseProgramJSON(raw) {
    const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
    return JSON.parse(cleaned);
  }
  const api = { VERSION, DATA_KEY, ROLLBACK_KEY, RESET_KEY, CONVENTIONS, DAYS, PROGRAM_SCHEMA, schemaErrors, clone, id, validDate, availability, validateCatalog, validateProgram, exampleProgram, emptyData, loadData, makeRun, scheduledDate, makeSession, attribution, signature, priorPerformance, historySummary, planningPacket, validateData, exportBundle, mergeBundle, parseProgramJSON };
  Object.assign(api, { managePrograms, deletionBlock, deletionImpact });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.WorkoutCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

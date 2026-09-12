(function (root) {
  'use strict';
  const slug = value => value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  function seedCatalog() {
    const catalog = { version: 1, gyms: [{ id: 'la-shepherd', name: 'LA Fitness – Shepherd' }, { id: 'pf-shepherd', name: 'Planet Fitness – Shepherd' }], equipment: [], exercises: [], setups: [] };
    function exercise(name, group) {
      const id = slug(name);
      if (!catalog.exercises.some(e => e.id === id)) catalog.exercises.push({ id, name, group });
      return id;
    }
    function equipment(gymId, name, brand, loading, area, capabilities, verified = true, notes = '', source = name) {
      const base = `${gymId}-${slug([brand, name, area].filter(Boolean).join(' '))}`;
      let id = base, n = 2;
      while (catalog.equipment.some(e => e.id === id)) id = `${base}-${n++}`;
      catalog.equipment.push({ id, gymId, name, brand, loading, area, capabilities, verified, retired: false, notes, source, range: '', increment: '' });
      return id;
    }
    function setup(gymId, name, group, requirements, loadEquipmentId, convention, verified = true, notes = '') {
      const exerciseId = exercise(name, group);
      const id = `${exerciseId}--${requirements.map(r => r.equipmentId).join('--')}`;
      catalog.setups.push({ id, gymId, exerciseId, requirements, loadEquipmentId, convention, verified, notes });
    }
    const machineMovements = {
      'Linear Leg Press': ['Leg press|Legs'], 'Smith Machine': ['Smith squat|Legs', 'Smith Romanian deadlift|Legs', 'Smith standing calf raise|Calves'],
      'Seated Calf Raise': ['Seated calf raise|Calves'], 'Front Pulldown': ['Front pulldown|Back'], 'High Row': ['High row|Back'],
      'Abdominal Oblique Crunch': ['Oblique crunch|Core'], 'Leg Extension': ['Leg extension|Legs'], 'Seated Leg Curl': ['Seated leg curl|Legs'],
      'Prone Leg Curl': ['Lying leg curl|Legs'], 'Leg Curl': ['Lying leg curl|Legs'], 'Hip Adduction': ['Hip adduction|Legs'], 'Hip Abduction': ['Hip abduction|Legs'],
      'Horizontal Calf': ['Calf extension|Calves'], 'Lat Pulldown': ['Lat pulldown|Back'], 'Diverging Seated Row': ['Seated machine row|Back'],
      'Row': ['Seated machine row|Back'], 'Pectoral Fly/Rear Deltoid': ['Pec fly|Chest', 'Reverse pec deck|Shoulders'],
      'Row/Rear Deltoid': ['Seated machine row|Back', 'Machine rear delt fly|Shoulders'], 'Decline Chest Press': ['Decline machine press|Chest'],
      'Shoulder Press': ['Machine shoulder press|Shoulders'], 'Incline Press': ['Incline machine press|Chest'],
      'Triceps Extension': ['Machine triceps extension|Arms'], 'Biceps Curl': ['Machine biceps curl|Arms'], 'Seated Dip': ['Seated machine dip|Arms'],
      'Arm Curl': ['Machine biceps curl|Arms'], 'Converging Chest Press': ['Machine chest press|Chest'], 'Converging Shoulder Press': ['Machine shoulder press|Shoulders'],
      'Chest Press': ['Machine chest press|Chest'], 'MTS Incline Press': ['Incline machine press|Chest'], 'Hack Squat': ['Hack squat|Legs'],
      'Supine Press': ['Machine chest press|Chest'], 'Glute Trainer': ['Machine hip thrust|Legs'], 'Seated Calf': ['Seated calf raise|Calves'],
      'Pec Fly/Rear Delt': ['Pec fly|Chest', 'Reverse pec deck|Shoulders'], 'Leg Press': ['Leg press|Legs'], 'Rotary Torso': ['Rotary torso|Core'],
      'Abdominal Crunch': ['Machine abdominal crunch|Core'], 'Calf Extension': ['Calf extension|Calves'], 'Seated Row': ['Seated machine row|Back'],
      'Back Extension': ['Machine back extension|Back'], 'Triceps Press': ['Seated machine dip|Arms'], 'MTS Row': ['Seated machine row|Back'],
      'MTS Chest Press': ['Machine chest press|Chest'], 'Chin / Dip': ['Assisted pull-up|Back', 'Assisted dip|Chest'],
      'MTS Front Pulldown': ['Front pulldown|Back'], 'MTS Shoulder Press': ['Machine shoulder press|Shoulders'], 'MTS Abdominal Crunch': ['Machine abdominal crunch|Core'],
      'Glute': ['Machine glute kickback|Legs'], 'Ab Coaster': ['Ab coaster crunch|Core'], 'Abdominal': ['Machine abdominal crunch|Core']
    };
    function machines(gymId, rows, area = 'Main floor') {
      rows.trim().split('\n').forEach(row => {
        const [brand, name, loading, ...details] = row.split(';').map(x => x.trim());
        const extra = details.join('; ');
        const tentative = gymId === 'la-shepherd' && name === 'Leg Curl';
        const id = equipment(gymId, name, brand === '?' ? '' : brand, loading, area, ['machine'], !tentative, tentative ? 'Likely lying/prone; verify position at next visit.' : extra, row);
        (machineMovements[name] || []).forEach(value => {
          const [movement, group] = value.split('|');
          setup(gymId, movement, group, [{ equipmentId: id, capability: 'machine' }], id,
            loading === 'assisted' ? 'assistance' : loading === 'plate' ? 'plates-per-side' : loading === 'pin' ? (/independent arms|Iso/i.test(extra) ? 'stack-per-side' : 'stack') : 'total-added', !tentative);
        });
      });
    }
    machines('la-shepherd', `Life Fitness; Linear Leg Press; plate
Life Fitness; Smith Machine; plate
Life Fitness; Seated Calf Raise; plate
Life Fitness; Front Pulldown; plate
Life Fitness; High Row; plate
Hammer Strength; Abdominal Oblique Crunch; plate
Matrix; Leg Extension; pin
Life Fitness; Seated Leg Curl; pin
Life Fitness; Leg Extension; pin
Matrix; Prone Leg Curl; pin
Life Fitness; Leg Curl; pin
Life Fitness; Hip Adduction; pin
Life Fitness; Hip Abduction; pin
Life Fitness; Horizontal Calf; pin
Life Fitness; Lat Pulldown; pin
Matrix; Diverging Seated Row; pin
Life Fitness; Row; pin
Life Fitness; Pectoral Fly/Rear Deltoid; pin
Life Fitness; Row/Rear Deltoid; pin
Life Fitness; Decline Chest Press; plate
Life Fitness; Shoulder Press; plate
Life Fitness; Incline Press; plate
Matrix; Triceps Extension; pin
Life Fitness; Biceps Curl; pin
Matrix; Seated Dip; pin
Matrix; Arm Curl; pin
Matrix; Converging Chest Press; pin
Life Fitness; Row; plate
Life Fitness; Shoulder Press; pin
Matrix; Converging Shoulder Press; pin
Matrix; Chest Press; pin
Hammer Strength; MTS Incline Press; pin; Independent arms (Iso)`);
    machines('pf-shepherd', `Matrix; Hack Squat; plate
?; Supine Press; plate
?; Glute Trainer; plate
?; Seated Calf; plate
Matrix; Pec Fly/Rear Delt; pin
Matrix; Chest Press; pin
Matrix; Seated Leg Curl; pin
Matrix; Leg Extension; pin
Matrix; Leg Press; pin
Matrix; Rotary Torso; pin
Matrix; Abdominal Crunch; pin
Matrix; Calf Extension; pin
Matrix; Lat Pulldown; pin
Matrix; Seated Row; pin
Matrix; Back Extension; pin
Matrix; Shoulder Press; pin
Matrix; Triceps Press; pin
Matrix; Biceps Curl; pin
?; Triceps Extension; pin; Labeled Planet Fitness; manufacturer unknown
?; Arm Curl; pin; Labeled Planet Fitness; manufacturer unknown
Hammer Strength; MTS Row; pin; Life Fitness / Hammer Strength; independent arms
Hammer Strength; MTS Incline Press; pin; Life Fitness / Hammer Strength; independent arms
Hammer Strength; MTS Chest Press; pin; Life Fitness / Hammer Strength; independent arms
Matrix; Chin / Dip; assisted; Confirmed weight assistance; verify loading mechanism
Hammer Strength; MTS Front Pulldown; pin; Life Fitness / Hammer Strength; independent arms
Hammer Strength; MTS Shoulder Press; pin; Life Fitness / Hammer Strength; independent arms
Hammer Strength; MTS Abdominal Crunch; pin; Life Fitness / Hammer Strength
?; Smith Machine; plate`);
    machines('pf-shepherd', `?; Abdominal Crunch; pin; Labeled Planet Fitness; manufacturer unknown
Matrix; Hip Abduction; pin
Matrix; Hip Adduction; pin
Matrix; Glute; pin
?; Ab Coaster; unknown`, 'Abs & stretching');
    machines('pf-shepherd', `Matrix; Chest Press; pin
Matrix; Leg Press; pin
Matrix; Lat Pulldown; pin
Matrix; Shoulder Press; pin
Matrix; Leg Curl; pin; Leg curl position needs verification
Matrix; Biceps Curl; pin
Matrix; Triceps Press; pin
Matrix; Leg Extension; pin
Matrix; Seated Row; pin
Matrix; Abdominal; pin`, '30-minute circuit (yellow)');
    // The circuit leg-curl position was not specified. Do not claim lying availability.
    const circuitCurl = catalog.equipment.find(e => e.gymId === 'pf-shepherd' && e.name === 'Leg Curl');
    circuitCurl.verified = false;
    catalog.setups.filter(s => s.loadEquipmentId === circuitCurl.id).forEach(s => { s.verified = false; s.notes = 'Confirm leg-curl position before using this mapping.'; });
    for (const gym of catalog.gyms) {
      const g = gym.id;
      const db = equipment(g, 'Dumbbells', '', 'fixed', 'Free weights', ['dumbbells'], true, 'Weight range unknown.');
      const ez = equipment(g, 'EZ bars', '', g === 'pf-shepherd' ? 'fixed' : 'unknown', 'Free weights', ['ez-bar'], true, 'Range unknown; confirm loading type at LA Fitness.');
      const bar = equipment(g, 'Straight bars', '', g === 'pf-shepherd' ? 'fixed' : 'unknown', 'Free weights', ['straight-bar'], true, 'Range unknown; confirm loading type at LA Fitness.');
      const bench = equipment(g, 'Adjustable bench', '', 'none', 'Free weights', ['incline-bench', 'flat-bench']);
      if (g === 'pf-shepherd') {
        equipment(g, 'Flat bench', '', 'none', 'Free weights', ['flat-bench']);
        equipment(g, 'Decline bench', '', 'none', 'Free weights', ['decline-bench']);
      }
      const preacher = g === 'la-shepherd' ? equipment(g, 'Preacher bench', '', 'none', 'Free weights', ['preacher-bench']) : null;
      const req = (id, capability) => ({ equipmentId: id, capability });
      [['Dumbbell curl', 'Arms'], ['Dumbbell hammer curl', 'Arms'], ['Dumbbell lateral raise', 'Shoulders'], ['Dumbbell Romanian deadlift', 'Legs'], ['Dumbbell goblet squat', 'Legs'], ['Dumbbell lunge', 'Legs'], ['Dumbbell standing calf raise', 'Calves']].forEach(([name, group]) => setup(g, name, group, [req(db, 'dumbbells')], db, 'per-dumbbell'));
      [['Incline dumbbell press', 'Chest', 'incline-bench'], ['Flat dumbbell press', 'Chest', 'flat-bench'], ['Decline dumbbell press', 'Chest', 'decline-bench'], ['Chest-supported dumbbell row', 'Back', 'incline-bench'], ['Incline dumbbell curl', 'Arms', 'incline-bench'], ['Seated dumbbell shoulder press', 'Shoulders', 'incline-bench'], ['Dumbbell Bulgarian split squat', 'Legs', 'flat-bench'], ['Dumbbell hip thrust', 'Legs', 'flat-bench']].forEach(([name, group, cap]) => {
        catalog.equipment.filter(e => e.gymId === g && e.capabilities.includes(cap)).forEach(b => setup(g, name, group, [req(db, 'dumbbells'), req(b.id, cap)], db, 'per-dumbbell'));
      });
      setup(g, 'EZ-bar curl', 'Arms', [req(ez, 'ez-bar')], ez, 'total');
      setup(g, 'Straight-bar curl', 'Arms', [req(bar, 'straight-bar')], bar, 'total');
      if (preacher) setup(g, 'EZ-bar preacher curl', 'Arms', [req(ez, 'ez-bar'), req(preacher, 'preacher-bench')], ez, 'total');
      if (g === 'la-shepherd') {
        const rack = equipment(g, 'Squat rack with barbell and plates', '', 'plate', 'Free weights', ['rack', 'barbell'], true, 'Confirm bar weight before recording total weight.');
        ['Barbell squat|Legs', 'Barbell Romanian deadlift|Legs', 'Barbell bent-over row|Back', 'Barbell overhead press|Shoulders'].forEach(v => {
          const [name, group] = v.split('|'); setup(g, name, group, [req(rack, 'barbell')], rack, 'total');
        });
      }
      const attachments = {};
      ['rope', 'single-handle', 'ankle-strap', 'straight-cable-bar', 'ez-cable-bar', 'neutral-grip-handle'].forEach(cap => {
        attachments[cap] = equipment(g, cap.replaceAll('-', ' '), '', 'none', 'Cable attachments', [cap], true, cap === 'single-handle' ? 'Pair available for cable flys.' : 'Availability confirmed.');
      });
      const stations = g === 'la-shepherd' ? [
        ['Life Fitness', 'Dual Adjustable Pulley', ['high-pulley', 'low-pulley', 'adjustable-pulley', 'dual-pulley']],
        ['Freemotion', 'Dual Cable Cross', ['high-pulley', 'low-pulley', 'adjustable-pulley', 'dual-pulley']],
        ['Life Fitness', 'Adjustable Cable Crossover', ['high-pulley', 'low-pulley', 'adjustable-pulley', 'dual-pulley']]
      ] : [['', 'Adjustable pulley pair', ['high-pulley', 'low-pulley', 'adjustable-pulley', 'dual-pulley']], ['', 'Cable lat pulldown', ['high-pulley', 'pulldown-seat']], ['', 'Triceps pressdown station', ['high-pulley']], ['', 'Low row station', ['low-pulley', 'row-seat']]];
      stations.forEach(([brand, name, caps]) => {
        const cable = equipment(g, name, brand, 'pin', 'Cable stations', caps, true, 'Stack readings only; pulley ratio unknown.', g === 'pf-shepherd' ? `Cable stack: ${name}` : `${brand}; ${name}; pin loaded`);
        const moves = [
          ['Rope triceps pressdown', 'Arms', 'high-pulley', 'rope'], ['Overhead rope triceps extension', 'Arms', 'high-pulley', 'rope'], ['Cable crunch', 'Core', 'high-pulley', 'rope'],
          ['Cable lateral raise', 'Shoulders', 'low-pulley', 'single-handle'], ['Cable curl', 'Arms', 'low-pulley', 'ez-cable-bar'], ['Rope hammer curl', 'Arms', 'low-pulley', 'rope'],
          ['Cable glute kickback', 'Legs', 'low-pulley', 'ankle-strap'], ['Cable fly', 'Chest', 'dual-pulley', 'single-handle'], ['Cable face pull', 'Shoulders', 'adjustable-pulley', 'rope'],
          ['Bayesian cable curl', 'Arms', 'adjustable-pulley', 'single-handle'], ['Neutral-grip cable pulldown', 'Back', 'pulldown-seat', 'neutral-grip-handle'], ['Seated cable row', 'Back', 'row-seat', 'neutral-grip-handle']
        ];
        moves.filter(m => caps.includes(m[2])).forEach(([movement, group, cap, attachment]) => setup(g, movement, group, [req(cable, cap), req(attachments[attachment], attachment)], cable, cap === 'dual-pulley' ? 'stack-per-side' : 'stack'));
      });
    }
    // Revision 2 contains only confirmed additions, preserving stable original IDs.
    const existing = Object.fromEntries(['equipment', 'exercises', 'setups'].map(kind => [kind, new Set(catalog[kind].map(e => e.id))]));
    const req = (equipmentId, capability) => ({ equipmentId, capability });
    for (const gym of catalog.gyms) {
      const g = gym.id;
      const pullup = equipment(g, 'Pull-up bar', '', 'bodyweight', 'Strength area', ['pull-up-bar'], true, 'Unassisted pull-up bar confirmed; grip options not specified.');
      const dips = equipment(g, 'Unassisted dip handles', '', 'bodyweight', 'Strength area', ['dip-handles'], true, 'Handles confirmed; may be part of a combined station.');
      const chair = equipment(g, 'Captain’s chair / vertical knee-raise station', '', 'bodyweight', 'Strength area', ['elbow-supported-raise'], true, 'Elbow pads confirmed.');
      setup(g, 'Pull-up', 'Back', [req(pullup, 'pull-up-bar')], pullup, 'bodyweight');
      setup(g, 'Unassisted dip', 'Chest', [req(dips, 'dip-handles')], dips, 'bodyweight');
      setup(g, 'Captain’s chair knee raise', 'Core', [req(chair, 'elbow-supported-raise')], chair, 'bodyweight');
      setup(g, 'Captain’s chair leg raise', 'Core', [req(chair, 'elbow-supported-raise')], chair, 'bodyweight');
      const smith = catalog.equipment.find(e => e.gymId === g && e.name === 'Smith Machine');
      const bench = catalog.equipment.find(e => e.gymId === g && e.name === 'Adjustable bench');
      for (const [name, capability] of [['Smith flat bench press', 'flat-bench'], ['Smith incline bench press', 'incline-bench']]) {
        setup(g, name, 'Chest', [req(smith.id, 'machine'), req(bench.id, capability)], smith.id, 'plates-per-side', true, 'Flat/incline bench placement in this Smith machine confirmed. Starting bar resistance remains unknown.');
      }
    }
    const la = 'la-shepherd';
    for (const angle of ['Flat', 'Incline', 'Decline']) {
      const station = equipment(la, `${angle} barbell bench-press station`, '', 'plate', 'Free weights', ['barbell-bench'], true, 'One dedicated station confirmed. Record total weight including the bar; bar weight not yet verified.');
      setup(la, `${angle} barbell bench press`, 'Chest', [req(station, 'barbell-bench')], station, 'total');
    }
    const assist = equipment(la, 'Assisted pull-up / dip machine', '', 'assisted', 'Strength area', ['assisted-pull-up', 'assisted-dip'], true, 'Presence confirmed; brand and assistance range unknown.');
    setup(la, 'Assisted pull-up', 'Back', [req(assist, 'assisted-pull-up')], assist, 'assistance');
    setup(la, 'Assisted dip', 'Chest', [req(assist, 'assisted-dip')], assist, 'assistance');
    const row = equipment(la, 'Dedicated seated cable-row station', '', 'pin', 'Cable stations', ['low-pulley', 'row-seat'], true, 'Footplates and interchangeable handles confirmed; brand and pulley ratio unknown.');
    const neutral = catalog.equipment.find(e => e.gymId === la && e.capabilities.includes('neutral-grip-handle'));
    const straight = catalog.equipment.find(e => e.gymId === la && e.capabilities.includes('straight-cable-bar'));
    setup(la, 'Seated cable row', 'Back', [req(row, 'row-seat'), req(neutral.id, 'neutral-grip-handle')], row, 'stack');
    // Reuse the known pulldown and crunch machines rather than inventing duplicates.
    const pulldown = catalog.equipment.find(e => e.gymId === la && e.name === 'Lat Pulldown' && e.loading === 'pin');
    setup(la, 'Neutral-grip cable pulldown', 'Back', [req(pulldown.id, 'machine'), req(neutral.id, 'neutral-grip-handle')], pulldown.id, 'stack', true, 'Interchangeable handles confirmed.');
    setup(la, 'Straight-bar cable pulldown', 'Back', [req(pulldown.id, 'machine'), req(straight.id, 'straight-cable-bar')], pulldown.id, 'stack', true, 'Interchangeable handles confirmed; grip width is a setup note.');
    const crunch = catalog.equipment.find(e => e.gymId === la && e.name === 'Abdominal Oblique Crunch');
    setup(la, 'Machine abdominal crunch', 'Core', [req(crunch.id, 'machine')], crunch.id, 'plates-per-side', true, 'Regular straight-ahead crunches confirmed on this existing machine.');
    catalog.seedRevision = 2;
    catalog.seedUpdates = [{ revision: 2, ...Object.fromEntries(['equipment', 'exercises', 'setups'].map(kind => [kind, catalog[kind].filter(e => !existing[kind].has(e.id)).map(e => e.id)])) }];
    return catalog;
  }
  const api = { seedCatalog };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.WorkoutCatalog = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

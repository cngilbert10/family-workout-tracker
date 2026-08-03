(function () {
  'use strict';

  const profiles = {
    cory: {
      id: 'cory',
      name: 'Cory',
      programId: 'cory-six-week-2026-v1',
      programName: '6-Week Workout Tracker',
      startDate: '2026-08-01',
      legacyStorageKey: 'cory-workout-tracker-v1',
      legacyAppName: '6-Week Workout Tracker',
      exportFilePrefix: 'cory-workout-backup',
      accent: '#2356a8',
      weeks: {
        1: { name: 'Re-entry', rir: '4 RIR', guidance: 'Easy technique-first week. Do not add extra sets.' },
        2: { name: 'Build', rir: '3 RIR', guidance: 'Add prescribed sets and small rep improvements.' },
        3: { name: 'Build', rir: '2–3 RIR', guidance: 'Continue adding reps or the smallest load increment.' },
        4: { name: 'Overload', rir: '1–2 RIR', guidance: 'Hard sets, but keep form controlled and pain-free.' },
        5: { name: 'Peak', rir: '1–2 RIR', guidance: 'Peak volume. Only final isolation sets may reach 0–1 RIR.' },
        6: { name: 'Deload', rir: '4–5 RIR', guidance: 'Reduce volume and use roughly 85–90% of Week 5 loads.' }
      },
      days: [
        { key: 'sat', label: 'Sat', full: 'Saturday', name: 'Push' },
        { key: 'sun', label: 'Sun', full: 'Sunday', name: 'Pull' },
        { key: 'mon', label: 'Mon', full: 'Monday', name: 'Lower A' },
        { key: 'wed', label: 'Wed', full: 'Wednesday', name: 'Upper' },
        { key: 'fri', label: 'Fri', full: 'Friday', name: 'Lower B' }
      ],
      plan: {
        sat: [
          ['Low-incline dumbbell press', '8–12', [2, 3, 3, 3, 3], '2–3 min'],
          ['Neutral-grip machine chest press', '8–12', [2, 3, 3, 3, 3], '2–3 min'],
          ['Cable lateral raise', '12–20', [2, 2, 3, 3, 3], '60–90 sec'],
          ['Rope triceps pressdown', '10–15', [2, 2, 3, 3, 3], '60–90 sec'],
          ['Cable fly or pec deck', '10–15', [1, 1, 1, 2, 2], '60–90 sec'],
          ['Overhead rope triceps extension', '10–15', [1, 1, 1, 1, 2], '60–90 sec']
        ],
        sun: [
          ['Neutral-grip lat pulldown', '8–12', [2, 3, 3, 3, 3], '2–3 min'],
          ['Chest-supported dumbbell row', '8–12', [2, 3, 3, 3, 3], '2–3 min'],
          ['Seated neutral-grip cable row', '10–15', [2, 2, 3, 3, 3], '90–120 sec'],
          ['Incline dumbbell curl', '8–12', [2, 2, 3, 3, 3], '60–90 sec'],
          ['Reverse pec deck', '12–20', [1, 1, 1, 2, 2], '60–90 sec'],
          ['Rope hammer curl', '10–15', [1, 1, 1, 1, 2], '60–90 sec']
        ],
        mon: [
          ['Leg press', '8–12', [2, 3, 3, 3, 3], '2–3 min'],
          ['Dumbbell Romanian deadlift', '8–12', [2, 3, 3, 3, 3], '2–3 min'],
          ['Leg extension', '10–15', [2, 2, 3, 3, 3], '90 sec'],
          ['Seated leg curl', '10–15', [2, 2, 3, 3, 3], '90 sec'],
          ['Standing calf raise', '8–15', [1, 1, 1, 2, 2], '60–90 sec'],
          ['Cable crunch', '10–15', [1, 1, 1, 1, 2], '60–90 sec']
        ],
        wed: [
          ['Neutral-grip flat dumbbell press', '8–12', [2, 3, 3, 3, 3], '2–3 min'],
          ['Assisted pull-up or neutral pulldown', '8–12', [2, 3, 3, 3, 3], '2–3 min'],
          ['Chest-supported row machine', '8–12', [2, 2, 3, 3, 3], '2 min'],
          ['Pec deck or cable fly', '10–15', [2, 2, 3, 3, 3], '90 sec'],
          ['Cable lateral raise', '12–20', [1, 1, 1, 2, 2], '60–90 sec'],
          ['Rope pressdown', '10–15', [1, 1, 1, 2, 2], '60–90 sec'],
          ['Bayesian cable curl', '10–15', [1, 1, 1, 1, 2], '60–90 sec']
        ],
        fri: [
          ['Hack squat or 45-degree leg press', '8–12', [2, 3, 3, 3, 3], '2–3 min'],
          ['Glute-drive machine or dumbbell hip thrust', '8–12', [2, 3, 3, 3, 3], '2–3 min'],
          ['Lying leg curl', '10–15', [2, 2, 3, 3, 3], '90–120 sec'],
          ['Dumbbell Bulgarian split squat', '8–12 each', [2, 2, 3, 3, 3], '2 min'],
          ['Seated calf raise', '10–15', [1, 1, 1, 2, 2], '60–90 sec'],
          ['Machine abdominal crunch', '10–15', [1, 1, 1, 1, 2], '60–90 sec']
        ]
      },
      deloadStrategy: 'cory-fixed',
      dayOfWeekMap: { 6: 'sat', 0: 'sun', 1: 'mon', 3: 'wed', 5: 'fri' },
      restDayFallback: null,
      beforeStartMessage: null,
      restDayMessage: 'Today is a rest day; showing the next selectable training day',
      progression: 'When every work set reaches the top of the rep range at the target RIR, increase by the smallest available weight increment next time. Otherwise, keep the weight and add one rep where possible.',
      deloadProgression: 'Keep 4–5 reps in reserve. Use about 85–90% of your Week 5 load and stop every set well before failure.',
      regularSubtitle: 'Working sets only; warm-ups are not logged',
      deloadSubtitle: 'Reduced-volume deload session',
      programNotes: ''
    },

    via: {
      id: 'via',
      name: 'Via',
      programId: 'via-six-week-2026-v1',
      programName: '6-Week Hypertrophy Tracker',
      startDate: '2026-08-07',
      legacyStorageKey: 'wife-hypertrophy-tracker-v1',
      legacyAppName: '6-Week Hypertrophy Tracker',
      exportFilePrefix: 'via-hypertrophy-workout-backup',
      accent: '#7c3db6',
      weeks: {
        1: { name: 'Re-entry', rir: '4 RIR', guidance: 'Technique-first week with conservative starting loads.' },
        2: { name: 'Build', rir: '3 RIR', guidance: 'Add the prescribed sets and improve repetitions where possible.' },
        3: { name: 'Build', rir: '2–3 RIR', guidance: 'Continue adding repetitions or the smallest available load increment.' },
        4: { name: 'Overload', rir: '1–2 RIR', guidance: 'Higher volume and challenging sets with controlled form.' },
        5: { name: 'Peak', rir: '1–2 RIR', guidance: 'Peak volume. Only the final set of safe isolation exercises may reach 0–1 RIR.' },
        6: { name: 'Deload', rir: '4–5 RIR', guidance: 'Use about half the Week 5 sets and roughly 85–90% of Week 5 loads.' }
      },
      days: [
        { key: 'fri', label: 'Fri', full: 'Friday', name: 'Glutes & Hams' },
        { key: 'sat', label: 'Sat', full: 'Saturday', name: 'Push' },
        { key: 'sun', label: 'Sun', full: 'Sunday', name: 'Back & Biceps' },
        { key: 'mon', label: 'Mon', full: 'Monday', name: 'Quads & Calves' }
      ],
      plan: {
        fri: [
          ['Glute-biased 45° back extension', '8–12', [2, 3, 3, 4, 4], '2 min', 'Round the upper back slightly, keep the chin tucked, drive the hips into the pad and finish by squeezing the glutes—not by leaning backward. Hold a plate or dumbbell when body weight becomes easy.'],
          ['Barbell Romanian deadlift', '6–10', [2, 2, 3, 3, 4], '2–3 min', 'Keep the bar close, push the hips backward and stop when the hamstrings are strongly stretched without losing torso position.'],
          ['Seated leg curl', '10–15', [2, 2, 3, 3, 3], '90–120 sec', 'Control the stretch and squeeze; avoid bouncing out of the bottom.'],
          ['Reverse dumbbell lunge · long stride', '8–12 each', [2, 2, 2, 3, 3], '2 min', 'Use a longer step and a modest forward torso lean to emphasize the glutes.'],
          ['Hip-abduction machine', '12–20', [2, 2, 2, 2, 3], '60–90 sec', 'Use a controlled range and pause briefly in the fully abducted position.'],
          ['Standing calf raise', '10–15', [2, 2, 2, 3, 3], '60–90 sec', 'Pause in the stretched bottom position and finish with a full calf contraction.']
        ],
        sat: [
          ['Low-incline barbell or dumbbell press', '6–10', [2, 3, 3, 4, 4], '2–3 min', 'Choose one version and keep it for the full block. Use a low incline and a controlled bottom position.'],
          ['Machine chest press', '8–12', [2, 2, 3, 3, 3], '2 min', 'Keep the shoulder blades stable against the pad and use a pain-free range.'],
          ['Seated dumbbell shoulder press', '8–12', [2, 2, 2, 3, 3], '2 min', 'Keep the ribs down and press without excessively arching the lower back.'],
          ['Cable lateral raise', '12–20', [2, 2, 3, 3, 4], '60–90 sec', 'Lead with the elbow and stop before the upper trap takes over.'],
          ['Rope triceps pressdown', '10–15', [2, 2, 2, 3, 3], '60–90 sec', 'Keep the upper arms still and fully extend the elbows under control.'],
          ['Overhead cable triceps extension', '10–15', [1, 2, 2, 2, 3], '60–90 sec', 'Allow a comfortable stretch behind the head while keeping the elbows relatively fixed.']
        ],
        sun: [
          ['Neutral- or medium-grip lat pulldown', '8–12', [2, 3, 3, 4, 4], '2 min', 'Drive the elbows down toward the ribs and avoid turning the movement into a backward lean.'],
          ['Chest-supported row', '8–12', [2, 3, 3, 4, 4], '2–3 min', 'Keep the chest against the pad and pull through the elbows.'],
          ['Single-arm cable row', '8–12 each', [2, 2, 3, 3, 4], '90–120 sec', 'Reach into a controlled stretch, then row without twisting the torso.'],
          ['Straight-arm cable pulldown', '10–15', [2, 2, 2, 3, 3], '60–90 sec', 'Keep a slight elbow bend and move through shoulder extension rather than triceps extension.'],
          ['Dual-cable rear-delt fly', '12–20', [2, 2, 3, 3, 3], '60–90 sec', 'Set the pulleys near shoulder height, cross the cables, keep a slight elbow bend and sweep the arms outward without turning it into a row.'],
          ['Incline dumbbell curl', '8–12', [2, 2, 2, 3, 3], '60–90 sec', 'Keep the upper arms behind the torso and avoid swinging the dumbbells.']
        ],
        mon: [
          ['High-bar back squat or hack squat', '6–10', [2, 3, 3, 4, 4], '2–3 min', 'Choose one version for the entire block. Use the deepest controlled range that keeps the feet stable.'],
          ['Leg press · quad-biased stance', '8–12', [2, 2, 3, 3, 4], '2–3 min', 'Place the feet slightly lower on the platform, keep the heels down and stop before the pelvis rolls under.'],
          ['Bulgarian split squat · quad bias', '8–12 each', [2, 2, 2, 3, 3], '2 min', 'Use a moderately short stance, keep the torso relatively upright and allow the front knee to travel forward naturally.'],
          ['Leg extension', '10–15', [2, 2, 3, 3, 4], '60–90 sec', 'Control the lowering phase and squeeze the quads at the top.'],
          ['Seated calf raise', '10–15', [2, 2, 2, 3, 3], '60–90 sec', 'Use a full stretch at the bottom and avoid bouncing.'],
          ['Cable or machine abdominal crunch', '10–15', [2, 2, 2, 2, 3], '60–90 sec', 'Curl the ribs toward the pelvis rather than simply hinging at the hips.']
        ]
      },
      deloadStrategy: 'half-week-five',
      dayOfWeekMap: { 5: 'fri', 6: 'sat', 0: 'sun', 1: 'mon' },
      restDayFallback: 'fri',
      beforeStartMessage: 'Program has not started yet; showing the first workout.',
      restDayMessage: 'Today is a rest day; showing Friday’s workout for this program week.',
      progression: 'Use double progression: keep the same weight and add repetitions until every work set reaches the top of its range at the target RIR. Then increase by the smallest available weight increment and return toward the bottom of the rep range.',
      deloadProgression: 'Use about 85–90% of the load used in Week 5 and stop every set with 4–5 reps in reserve. Do not add sets or train to failure.',
      regularSubtitle: 'Working sets only; warm-up sets are not logged',
      deloadSubtitle: 'Reduced-volume deload session',
      programNotes: 'Warm-up sets are not included. Rest 2–3 minutes after compound lifts and 60–120 seconds after isolation work. Keep the exercise selection stable for all six weeks so progress is easy to measure.'
    }
  };

  window.WORKOUT_PROFILES = profiles;
}());

# Family Workout Tracker

A phone-first, offline PWA for Cory and Via. Version 3 starts with an empty program library and a seeded equipment catalog for LA Fitness – Shepherd and Planet Fitness – Shepherd. There are no runtime dependencies, AI API keys, accounts, or automatic synchronization.

## Create a program with an AI conversation

1. Open **Gyms** and review the inventory. Correct uncertain machines and add missing equipment/setups. Unknown brands or weight ranges do not prevent using otherwise verified equipment.
2. Open **Plan with AI**. Enter goals, constraints, number of weeks (1–52), start date, training weekdays, and default/alternative gyms for each day.
3. Optionally include the selected profile’s recent machine-specific performance. Preview the exact packet before sharing it.
4. Download the `.txt` packet or copy it into your AI chat. Discuss exercise choices, weekly volume increases, and a deload. The packet includes the current catalog, exact JSON schema, and a valid format example.
5. Ask the AI for a complete program JSON file or JSON code block. Save the file somewhere your phone can access, or copy the JSON text.
6. On the phone, open **Programs → Import from AI**. Choose the file or paste the JSON, then **Review program**. Invalid references, missing weeks, and unverified setups must be resolved before saving. **Copy correction request** provides feedback to take back to the AI.
7. Review weekly set totals, changes, deload flags, gym variants, and prescriptions. Edit the controls or JSON as needed, then save the new template.
8. Select a start date and **Start for Cory/Via**. Starting a template creates a separate program run; previously saved programs and workouts remain available.

Programs prescribe every week explicitly. The app does not extrapolate volume, generate exercise substitutions, or convert weights between machines. A final deload is requested by default, but the AI/user can intentionally prescribe another schedule. Program weeks are seven-day periods anchored to the selected start date; each selected weekday occurs once within each period.

## Train and track

- Choose a week, training day, and actual gym, then **Start workout**. Starting snapshots the day’s prescriptions.
- Log weight, reps, optional RIR, completion, and setup/side notes. Values save when an input changes (leaving the field); completed sets require weight and reps.
- The equipment selector supports explicit substitutions. Its choice is remembered for that slot/gym in the workout. Already entered sets keep their original machine attribution when you change the selector or gym.
- Weight labels specify stack reading, assistance, each stack, per-dumbbell weight, added plates per side, total added weight, or total weight including the bar. Review the convention in **Gyms → exercise → Edit setup** if needed. Unknown sled/bar weights and pulley ratios are never filled in automatically.
- Previous performance is shown only for the same profile, exercise, gym, setup, required equipment/capabilities, and load convention. Higher assistance means more assistance, not more weight lifted.
- **Edit future workouts** changes the active run. Started workout prescriptions remain unchanged. Editing a library template affects future runs only. Old runs and their logs are accessible from **Programs**.

## Clean up programs

In **Programs**, the active program appears first. Expand **Program Runs** to see previous runs and their workouts, or **Program Templates** to start a reusable plan. The same name can appear in both sections. Expand **Archived** to see archived runs and templates separately.

Open **⋮** on one entry or tap **Manage** in a section to select several. Each selection applies only to that section. Switching sections with **Manage** clears the previous selection. Archive the run and its template separately to hide both. Archive choices are personal and included in profile backups. Library exports still include all shared templates.

- Expand **Archived** to view workouts, restore an entry, or start a fresh run. Starting again from a run uses its saved plan. Restoring a run leaves your current program active. Use **Make active** to switch.
- Archiving the active run requires confirmation and leaves you with no active program. Bulk cleanup excludes the active run. Archived workouts still count toward previous performance and optional AI planning history.
- Deleting inactive or archived runs removes their workouts and sets from that profile, including previous performance and future AI planning. Review the totals before confirming. The workout count includes started workouts with no sets. Exercise counts use distinct exercises across all recorded sets, including incomplete ones. If the selection totals five or more workouts, type `DELETE` to proceed. Archive instead to keep the history.
- Shared templates stay saved when runs are deleted. You can delete a template only when neither profile has any runs linked to it. Deleting a template removes it for both profiles on this device. A protected selection blocks the entire deletion.

## Catalog maintenance

The seed contains 117 equipment entries, 79 exercises, and 197 setups. It includes separate LA Fitness leg-extension brands and Planet Fitness yellow circuit stations, consolidated duplicate abdominal entries, confirmed cable attachments, and fixed-weight Planet Fitness dumbbells/bars. The additional LA Fitness Life Fitness leg curl and the unspecified circuit leg-curl position require verification.

The confirmed follow-up audit adds LA Fitness flat/incline/decline barbell bench stations, assisted pull-up/dip equipment, a dedicated seated cable row, and interchangeable-handle pulldown options. Both gyms have unassisted pull-up/dip stations, captain’s chairs, and confirmed flat/incline Smith bench setups. Regular crunches use LA Fitness’s existing oblique-crunch machine; no duplicate crunch machine is created. Planet Fitness has no standalone preacher bench. Bodyweight exercise logs record added weight: enter 0 for bodyweight only.

Version 3.1 applies an additive catalog revision to existing v3 storage once. Existing machine IDs, edited names, retired equipment, templates, runs, and logs are retained. Updating the preview does not reset test data; activate **Refresh and update** when the new shell is ready.

Equipment availability and exercise setups are separate. An incline dumbbell press requires both dumbbells and an appropriate bench; a cable fly requires a dual-pulley station and handles. A setup is available only when every required component and capability is verified and active.

Use **Equipment** to edit names, brands, locations, ranges, increments, notes, verification, and retirement. Use **Available exercises** to inspect requirements and edit load conventions/setup verification. Forms support adding equipment, exercises, and setups. The advanced JSON editor supports editing existing component requirements and capabilities. Keep permanent IDs stable and retire used equipment instead of deleting it. The library is curated and expandable, not an exhaustive list of every possible movement.

## Transfers and data safety

- **Export library** shares the catalog and all templates without workout history.
- **Export Cory/Via backup** includes the library and only that person’s program runs and sessions.
- Transfer files using your normal phone file-sharing method, then import them in **Data**. Preview counts, target profile, and conflicts before applying.
- Conflicting IDs keep local entries by default. Explicitly choose incoming replacement when desired. Imports merge new entries and validate the resulting references before saving.
- **Undo last import / catalog edit** restores the entire pre-operation snapshot, including both profiles. Any changes made after that snapshot are also reverted; export a current backup first if those changes need to be retained.
- Clearing browser storage removes local data. Export before changing devices. Downloads and copy/paste are user initiated; nothing is sent to an AI automatically.

On first launch, v3 creates new storage and removes this app’s old v1 history keys and old import rollback. Profile preferences are retained. The reset marker prevents later launches from deleting new-version data. Old backup formats and legacy programs are intentionally unsupported. Malformed new-version storage is preserved with a recovery-download option rather than silently reset.

## Run and test

Run `node dev-server.cjs` (or `npm start`) and open [the local app](http://127.0.0.1:8000/). No installation is needed to run the app or core tests.

```powershell
npm test
```

For the optional browser integration suite, install the development dependency and browser once:

```powershell
npm install
npx playwright install chromium
npm run test:browser
```

Alternatively set `BROWSER_CHANNEL=chrome` or `msedge` to use an installed browser. The browser suite uses an isolated temporary browser profile, starts its own localhost server on port 8173, and writes screenshots to ignored `test-results/`. It covers mobile file/paste import, planning packet download, mixed-machine/gym logging, snapshot preservation, profile isolation, backup conflicts/rollback, and offline reload.

## Deploy and update

Publish the root static files to GitHub Pages or another HTTPS host. All asset paths are relative. No build step or backend is required.

The service worker precaches the versioned app shell. **Refresh and update** activates a waiting update when the user chooses. App and service-worker versions must match, and all runtime assets must be included in the shell cache. Existing v3 histories are independent of the shell cache.

## Code organization

- `catalog.js`: seed inventory, curated exercises, and setup mappings.
- `core.js`: program JSON schema, validation, availability, storage reset, session snapshots, history matching, packets, and transfers. Shared between the browser and Node tests.
- `app.js`: phone UI, review/edit forms, logging, download/import, and offline update controls.
- `tests/`: domain and browser integration checks; no legacy sibling repositories are needed.

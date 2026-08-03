# Family Workout Tracker

A dependency-free, phone-first PWA containing Cory's and Via's original six-week workout programs. Both profiles use the same deployed app, while workout histories and the remembered default profile remain local to each phone and browser.

## Programs

- **Cory:** starts Saturday, August 1, 2026; Push, Pull, Lower A, Upper and Lower B schedule.
- **Via:** starts Friday, August 7, 2026; Glutes & Hams, Push, Back & Biceps and Quads & Calves schedule.

The original exercise selection, order, rep ranges, rest guidance, weekly set progression, progression rules, technique cues and Week 6 deload calculations are preserved separately for each profile.

## Run locally

Serve this directory over HTTP rather than opening `index.html` directly:

```powershell
python -m http.server 8000
```

Then open `http://localhost:8000/`.

## Install with GitHub Pages

1. Publish these files at the root of the `family-workout-tracker` repository.
2. In GitHub, open **Settings → Pages**.
3. Deploy from the `main` branch and `/(root)`.
4. Open the published URL on each phone and install or add it to the home screen.
5. Choose Cory on Cory's phone and Via on Via's phone. The choice is remembered independently on each device.

## Migrate old workout history

On each person's phone:

1. Open the old workout tracker.
2. Select **Export backup** and save the JSON file.
3. Open the Family Workout Tracker.
4. Select **Import backup** in Profile data.
5. The app recognizes the old backup and routes it to Cory or Via automatically.
6. Review the profile and saved-set count, then import.
7. Confirm several old entries are visible before removing the old home-screen shortcut.

Import creates a one-step rollback copy. **Undo last import** restores the profile to its exact pre-import state. The source file and old app storage are never deleted.

If all apps use the standard `cngilbert10.github.io` GitHub Pages origin in the same browser, Settings can also detect old local data directly and offer a migration review.

## Data safety

- Cory and Via histories use different localStorage keys.
- Export produces a versioned backup for only the active profile.
- Import supports both original version-1 backups and new Family Workout Tracker backups.
- Clearing history affects only the active profile.
- There is no backend, account, authentication or synchronization. Moving to another browser or phone requires export and import.

## Offline updates

The service worker caches the full app shell. When a new version is available, the app shows **Refresh and update** in Settings instead of interrupting an active workout. Updating the app does not touch localStorage history.

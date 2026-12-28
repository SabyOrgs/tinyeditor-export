# TinyCodeCamp editor with save and load

A copy of the [TinyCodeCamp editor](https://github.com/SabyOrgs/tinyeditor) that can save projects to files and load them back. It is a modified copy of [TurboWarp/scratch-gui](https://github.com/TurboWarp/scratch-gui), taken at commit `0c3d0c23fbfda3d69ee9301851c527ea52c9b436`, and is licensed under GPL-3.0 (see `LICENSE`).

TinyCodeCamp is not affiliated with TurboWarp, Scratch, the Scratch Team or the Scratch Foundation.

## What this copy adds

The original editor sits inside the TinyCodeCamp site, which saves the work. This copy is opened on its own, so it has a bar at the top with a **File** menu:

- **Save to your computer** (Ctrl+S, or Cmd+S on a Mac) downloads the project as a standard `.sb3` file, named after the project title. It opens on scratch.mit.edu and in the Scratch app.
- **Load from your computer** opens `.sb3`, `.sb2` and `.sb` files, after asking. If a file can't be opened, it says why and keeps the current project.
- Closing or reloading the tab with unsaved changes gives a warning.
- Unsaved work is backed up in the browser every minute, and **Restore last session** is offered the next time. This is separate from saving to a file.
- All of Scratch's extensions are back, under the button at the bottom left.

There is no login, server or database: projects never leave the computer. The only things that go online are these extensions, when a project uses them:

- Text to Speech and Translate send the words to `trampoline.turbowarp.org`, run by TurboWarp.
- micro:bit, LEGO and Go Direct talk to the Scratch Link app on the same computer.

Video Sensing and Face Sensing use the camera, but the pictures stay in the browser. Face Sensing is a copy of [TurboWarp's extension](https://extensions.turbowarp.org/lab/face-sensing.js) (MPL-2.0), kept in `static/extensions/`.

When the editor is shown inside another page, or with `?mode=play`, none of this appears and it works like the original.

The code is in `src/academy/`: `file-bar.jsx`, `project-files.js`, `file-names.js`, `last-session.js` and `standalone.js`.

## What was changed from TurboWarp

- `src/academy/`: the page, message bridge, check runner, palette filter, custom blocks and phone layout.
- TurboWarp's menu bar, extension gallery, cloud variables, packager and addons are gone. Inside another page, only the Pen and Music extensions remain.
- The sprite, backdrop and sound libraries are replaced by original files made by `scripts/make-library.mjs`.

## Build

    npm ci
    NODE_ENV=production ACADEMY_HOSTS=https://your-site.example npx webpack

| Build variable | Meaning |
|---|---|
| `ACADEMY_HOSTS` | Comma-separated origins allowed to talk to the editor |
| `ACADEMY_REPOSITORY` | Public address of this repository, shown on `source.html` |
| `ACADEMY_COMMIT` | Deployed commit, shown on `source.html` |
| `ACADEMY_TEST` | `1` exposes test hooks. Never set in production |

The built site is in `build/`. At run time the container's `ACADEMY_HOST` is the origin allowed to embed the editor. By default that is only the editor itself.

## Test

    npm test
    node test/e2e.mjs          # after a build; or: firefox, or the path to Chrome or Edge


## Messages

Every message is `{v: 1, id, type, payload}`. From the host: `load`, `export`, `export_blocks`, `run_checks`, `control`, `panel`. From the editor: `ready`, `loaded`, `load_failed`, `failed`, `changed`, `exported`, `exported_blocks`, `check_result`, `activity`.

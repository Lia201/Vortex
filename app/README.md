# Vortex

Vortex is an offline Windows editor for low-poly characters. The opening Fox Ranger is an editable project with a short Idle clip. Choose **File → New project** for an empty scene.

## Run locally

Use `../release/installer/Vortex-Setup-0.2.0-x64.exe` for a guided installation with file association. Alternatively open `../release/Vortex/Vortex.exe` on Windows x64. Keep the entire Vortex directory together. The portable build is unsigned and includes Electron. It needs no account, network connection, Node installation or server. Hardware-accelerated WebGL 2 is recommended.

To register the file extension, optionally run `Associate.cmd` from the portable directory after placing it in its permanent location. This updates the current user's Windows file association for `.vortex` files. You may still need to choose Vortex under Windows Default Apps.

## Develop

Use Node.js 22.17 or compatible and npm. From the app directory in PowerShell, run `npm.cmd ci`, then `npm.cmd run desktop`. The initial dependency and Electron runtime download requires internet access. Subsequent desktop launches use local files.

| Command | Result |
| --- | --- |
| `npm.cmd run dev` | Build and open the offline Electron editor |
| `npm.cmd run build` | Strict TypeScript checks and a production bundle in dist |
| `npm.cmd start` | Launch Electron from the existing bundle |
| `npm.cmd run desktop` | Rebuild and launch Electron |
| `npm.cmd test` | Node tests for mesh operations, primitives, templates and file validation |
| `npm.cmd run test:desktop` | Build and exercise Electron with an isolated profile and temporary files |
| `npm.cmd run installer` | Build a Windows x64 installer with electron-builder |
| `npm.cmd run mac` | Prepare a macOS DMG on a Mac |
| `npm.cmd run linux` | Prepare an AppImage on Linux |
| `npm.cmd run package` | Assemble the Windows portable folder using the installed Electron runtime |

Close Vortex before overwriting the portable build. To check the packaged executable in PowerShell, run `$env:VORTEX_PACKAGED='1'` then `node tests/check.cjs`. The script substitutes temporary file paths for native dialogs.

## First model

1. Orbit with the right mouse button. Middle-drag pans and the wheel zooms. Click an axis to align the camera. **F** frames the selection. Use **View → All** if the model leaves the viewport.
2. Select a part in the scene tree or viewport. Shift-click or drag a box for multiple selections. Drag a tree row onto a parent. Right-click a row for reordering and unparenting. Rename in the field above Transform.
3. Use **G**, **R** or **S** and drag a handle. Enter numeric values in Transform, then press Enter. Escape cancels a gizmo drag. Select Local or Global, and use the magnet for snapping. Configure spacing in View.
4. Open Edit with **Tab**. Use **1**, **2** or **3** for vertices, edges or faces. Click the nearest vertex or edge on a face, or drag a selection box. Alt-click in X-ray selects the farthest hit. **A** selects all components.
5. Try **E** on a face, **I** to inset, or **Mesh → Adjust operation** for an editable preview. Select opposite edges on a face for Knife. Use Loop cut on one quad edge. Apply topology-changing modifiers before selecting generated faces.
6. Paint uses the active material. Brush assigns faces, Sample picks a material, Replace changes matching material slots on that object, and Fill covers the object. For visible vertex colors and texture painting, assign a white base material. Open **UV & texture editor** to project and pack UVs or draw pixels.
7. Choose **Character → Create character** to add a template. Select its root and choose **Character → Rigging → Auto-rig character**. In Rig mode select a bone to edit its rest transform, add a child or paint weights. Shift-click removes a weight. In Animate, transform a bone or part at a frame to insert a key. Use the timeline settings for clips, interpolation, ghost poses and presets.
8. Save editable work with **Ctrl+S**. Use **Ctrl+Shift+S** for another path. **Ctrl+Z** and **Ctrl+Shift+Z** undo and redo. Shortcuts are editable in Help.

## Reference workflow

Drop one or more images on the viewport or use File → Add Reference Image. Supported formats are PNG, JPG, JPEG, WebP, BMP and the first frame of GIF. Use the References section under Scene to assign front, back, left, right, top or bottom orthographic views. All keeps the reference facing the camera. To use different parts of a single sheet, duplicate the guide and offset each copy.

Alt-drag in the viewport with the reference controls open to move the selected image. Add Shift for scale or Ctrl for rotation. Use the fields for precise offsets. The crosshair centers the reference. Choose front or behind and adjust the two opacity sliders independently. Lock a guide to protect its transforms, then use New trace mesh. Click points in order, Enter to create a face and E to extrude. Place vertex in Edit mode adds points to an existing mesh. Change views to work on depth.

Images are embedded in .vortex files and excluded from interchange exports. Project files grow with the size of the embedded images.

## Files and architecture

- Native projects contain versioned JSON. Keep the .vortex file as your editable source. It includes polygon loops, per-corner UVs, material images as data URLs, node hierarchy, transformations, weights, animation clips, modifier stacks, camera and view settings.
- Local IndexedDB stores one recovery snapshot after a 1.5 second editing pause and up to six recently saved or opened project snapshots by project name. Save to disk regularly. Opening a recent snapshot asks for a destination on the next save.
- GLB and glTF use Three.js interchange with triangle geometry, textures, bones and animation. Select companion buffers and images together when importing external glTF. OBJ is geometry-only with UVs and normals. Model import opens a new project. Check scale and orientation in the target engine.
- `src/core` holds polygon data, modelling operations, primitive and character construction, and GPU geometry conversion. `src/state.ts` tracks changes with Immer patches in Zustand. `src/viewport.ts` owns Three.js and picking. `src/ui` hosts React panels. Files, interchange and rigs have dedicated modules. Electron runs a sandboxed renderer and a restricted preload bridge.

## Current limits

This is an initial release for low-poly meshes. Test on a copy before complex edits.

- The topology tools work best on simple manifold meshes. Knife splits selected edges. Bevel is intended for isolated edges. Edge rings follow quads. Normal recalculation uses a center heuristic. Concave solids, complex boundaries and intersecting edits can need manual cleanup.
- Modifier Array creates one offset copy. Decimation uses vertex clustering. Subdivision is linear. Except for Decimate, each modifier accepts up to 50,000 input faces. Expensive edits run on the renderer thread.
- UV projection and packing operate per polygon. Seams are stored for reference. Connected seam-based unwrap and advanced texture tools are unfinished.
- Template auto-rig uses rigid part weights. Distance binding and manual weight painting support blended deformation. IK is an iterative short-chain pose tool. Retargeting and advanced constraints are outside this release.
- Export triangulates the evaluated mesh. Round trips through interchange formats can split meshes by material and resample animation. No engine-specific certification, FBX, compressed glTF, OBJ material library import or export, or installer is included.

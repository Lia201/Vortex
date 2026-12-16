# Vortex 0.2.0

Vortex is an offline low-poly character editor and a static distribution website. They live in separate packages. The repository root provides shortcuts for both.

## Install on Windows

Run [Vortex Setup](release/installer/Vortex-Setup-0.2.0-x64.exe) on Windows x64 and choose an installation folder. The local build is unsigned. Its SHA-256 checksum is in [SHA256SUMS.txt](website/downloads/SHA256SUMS.txt). The app uses local files and requires no browser, account, development server or Node installation at runtime.

Open the [editor guide](website/guide.html) for controls, reference modelling and animation. See [desktop development](app/README.md) for editor-specific build and test instructions.

## Repository commands

Use Node 22.17 or compatible and npm. In PowerShell, substitute npm.cmd if script execution is disabled. From this directory, install dependencies with `npm ci --prefix app` and `npm ci --prefix website`.

| Command | Result |
| --- | --- |
| `npm run desktop` | Build and launch the Electron application |
| `npm test` | Run desktop engine, project and reference tests |
| `npm run test:desktop` | Run end-to-end tests using Electron in isolated temporary profiles |
| `npm run installer` | Build the Windows x64 NSIS installer in release/installer |
| `npm run distribute` | Rebuild the installer, stage it and its checksum, then generate website/dist |
| `npm run dev` | Serve the product website with Vite |
| `npm run build` | Build the static site with the staged installer |

## Distribution

The website has its own [build instructions](website/README.md). Its download buttons serve the same installer as the release folder. Deploy the entire website/dist directory to a static host that supports files larger than 110 MiB. Generated binaries are excluded from source control.

The GitHub workflow in .github/workflows/release.yml runs on a pushed version tag matching both packages, such as v0.2.0. It builds and tests the products on Windows, creates a GitHub Release containing the executable and checksum, and uploads the website as a workflow artifact. Hosting the site is a separate operation. Local builds never publish a release.

macOS DMG and Linux AppImage configurations are provided for future native builds. Only Windows x64 is available here.

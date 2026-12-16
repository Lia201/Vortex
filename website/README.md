# Vortex distribution website

This package contains the landing page, local fonts and screenshots, and the user guide. Run commands from website/ using Node 22.17 or compatible.

- Install dependencies with `npm ci`.
- For a standalone site build, provide an existing installer with the VORTEX_INSTALLER environment variable set to its absolute path. Alternatively stage the Windows build from this repository with `node build.mjs --stage`.
- Run `npm run dev` to serve this folder. The website works from a subdirectory.
- Run `npm run build` to copy static assets and the installer into dist and generate the SHA-256 manifest. A missing installer fails the build. Use --stage again when replacing a previous local installer.
- Run `npm test` to validate built links and installer hashes.
- Run `npm run preview` to serve dist. With Chrome installed, use `node review.cjs http://localhost:4173/` to exercise the responsive layout, model views and editor screenshots. Set DOWNLOAD_TEST=1 to download and verify the executable through the browser.

The website uses the bundled Inter and Space Grotesk font files under their included licenses. All screenshots and the two display modes of Fox Ranger come from the editor. To regenerate them, build the editor and run `node tests/capture.mjs` from app/.

# Gilang Yuda Pratama — Portfolio (Full Revised Package)

This package keeps the public website and admin UI on GitHub Pages, while Google Apps Script handles authentication and data operations.

## Files and destinations

### GitHub repository root (`gil037/portofolio_gilang`)
- `index.html` — public portfolio homepage.
- `admin.html` — admin dashboard with magic-link sign-in.
- `config.js` — Apps Script URL and safe public fallback contact links.

### Google Apps Script project
- `Code.gs` — magic-link authentication, Sheets storage, public JSONP read endpoint, and Drive image upload.
- `Bridge.html` — secure bridge between the Apps Script web app and GitHub-hosted admin page.

## Existing website and backend configuration

The `config.js` in this package is already configured for:
- GitHub Pages site: `https://gil037.github.io/portofolio_gilang/`
- Apps Script Web App URL: `https://script.google.com/macros/s/AKfycbwea5JNvmcGPjAe8Hi7PsTOmoOyekqgkV49Vd36l8asgRCY7tjD5XW_aDagIQHQS4WhcA/exec`
- Default public GitHub contact: `https://github.com/gil037`

Public contact email is intentionally left blank in the default config. It will only be shown if you enter and save an email in Admin > Contact. This avoids exposing the admin-login address publicly without an explicit choice. LinkedIn is also optional.

## Install/update steps

1. Replace the repository-root `index.html`, `admin.html`, and `config.js` with the files in this package, then commit the changes to the `main` branch.
2. In Apps Script, replace the full contents of `Code.gs` and the existing HTML file named `Bridge` with the supplied versions. Do not create a second Bridge file if one already exists.
3. Save the Apps Script project.
4. Deploy > Manage deployments > Edit the existing Web App deployment > select **New version** > Deploy. Keep the same deployment so the `/exec` URL remains unchanged.
5. Check Script Properties: `AUTHORIZED_EMAIL`, `ADMIN_PAGE_URL`, and `GITHUB_ORIGIN` must still be configured. The values for this site are:
   - `AUTHORIZED_EMAIL`: your authorized admin email address
   - `ADMIN_PAGE_URL`: `https://gil037.github.io/portofolio_gilang/admin.html`
   - `GITHUB_ORIGIN`: `https://gil037.github.io`
   - `SPREADSHEET_ID` and `ASSET_FOLDER_ID` are created by `initializePortfolioStorage()` if not already present. Do not delete existing IDs.
6. Open the public homepage and hard-refresh with Ctrl+F5.
7. Sign into Admin using the magic link. Open Admin > Contact, confirm GitHub is set to `https://github.com/gil037`, optionally enter a public contact email and LinkedIn URL, then click **Save to Google Sheets**.

## Contact behavior

- GitHub is shown by default, even if the Spreadsheet has no contact record yet.
- Email is shown only after you explicitly save a public contact email.
- LinkedIn is shown only after you enter and save a valid HTTPS URL.
- The main contact button opens an email composer when an email is configured; otherwise it opens the GitHub profile.

## Image behavior

- Image files are uploaded to the Drive folder referenced by `ASSET_FOLDER_ID`.
- Image URLs are saved immediately into the `PortfolioData` JSON record in cell `B2`.
- The backend accepts legacy Drive preview URLs and newer Drive thumbnail URLs, and normalizes them to `https://drive.google.com/thumbnail?...`.
- The public site uses `projectImages.smartdoor`, `projectImages.nexus`, `projectImages.docs`, `projectImages.record`, `projectImages.tcms`, and `profilePhoto`.
- The image Drive files must remain shared as **Anyone with the link — Viewer** for public display.

## Important

The admin-login address and public contact address are separate concepts. Only publish an email in Admin > Contact if you want visitors to see it. Never publish Script Properties, magic-link tokens, or admin session tokens.

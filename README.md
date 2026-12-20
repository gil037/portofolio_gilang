# Gilang Yuda Pratama — Portfolio (GitHub Pages + Google Sheets)

This package uses GitHub Pages for the static website, Google Apps Script as the backend, Google Sheets for portfolio content, and Google Drive for public portfolio images.

## Website addresses

- Public homepage: https://gil037.github.io/portofolio_gilang/
- Admin page: https://gil037.github.io/portofolio_gilang/admin.html
- GitHub Pages origin: https://gil037.github.io
- Authorized admin email: gilang030902@gmail.com

## Architecture

- GitHub Pages hosts `index.html`, `admin.html`, and `config.js`.
- Google Apps Script runs `apps-script/Code.gs` and `apps-script/Bridge.html`.
- Google Sheets stores public portfolio content.
- Google Drive stores profile and project images.
- Admin authentication uses a single-use email sign-in link (magic link). The link expires after 10 minutes; the resulting admin session lasts up to 1 hour.

## 1. Update GitHub Pages files

Upload/replace these files in the repository root `portofolio_gilang` on branch `main`:

- `admin.html` (updated: email sign-in link instead of OTP input)
- `index.html` (no change required for the magic-link change)
- `config.js` (keep the existing Apps Script `/exec` URL)

Make sure `admin.html` is at the repository root so this URL works:

`https://gil037.github.io/portofolio_gilang/admin.html`

Commit the change. The existing homepage link already opens the Apps Script bridge at `?view=admin`.

## 2. Update Google Apps Script files

In the existing Apps Script project:

1. Replace all contents of `Code.gs` with `apps-script/Code.gs` from this package.
2. Open the existing HTML file named exactly `Bridge` (create it with **+ → HTML** if missing; omit `.html` from the name).
3. Replace all contents of `Bridge.html` with `apps-script/Bridge.html` from this package.
4. Save the project.

## 3. Script Properties

In **Project Settings → Script Properties**, retain these values:

| Property | Value |
|---|---|
| `AUTHORIZED_EMAIL` | `gilang030902@gmail.com` |
| `ADMIN_PAGE_URL` | `https://gil037.github.io/portofolio_gilang/admin.html` |
| `GITHUB_ORIGIN` | `https://gil037.github.io` |

Do not manually set `SPREADSHEET_ID` for a new setup. If the spreadsheet already exists, keep the generated `SPREADSHEET_ID` and `ASSET_FOLDER_ID` properties. The initializer reuses them and will not create a second spreadsheet/folder.

## 4. Initialize once (if not already done)

Run `initializePortfolioStorage()` from the Apps Script editor and approve the requested permissions. This creates or reuses the portfolio spreadsheet, `PortfolioData` tab, and Drive folder. It also prepares the magic-link hash pepper property.

## 5. Deploy the Apps Script update

The existing deployment URL can remain the same:

1. Click **Deploy → Manage deployments**.
2. Edit the Web App deployment (pencil icon).
3. Choose **New version**.
4. Deploy.

Use **Execute as: Me** and **Who has access: Anyone**. Admin write operations still require a verified, server-side session token. The public read endpoint only returns fields intended for the public portfolio.

If you create a completely new deployment instead, replace the Apps Script URL in `config.js` with that new `/exec` URL and commit it to GitHub.

## 6. Admin login flow

1. Open https://gil037.github.io/portofolio_gilang/.
2. Click **Update Website**.
3. In the admin gate, click **Send sign-in link**.
4. Open the email delivered to `gilang030902@gmail.com`.
5. Click **Verify and open admin dashboard**. Apps Script validates the one-time token and opens the admin dashboard automatically.
6. Make changes and click **Save to Google Sheets**.

Security properties:

- Magic link token is random, hashed before server-side storage, single-use, and expires after 10 minutes.
- Requests are rate-limited to one per 60 seconds.
- The resulting server-side admin session expires after 1 hour.
- The raw magic link is a bearer credential. Do not forward it or share it. If the link expires or has already been used, request another one.
- Apps Script validates the link; no token or secret is embedded in public GitHub source.

## Troubleshooting

- **No email received:** check Spam/Promotions, `AUTHORIZED_EMAIL`, Apps Script Mail permission, daily email quota, and the Apps Script Executions page.
- **Link says expired/already used:** request a new link. A magic link can only be consumed once and lasts 10 minutes.
- **Admin iframe does not open:** verify `ADMIN_PAGE_URL` and `GITHUB_ORIGIN` exactly, ensure `admin.html` is committed to the repository root, and verify that the Apps Script deployment was updated to a new version.
- **Admin opens but says session expired:** update both `Code.gs` and `Bridge.html`, then deploy a new version of the Web App. Confirm the admin HTML on GitHub was also updated.
- **Changes do not appear on the homepage:** verify the `PortfolioData` sheet and refresh the homepage after saving.

Do not upload confidential company records or unapproved screenshots. Images uploaded to Drive are shared by link because the public portfolio must display them.

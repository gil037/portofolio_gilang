# Gilang Yuda Pratama — Portfolio (GitHub Pages + Google Sheets)

## Architecture

- **GitHub Pages** hosts the public website (`index.html`), the admin dashboard UI (`admin.html`), and `config.js`.
- **Google Sheets** stores editable portfolio text, contact links, and image URLs in the `PortfolioData` sheet.
- **Google Apps Script** is the small server-side bridge: it sends/verifies email OTPs, reads/writes the sheet, and uploads images to Drive. The Apps Script source is included in `apps-script/` so it can also be version-controlled in this repository, but its deployed runtime runs on Google's servers.
- **Google Drive** stores profile/project images. Uploaded images are shared as “Anyone with the link” because they are displayed on the public portfolio. Use only photos/screenshots you are comfortable publishing.

## 1. Publish the frontend on GitHub Pages

1. Upload `index.html`, `admin.html`, `config.js`, `README.md`, and the `apps-script/` source folder to the **root** of your GitHub Pages repository (`main` branch). The Apps Script folder is source control/reference; copy those two backend files into the Apps Script editor as described below.
2. In repository **Settings → Pages**, select **Deploy from a branch**, branch `main`, folder `/(root)`, then Save.
3. Your site will be available at `https://USERNAME.github.io`. The `admin.html` file is loaded inside the secure Apps Script bridge and should normally be opened via the **Update Website** button, not directly.
4. Replace `USERNAME` below with your actual GitHub username.

## 2. Create the Google Sheet

1. Create a new Google Spreadsheet, for example `Gilang Portfolio Data`.
2. Copy the spreadsheet ID from its URL. It is the text between `/d/` and `/edit`.
3. The Apps Script initialization function will create a tab named `PortfolioData` and its initial JSON row.

## 3. Create the Apps Script backend

1. Go to [script.google.com](https://script.google.com) and create a new standalone project.
2. Replace the content of `Code.gs` with `apps-script/Code.gs` from this package.
3. Add a new **HTML** file named exactly `Bridge` and paste `apps-script/Bridge.html` into it.
4. Open **Project Settings → Script Properties → Add script property** and add these values:

| Property | Value |
|---|---|
| `SPREADSHEET_ID` | The spreadsheet ID copied in step 2 |
| `AUTHORIZED_EMAIL` | The owner email address that should receive admin OTPs (set privately) |
| `ADMIN_PAGE_URL` | `https://USERNAME.github.io/admin.html` |
| `GITHUB_ORIGIN` | `https://USERNAME.github.io` |

Do not add `/` at the end of `GITHUB_ORIGIN`. Use your actual GitHub Pages origin if you use a custom domain.

5. In the function selector, choose `initializePortfolioStorage` and click **Run**. Approve the Google permissions for Sheets, Drive, and email. The function creates the `PortfolioData` tab and the Drive folder for images.

## 4. Deploy Apps Script as a Web App

1. Click **Deploy → New deployment**.
2. Select type **Web app**.
3. Set **Execute as:** `Me`.
4. Set **Who has access:** `Anyone` (the public homepage must be able to read published portfolio content). Admin write actions remain OTP/session protected.
5. Click Deploy, approve any authorization prompts, and copy the URL ending in `/exec`.

## 5. Connect the GitHub frontend to Apps Script

Open `config.js` in your GitHub repository and replace the placeholder with the deployed URL:

```js
window.GYP_CONFIG = {
  APPS_SCRIPT_URL: "https://script.google.com/macros/s/PASTE_DEPLOYMENT_ID/exec"
};
```

Commit the change. The GitHub Pages site will then read the public portfolio data from the Apps Script read-only endpoint.

## 6. How updates work

1. Open your public portfolio homepage.
2. Click **Update Website**.
3. The secure Apps Script bridge opens the `admin.html` user interface hosted on GitHub.
4. Click **Send verification code**. Apps Script emails the one-time code to the address in `AUTHORIZED_EMAIL`.
5. Enter the code. It expires in 5 minutes; after 5 failed attempts, request a new code.
6. Edit content, upload the approved photos/screenshots, and click **Save to Google Sheets**.
7. Refresh the public homepage to see the latest content. No GitHub commit is needed for ordinary text/image updates.

## Security notes

- The OTP is generated, stored as a hash, emailed, and verified server-side. It is not checked in the public browser code.
- OTP lifetime: 5 minutes. OTP attempt limit: 5. Resend cooldown: 60 seconds. Verified admin session lifetime: 1 hour; refreshing the admin page requires signing in again.
- The public JSONP endpoint is read-only and exposes only fields intended for the portfolio. Do not place private information in the public `PortfolioData` JSON.
- Apps Script must be deployed as **Execute as me** so it can send mail and access the owner's Sheet/Drive. Google may prompt the owner to authorize services.
- `config.js` contains only the public Apps Script deployment URL. Do not put API keys, OTP values, passwords, or private tokens in it.
- Profile and project images uploaded from admin are stored in Drive with link-view access. Only upload images approved for public display; sanitize enterprise screenshots and remove confidential employee/client data.

## Troubleshooting

- **Homepage does not load Sheet content:** check the URL in `config.js`, confirm Apps Script is deployed and accessible, then hard-refresh the site.
- **Update Website link says not configured:** check that `config.js` is loaded and contains the `/exec` URL.
- **Admin page is blank:** check `ADMIN_PAGE_URL` and `GITHUB_ORIGIN` Script Properties, and confirm `admin.html` is published on GitHub Pages.
- **Email code does not arrive:** check Spam, confirm `AUTHORIZED_EMAIL`, and run/authorize the backend as the spreadsheet owner.
- **Sheet not found:** run `initializePortfolioStorage()` in the Apps Script editor.
- **Changes do not show yet:** refresh the public portfolio page after saving.

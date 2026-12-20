GOOGLE APPS SCRIPT FILES

1) Code.gs
   Replace the Apps Script project's Code.gs contents with this file.

2) Bridge.html
   Create or open an HTML file named exactly Bridge (without .html) and paste this file's contents.

Script Properties:
AUTHORIZED_EMAIL = gilang030902@gmail.com
ADMIN_PAGE_URL = https://gil037.github.io/portofolio_gilang/admin.html
GITHUB_ORIGIN = https://gil037.github.io

Keep the previously generated SPREADSHEET_ID and ASSET_FOLDER_ID properties if the portfolio spreadsheet and Drive folder already exist.

After updating the files:
1. Save the Apps Script project.
2. Run initializePortfolioStorage() if setup has not been run yet, or to ensure the MAGIC_LINK_PEPPER property exists. It reuses existing spreadsheet and folder IDs.
3. Deploy > Manage deployments > Edit > New version > Deploy.
4. Keep Execute as: Me and Who has access: Anyone.

Magic-link admin flow:
- The admin page calls requestMagicLink().
- Apps Script emails a single-use link to AUTHORIZED_EMAIL.
- Link expires in 10 minutes and is rate limited to one request per 60 seconds.
- Clicking the link verifies the token server-side, creates a 1-hour session, and automatically loads the GitHub admin page.

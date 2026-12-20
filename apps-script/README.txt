GOOGLE APPS SCRIPT FILES

1) Code.gs     -> paste into the Apps Script editor's Code.gs.
2) Bridge.html -> create an HTML file named exactly Bridge (without .html) and paste this file's contents.

Project Settings -> Script Properties:
AUTHORIZED_EMAIL = gilang030902@gmail.com
ADMIN_PAGE_URL = https://gil037.github.io/portofolio_gilang/admin.html
GITHUB_ORIGIN = https://gil037.github.io

Do NOT set SPREADSHEET_ID for a new setup. Run initializePortfolioStorage(); it creates the spreadsheet, PortfolioData tab, and Drive folder automatically, then stores SPREADSHEET_ID and ASSET_FOLDER_ID.

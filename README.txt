GILANG YUDA PRATAMA — CLAYMORPHISM PORTFOLIO

Pages
- index.html  : Public portfolio website
- update.html : Owner content editor

Run locally (recommended for editor/public sharing):
1. Extract the folder.
2. Open a terminal in this folder.
3. Run: python -m http.server 8000
4. Public portfolio: http://localhost:8000/index.html
5. Update workspace: http://localhost:8000/update.html

Features
- Responsive layout for desktop, tablet, and mobile browsers.
- Claymorphism visual system.
- Bilingual English / Bahasa Indonesia.
- Upload one profile photo used on both pages.
- Upload project images for Smartdoor, G-NEXUS, G-DOCS, G-RECORD, and G-TCMS.
- Default project thumbnails are conceptual UI mockups, not screenshots of the live applications.
- Local Storage editing, JSON backup export/import.

Storage / publishing limitation
The current prototype saves content in the browser's Local Storage. Both pages must use the same origin and browser profile. Changes do not sync to other devices or public visitors. The update page is not protected by authentication. Before production deployment, add secure admin authentication and shared backend storage (e.g. Google Apps Script + Google Sheets).

Privacy
Only upload screenshots approved for public use. Remove or mask employee names, internal records, documents, credentials, and confidential company information.

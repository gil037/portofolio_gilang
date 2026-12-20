/**
 * Gilang Portfolio backend.
 * GitHub Pages hosts index.html, admin.html, and config.js.
 * Apps Script handles email magic-link authentication, private admin actions, Google Sheets, and Drive image uploads.
 * Configure Script Properties before running initializePortfolioStorage().
 */
const PROP = PropertiesService.getScriptProperties();
const PORTFOLIO_SHEET_NAME = 'PortfolioData';
const MAGIC_LINK_TTL_MS = 10 * 60 * 1000;
const SESSION_TTL_SECONDS = 60 * 60;
const MAGIC_LINK_COOLDOWN_SECONDS = 60;
const EDITABLE_KEYS = [
  'heroCopy','about1','about2','about3',
  'expGpe','expCodero','expMan','expDicoding','expMarketing',
  'smartdoor','nexus','docs','record','tcms'
];
const PROJECT_IDS = ['smartdoor','nexus','docs','record','tcms'];

function doGet(e) {
  const p = (e && e.parameter) || {};

  // A clicked email magic link is validated server-side and exchanged for a short-lived admin session.
  if (p.action === 'magic') {
    // The HTML bridge consumes the token with google.script.run after the page loads.
    // This avoids consuming links on simple email-security URL prefetches that do not run JavaScript.
    if (!/^[A-Fa-f0-9]{64}$/.test(String(p.token || ''))) {
      return magicLinkMessage_('This sign-in link is invalid. Request a new link from the portfolio website.');
    }
    return renderAdminBridge_('', String(p.token));
  }

  if (p.view === 'admin') return renderAdminBridge_('', '');

  if (p.action === 'public') {
    const payload = getPublicPortfolio_();
    const callback = String(p.callback || '');
    if (!callback) return ContentService.createTextOutput(JSON.stringify(payload))
      .setMimeType(ContentService.MimeType.JSON);
    if (!/^[A-Za-z_$][A-Za-z0-9_$]{0,50}$/.test(callback)) {
      return ContentService.createTextOutput('/* invalid callback */')
        .setMimeType(ContentService.MimeType.JAVASCRIPT);
    }
    // JSONP is intentionally read-only and returns only non-sensitive portfolio content.
    const json = JSON.stringify(payload).replace(/</g, '\\u003c').replace(/>/g, '\\u003e')
      .replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
    return ContentService.createTextOutput(callback + '(' + json + ');')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return HtmlService.createHtmlOutput('Portfolio backend is running.');
}

/** Renders the GitHub-hosted admin page inside the Apps Script bridge. */
function renderAdminBridge_(sessionToken, magicToken) {
  const template = HtmlService.createTemplateFromFile('Bridge');
  template.adminUrl = requiredProperty_('ADMIN_PAGE_URL');
  template.githubOrigin = requiredProperty_('GITHUB_ORIGIN');
  template.bootstrapToken = String(sessionToken || '');
  template.magicToken = String(magicToken || '');
  return template.evaluate().setTitle('Gilang Portfolio — Secure Admin');
}

/** Friendly page shown when a magic link is invalid, expired, or already used. */
function magicLinkMessage_(message) {
  const adminUrl = requiredProperty_('ADMIN_PAGE_URL');
  const safeMessage = String(message || 'The sign-in link could not be verified.')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const html = '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sign-in link unavailable</title>' +
    '<style>body{font:16px/1.6 Arial,sans-serif;background:#edf3ef;color:#1c2b25;display:grid;place-items:center;min-height:100vh;margin:0;padding:24px}.card{max-width:460px;background:#edf3ef;padding:32px;border-radius:22px;box-shadow:8px 8px 20px #d1dbd4,-8px -8px 20px #fff;text-align:center}a{display:inline-block;margin-top:16px;padding:12px 18px;background:#39ad83;color:white;text-decoration:none;border-radius:12px;font-weight:bold}</style></head><body><main class="card"><h2>Sign-in link unavailable</h2><p>' + safeMessage + '</p><a href="' + adminUrl.replace(/&/g, '&amp;').replace(/"/g, '&quot;') + '">Request a new sign-in link</a></main></body></html>';
  return HtmlService.createHtmlOutput(html).setTitle('Sign-in link unavailable');
}

/**
 * Run from the Apps Script editor after setting AUTHORIZED_EMAIL, ADMIN_PAGE_URL,
 * and GITHUB_ORIGIN. Creates the Google Spreadsheet, PortfolioData table, and
 * Drive asset folder automatically on the first run. Later runs reuse them.
 * SPREADSHEET_ID is optional: set it only when you want to use an existing Sheet.
 */
function initializePortfolioStorage() {
  requiredProperty_('AUTHORIZED_EMAIL');
  requiredProperty_('ADMIN_PAGE_URL');
  requiredProperty_('GITHUB_ORIGIN');

  const ss = getOrCreatePortfolioSpreadsheet_();
  const sheet = getOrCreatePortfolioDataSheet_(ss);
  initializePortfolioTable_(sheet);

  if (!PROP.getProperty('MAGIC_LINK_PEPPER')) {
    PROP.setProperty('MAGIC_LINK_PEPPER', Utilities.getUuid() + Utilities.getUuid());
  }

  // Trigger Google authorization for email, Sheets, and Drive during setup.
  MailApp.getRemainingDailyQuota();
  if (!PROP.getProperty('ASSET_FOLDER_ID')) {
    const folder = DriveApp.createFolder('Gilang Portfolio Public Assets');
    PROP.setProperty('ASSET_FOLDER_ID', folder.getId());
  }

  const message = 'Portfolio setup is ready. Spreadsheet: ' + ss.getUrl() +
    ' | Data tab: ' + PORTFOLIO_SHEET_NAME +
    ' | Asset folder: https://drive.google.com/drive/folders/' + PROP.getProperty('ASSET_FOLDER_ID');
  Logger.log(message);
  return message;
}

/** Creates a new spreadsheet on the first run, or reuses the configured one. */
function getOrCreatePortfolioSpreadsheet_() {
  const existingId = PROP.getProperty('SPREADSHEET_ID');
  if (existingId) {
    try {
      return SpreadsheetApp.openById(existingId);
    } catch (err) {
      throw new Error('SPREADSHEET_ID is set but cannot be opened. Check that ID or remove the SPREADSHEET_ID Script Property to let setup create a new spreadsheet. Details: ' + err.message);
    }
  }

  const ss = SpreadsheetApp.create('Gilang Portfolio Data');
  PROP.setProperty('SPREADSHEET_ID', ss.getId());
  return ss;
}

/** Creates/renames the data tab without deleting existing user data. */
function getOrCreatePortfolioDataSheet_(ss) {
  let sheet = ss.getSheetByName(PORTFOLIO_SHEET_NAME);
  if (sheet) return sheet;

  const sheets = ss.getSheets();
  if (sheets.length === 1 && sheets[0].getName() === 'Sheet1' && sheets[0].getLastRow() === 0) {
    sheets[0].setName(PORTFOLIO_SHEET_NAME);
    return sheets[0];
  }
  return ss.insertSheet(PORTFOLIO_SHEET_NAME);
}

/** Creates the two-column Key/Value table and seeds its initial portfolio JSON. */
function initializePortfolioTable_(sheet) {
  const legacyHeader = String(sheet.getRange('A1').getValue() || '');
  const legacyValue = String(sheet.getRange('A2').getValue() || '');
  const currentValue = String(sheet.getRange('B2').getValue() || '');

  // Migrate the previous one-column format (A1=Portfolio JSON, A2=<JSON>) safely.
  if (!currentValue && legacyValue && legacyHeader.toLowerCase() === 'portfolio json') {
    sheet.getRange('B2').setNumberFormat('@').setValue(legacyValue);
  }

  sheet.getRange('A1:B1').setValues([['Key', 'Value']]);
  sheet.getRange('A1:B1').setFontWeight('bold').setBackground('#dcebe2');
  sheet.setFrozenRows(1);
  sheet.setColumnWidth(1, 180);
  sheet.setColumnWidth(2, 620);
  sheet.getRange('A2').setValue('portfolio');
  sheet.getRange('B2').setNumberFormat('@');

  if (!sheet.getRange('B2').getValue()) {
    const initialPortfolio = {
      version: 1,
      translations: { en: {}, id: {} },
      contact: { email: '', linkedin: '', github: 'https://github.com/gil037' },
      profilePhoto: '',
      projectImages: {}
    };
    sheet.getRange('B2').setValue(JSON.stringify(initialPortfolio));
  }
}

/**
 * Sends a single-use sign-in link to AUTHORIZED_EMAIL.
 * The raw token is emailed once; only its salted hash is stored server-side.
 */
function requestMagicLink() {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const cache = CacheService.getScriptCache();
    if (cache.get('gyp_magic_link_cooldown')) {
      return { ok: false, message: 'Please wait about one minute before requesting another sign-in link.' };
    }

    const email = requiredProperty_('AUTHORIZED_EMAIL');
    const appUrl = ScriptApp.getService().getUrl();
    if (!appUrl || !/\/exec$/.test(appUrl)) {
      throw new Error('Apps Script Web App URL is unavailable. Deploy the project as a Web App first.');
    }

    const token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
    const pepper = PROP.getProperty('MAGIC_LINK_PEPPER') || (Utilities.getUuid() + Utilities.getUuid());
    PROP.setProperty('MAGIC_LINK_PEPPER', pepper);
    PROP.setProperty('MAGIC_LINK_HASH', sha256_(token + pepper));
    PROP.setProperty('MAGIC_LINK_EXPIRES_AT', String(Date.now() + MAGIC_LINK_TTL_MS));

    const link = appUrl + '?action=magic&token=' + encodeURIComponent(token);
    cache.put('gyp_magic_link_cooldown', '1', MAGIC_LINK_COOLDOWN_SECONDS);

    try {
      MailApp.sendEmail({
        to: email,
        subject: 'Your secure Gilang Portfolio admin sign-in link',
        body: 'Use this link to open your portfolio admin dashboard: ' + link + '\n\nThe link expires in 10 minutes and can only be used once. If you did not request it, you can ignore this email.',
        htmlBody: '<div style="font-family:Arial,sans-serif;max-width:540px;margin:auto;padding:26px;color:#1c2b25"><h2>Sign in to your portfolio admin</h2><p>Click the button below. Your identity will be verified automatically and the admin dashboard will open.</p><p style="margin:28px 0"><a href="' + link + '" style="display:inline-block;padding:14px 22px;border-radius:12px;background:#39ad83;color:#fff;text-decoration:none;font-weight:bold">Verify and open admin dashboard</a></p><p>This link expires in <b>10 minutes</b> and can only be used once.</p><p style="color:#718078;font-size:12px">If you did not request this link, you can ignore this email. Do not forward or share it.</p></div>'
      });
    } catch (err) {
      clearMagicLink_();
      cache.remove('gyp_magic_link_cooldown');
      throw new Error('The sign-in email could not be sent. Check Mail permissions and the Apps Script execution log.');
    }

    return { ok: true, message: 'A secure sign-in link has been sent to your registered email. Open the email and click the button to enter the dashboard.' };
  } finally {
    lock.releaseLock();
  }
}

/** Validates and consumes a magic link exactly once, then creates an admin session. */
function consumeMagicLink(rawToken) {
  const token = String(rawToken || '').trim();
  if (!/^[A-Fa-f0-9]{64}$/.test(token)) {
    return { ok: false, message: 'The sign-in link is invalid. Request a new link from the portfolio website.' };
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const storedHash = PROP.getProperty('MAGIC_LINK_HASH');
    const expiresAt = Number(PROP.getProperty('MAGIC_LINK_EXPIRES_AT') || 0);
    if (!storedHash || !expiresAt || Date.now() > expiresAt) {
      clearMagicLink_();
      return { ok: false, message: 'The sign-in link has expired or has already been used. Request a new link.' };
    }

    const pepper = requiredProperty_('MAGIC_LINK_PEPPER');
    if (!safeEquals_(storedHash, sha256_(token + pepper))) {
      return { ok: false, message: 'The sign-in link is invalid. Request a new link from the portfolio website.' };
    }

    // Remove the one-time token before creating the admin session.
    clearMagicLink_();
    const sessionToken = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '').slice(0, 8);
    CacheService.getScriptCache().put('gyp_session_' + sessionToken, '1', SESSION_TTL_SECONDS);
    return { ok: true, sessionToken: sessionToken };
  } finally {
    lock.releaseLock();
  }
}

function clearMagicLink_() {
  ['MAGIC_LINK_HASH', 'MAGIC_LINK_EXPIRES_AT'].forEach(key => PROP.deleteProperty(key));
}

function getPortfolio(token) {
  requireSession_(token);
  return { ok: true, data: sanitizePortfolio_(readPortfolio_()) };
}

function savePortfolio(token, payload) {
  requireSession_(token);
  const clean = sanitizePortfolio_(payload);
  const serialized = JSON.stringify(clean);
  if (serialized.length > 45000) throw new Error('Portfolio content is too large. Reduce text content and try again.');

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = getPortfolioSheet_();
    sheet.getRange('B2').setNumberFormat('@');
    sheet.getRange('B2').setValue(serialized);
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
  return { ok: true, updatedAt: clean.updatedAt };
}

function uploadPortfolioImage(token, dataUrl, originalName, imageKey) {
  requireSession_(token);
  dataUrl = String(dataUrl || '');
  const match = dataUrl.match(/^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) throw new Error('Only JPEG, PNG, or WebP images are accepted.');
  if (dataUrl.length > 1900000) throw new Error('Image is too large after compression. Please use a smaller image.');
  const folderId = requiredProperty_('ASSET_FOLDER_ID');
  const folder = DriveApp.getFolderById(folderId);
  const mime = match[1] === 'jpg' ? 'image/jpeg' : 'image/' + match[1];
  const bytes = Utilities.base64Decode(match[2]);
  const safeName = String(originalName || 'portfolio-image').replace(/[^A-Za-z0-9._-]/g, '-').slice(0, 80);
  const blob = Utilities.newBlob(bytes, mime, Date.now() + '-' + safeName + '.jpg');
  const file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  const fileId = file.getId();
  const imageUrl = 'https://drive.google.com/thumbnail?id=' + encodeURIComponent(fileId) + '&sz=w1600';

  // Persist the image URL immediately. The image binary stays in Drive;
  // only its public display URL is written into the portfolio JSON in Sheets.
  const key = String(imageKey || '').trim();
  if (key !== 'profile' && PROJECT_IDS.indexOf(key) === -1) {
    throw new Error('Image destination is missing or invalid. Please upload the image again from the correct field.');
  }
  savePortfolioImageUrl_(key, imageUrl);
  return { ok: true, url: imageUrl, fileId: fileId, savedToSheet: true };
}

function savePortfolioImageUrl_(imageKey, imageUrl) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const current = readPortfolio_();
    current.profilePhoto = current.profilePhoto || '';
    current.projectImages = current.projectImages || {};
    if (imageKey === 'profile') current.profilePhoto = imageUrl;
    else current.projectImages[imageKey] = imageUrl;
    current.updatedAt = new Date().toISOString();

    const clean = sanitizePortfolio_(current);
    const serialized = JSON.stringify(clean);
    if (serialized.length > 45000) throw new Error('Portfolio content is too large to save the image link.');
    const sheet = getPortfolioSheet_();
    sheet.getRange('B2').setNumberFormat('@');
    sheet.getRange('B2').setValue(serialized);
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
}

function logoutPortfolio(token) {
  token = String(token || '');
  if (token) CacheService.getScriptCache().remove('gyp_session_' + token);
  return { ok: true };
}

function getPublicPortfolio_() {
  const stored = readPortfolio_();
  return sanitizePortfolio_(stored);
}

function readPortfolio_() {
  const sheet = getPortfolioSheet_();
  const raw = String(sheet.getRange('B2').getValue() || sheet.getRange('A2').getValue() || '{}');
  try { return JSON.parse(raw); } catch (err) { return {}; }
}

function getPortfolioSheet_() {
  const ss = SpreadsheetApp.openById(requiredProperty_('SPREADSHEET_ID'));
  const sheet = ss.getSheetByName(PORTFOLIO_SHEET_NAME);
  if (!sheet) throw new Error('PortfolioData tab not found. Run initializePortfolioStorage() once from the Apps Script editor first.');
  return sheet;
}

function sanitizePortfolio_(input) {
  input = input && typeof input === 'object' ? input : {};
  const out = {
    version: 1,
    updatedAt: String(input.updatedAt || new Date().toISOString()).slice(0, 40),
    translations: { en: {}, id: {} },
    contact: {
      email: cleanText_(input.contact && input.contact.email, 160),
      linkedin: cleanUrl_(input.contact && input.contact.linkedin),
      github: cleanUrl_(input.contact && input.contact.github) || 'https://github.com/gil037'
    },
    profilePhoto: cleanImageUrl_(input.profilePhoto),
    projectImages: {}
  };
  ['en', 'id'].forEach(lang => {
    EDITABLE_KEYS.forEach(key => {
      const value = input.translations && input.translations[lang] ? input.translations[lang][key] : '';
      out.translations[lang][key] = cleanText_(value, 3000);
    });
  });
  PROJECT_IDS.forEach(id => out.projectImages[id] = cleanImageUrl_(input.projectImages && input.projectImages[id]));
  return out;
}

function cleanText_(value, maxLength) {
  return String(value == null ? '' : value).replace(/\u0000/g, '').slice(0, maxLength || 1000);
}
function cleanUrl_(value) {
  const s = cleanText_(value, 500).trim();
  if (!s) return '';
  return /^https:\/\//i.test(s) ? s : '';
}
function cleanImageUrl_(value) {
  const s = cleanText_(value, 1000).trim();
  if (!s) return '';

  // Normalize both older Drive preview links and newer thumbnail links.
  // Google Drive thumbnail URLs are more suitable for direct HTML <img> rendering.
  let match = s.match(/^https:\/\/drive\.google\.com\/uc\?export=view&id=([A-Za-z0-9_-]+)$/);
  if (!match) match = s.match(/^https:\/\/drive\.google\.com\/thumbnail\?id=([A-Za-z0-9_-]+)(?:&sz=w[0-9]+)?$/);
  if (!match) return '';
  return 'https://drive.google.com/thumbnail?id=' + encodeURIComponent(match[1]) + '&sz=w1600';
}
function requireSession_(token) {
  token = String(token || '');
  if (!/^[A-Fa-f0-9]{40}$/.test(token) || CacheService.getScriptCache().get('gyp_session_' + token) !== '1') {
    throw new Error('Your admin session has expired. Please verify your email again.');
  }
}
function requiredProperty_(name) {
  const value = PROP.getProperty(name);
  if (!value) throw new Error('Missing Script Property: ' + name + '. Configure it in Apps Script Project Settings.');
  return value;
}
function sha256_(value) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(value), Utilities.Charset.UTF_8);
  return bytes.map(b => ('0' + ((b + 256) % 256).toString(16)).slice(-2)).join('');
}
function safeEquals_(a, b) {
  a = String(a); b = String(b);
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

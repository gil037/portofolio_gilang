/**
 * Gilang Portfolio backend.
 * GitHub Pages hosts index.html, admin.html, and config.js.
 * Apps Script handles OTP, private admin actions, Google Sheets, and Drive image uploads.
 * Configure Script Properties before running initializePortfolioStorage().
 */
const PROP = PropertiesService.getScriptProperties();
const PORTFOLIO_SHEET_NAME = 'PortfolioData';
const OTP_TTL_MS = 5 * 60 * 1000;
const SESSION_TTL_SECONDS = 60 * 60;
const OTP_COOLDOWN_SECONDS = 60;
const OTP_MAX_ATTEMPTS = 5;
const EDITABLE_KEYS = [
  'heroCopy','about1','about2','about3',
  'expGpe','expCodero','expMan','expDicoding','expMarketing',
  'smartdoor','nexus','docs','record','tcms'
];
const PROJECT_IDS = ['smartdoor','nexus','docs','record','tcms'];

function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.view === 'admin') {
    const adminUrl = requiredProperty_('ADMIN_PAGE_URL');
    const githubOrigin = requiredProperty_('GITHUB_ORIGIN');
    const template = HtmlService.createTemplateFromFile('Bridge');
    template.adminUrl = adminUrl;
    template.githubOrigin = githubOrigin;
    return template.evaluate().setTitle('Gilang Portfolio — Secure Admin');
  }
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

  if (!PROP.getProperty('OTP_PEPPER')) {
    PROP.setProperty('OTP_PEPPER', Utilities.getUuid() + Utilities.getUuid());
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
      contact: { email: '', linkedin: '', github: '' },
      profilePhoto: '',
      projectImages: {}
    };
    sheet.getRange('B2').setValue(JSON.stringify(initialPortfolio));
  }
}

/** Sends a short-lived OTP to the single owner email stored in Script Properties. */
function requestOtp() {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const cache = CacheService.getScriptCache();
    if (cache.get('gyp_otp_cooldown')) {
      return { ok: false, message: 'Please wait about one minute before requesting another code.' };
    }
    const email = requiredProperty_('AUTHORIZED_EMAIL');
    const otp = makeOtp_();
    const pepper = PROP.getProperty('OTP_PEPPER') || Utilities.getUuid();
    PROP.setProperty('OTP_PEPPER', pepper);
    PROP.setProperty('OTP_HASH', sha256_(otp + pepper));
    PROP.setProperty('OTP_EXPIRES_AT', String(Date.now() + OTP_TTL_MS));
    PROP.setProperty('OTP_ATTEMPTS', '0');
    cache.put('gyp_otp_cooldown', '1', OTP_COOLDOWN_SECONDS);
    try {
      MailApp.sendEmail({
        to: email,
        subject: 'Your Gilang Portfolio verification code',
        body: 'Your portfolio admin verification code is: ' + otp + '\n\nThis code expires in 5 minutes. If you did not request it, you can ignore this email.',
        htmlBody: '<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px;color:#1c2b25"><h2>Portfolio admin verification</h2><p>Your one-time verification code is:</p><div style="font-size:32px;font-weight:700;letter-spacing:8px;padding:18px;background:#edf3ef;border-radius:12px;text-align:center">' + otp + '</div><p>This code expires in <b>5 minutes</b>. Do not share it with anyone.</p><p style="color:#718078;font-size:12px">If you did not request this code, you can ignore this email.</p></div>'
      });
    } catch (err) {
      clearOtp_();
      cache.remove('gyp_otp_cooldown');
      throw new Error('The verification email could not be sent. Check Mail permissions and try again.');
    }
    return { ok: true, message: 'A verification code has been sent to your registered email. Check your inbox and spam folder.' };
  } finally {
    lock.releaseLock();
  }
}

/** Verifies an OTP and returns a one-hour random session token. */
function verifyOtp(code) {
  code = String(code || '').trim();
  if (!/^\d{6}$/.test(code)) return { ok: false, message: 'Enter the 6-digit verification code.' };
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const hash = PROP.getProperty('OTP_HASH');
    const expires = Number(PROP.getProperty('OTP_EXPIRES_AT') || 0);
    if (!hash || !expires || Date.now() > expires) {
      clearOtp_();
      return { ok: false, message: 'The code has expired. Request a new code.' };
    }
    const attempts = Number(PROP.getProperty('OTP_ATTEMPTS') || 0) + 1;
    PROP.setProperty('OTP_ATTEMPTS', String(attempts));
    if (!safeEquals_(hash, sha256_(code + (PROP.getProperty('OTP_PEPPER') || '')))) {
      if (attempts >= OTP_MAX_ATTEMPTS) {
        clearOtp_();
        return { ok: false, message: 'Too many incorrect attempts. Request a new code.' };
      }
      return { ok: false, message: 'Incorrect code. ' + (OTP_MAX_ATTEMPTS - attempts) + ' attempts remaining.' };
    }
    clearOtp_();
    const token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '').slice(0, 8);
    CacheService.getScriptCache().put('gyp_session_' + token, '1', SESSION_TTL_SECONDS);
    return { ok: true, token: token, expiresIn: SESSION_TTL_SECONDS };
  } finally {
    lock.releaseLock();
  }
}

function getPortfolio(token) {
  requireSession_(token);
  return { ok: true, data: readPortfolio_() };
}

function savePortfolio(token, payload) {
  requireSession_(token);
  const clean = sanitizePortfolio_(payload);
  const serialized = JSON.stringify(clean);
  if (serialized.length > 45000) throw new Error('Portfolio content is too large. Reduce text content and try again.');
  const sheet = getPortfolioSheet_();
  sheet.getRange('B2').setNumberFormat('@');
  sheet.getRange('B2').setValue(serialized);
  SpreadsheetApp.flush();
  return { ok: true, updatedAt: clean.updatedAt };
}

function uploadPortfolioImage(token, dataUrl, originalName) {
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
  return { ok: true, url: 'https://drive.google.com/uc?export=view&id=' + encodeURIComponent(fileId), fileId: fileId };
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
      github: cleanUrl_(input.contact && input.contact.github)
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
  return /^https:\/\/drive\.google\.com\/uc\?export=view&id=[A-Za-z0-9_-]+$/.test(s) ? s : '';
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
function makeOtp_() {
  const digits = Utilities.getUuid().replace(/\D/g, '');
  return String((Number(digits.slice(0, 9)) % 900000) + 100000).padStart(6, '0');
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
function clearOtp_() {
  ['OTP_HASH', 'OTP_EXPIRES_AT', 'OTP_ATTEMPTS'].forEach(k => PROP.deleteProperty(k));
}

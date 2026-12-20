# MailFlow

**MailFlow** is a React Native (Expo + TypeScript) mobile application for composing, previewing, saving, and sending rich HTML emails independently through one or multiple Gmail and Microsoft Outlook sender accounts.

Designed primarily for Android with full iOS compatibility.

---

## Key Features

- **Multi-Account Sender Management**
  - Connect one or multiple **Gmail** and **Microsoft Outlook** accounts via OAuth 2.0 PKCE (`expo-auth-session`).
  - Tokens are stored encrypted on-device in `expo-secure-store` (chunked safely for large JWT/OAuth tokens) and never stored in plain text or displayed in the UI.
  - Edit display names, custom labels, pause/enable accounts, re-authenticate, or remove accounts cleanly.
- **Rich Text HTML Email Editor (HTML-First)**
  - Preserves exact semantic HTML (`<p>`, `<br>`, `<a href="...">`, `<strong>`, `<em>`, `<u>`, `<ul>`, `<ol>`, `<li>`) for storage and delivery — never downgraded to plain text.
  - Full hyperlink lifecycle: insert hyperlinks with custom anchor text, tap/place cursor inside links to **Open**, **Edit** URL/anchor text, or **Remove Link** (`unlink`) without losing text.
  - Supports formatted paste from other apps (`Paste` toolbar button using `expo-clipboard` HTML format + native clipboard paste sanitizer) and an `HTML` source inspector toggle.
- **Saved Email Body History (Templates)**
  - Local SQLite (`expo-sqlite`) template persistence across app restarts.
  - Save, search by name, preview rendered HTML with clickable links, edit, duplicate, delete, and load into Compose.
  - Subjects remain completely independent and manually entered per email.
- **Email Preview & Independent Multi-Sender Delivery**
  - Preview selected senders, `To` / `CC` / `BCC`, subject, clickable HTML body, and an extracted hyperlink audit list before sending.
  - Sends independently through **Gmail API** (`users.messages.send` with UTF-8 HTML MIME) and **Microsoft Graph API** (`me/sendMail` with HTML body).
  - Duplicate-send lock, optional confirmation prompt, per-sender status reporting, and **Retry Failed Only** recovery.
- **Sending History & Inspection**
  - Local SQLite audit trail of every send attempt (`Sent` / `Failed`, timestamp, sender, recipients, subject, provider message ID, full error message, and rendered HTML body).
- **Material 3-Inspired UI & Dark Mode**
  - 5-tab navigation: **Home**, **Compose**, **Templates**, **History**, **Settings**.
  - Supports `System`, `Light`, and `Dark` themes.

---

## Tech Stack

- **Framework:** React Native + Expo SDK 54 (`expo-router`, TypeScript)
- **Local Database:** `expo-sqlite` (`mailflow.db`)
- **Credential Storage:** `expo-secure-store`
- **OAuth 2.0 PKCE:** `expo-auth-session`, `expo-crypto`, `expo-web-browser`
- **Rich HTML Editor & Preview:** `react-native-webview`, `expo-clipboard`

---

## Installation & Setup

### 1. Prerequisites

- Node.js 20+ and npm
- Android Studio / Android Emulator (or physical Android device) and/or Xcode for iOS
- An Expo Development Build (`npx expo run:android` / `npx expo run:ios` or `eas build --profile development`) for testing native OAuth deep links (`mailflow://` or `com.googleusercontent.apps.<id>:/oauthredirect`)

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure OAuth Credentials

You can provide OAuth Client IDs either via `.env` (see `.env.example`) **or directly inside the app** under **Settings → OAuth Provider Configuration** (which also shows copyable Redirect URIs).

#### Gmail (Google Cloud Console)
1. Create or select a project in Google Cloud Console.
2. Enable the **Gmail API**.
3. Configure the **OAuth consent screen** (add `https://www.googleapis.com/auth/gmail.send`, `openid`, `email`, `profile` scopes, and add test users if in Testing mode).
4. Create OAuth 2.0 Client IDs:
   - **Android:** Application type *Android* with package `com.hamsey.MailFlow` (from `app.json`) and your SHA-1 signing certificate fingerprint.
   - **iOS:** Application type *iOS* with bundle ID `com.hamsey.MailFlow` (from `app.json`).
   - (Or paste the Client ID into **Settings → OAuth Provider Configuration**.)

#### Microsoft Outlook (Microsoft Entra ID / Azure Portal)
1. Register an application in **Microsoft Entra ID → App registrations**.
2. Set supported account types to *Accounts in any organizational directory and personal Microsoft accounts* (`common` tenant).
3. Under **Authentication → Mobile and desktop applications**, add the redirect URI shown in Settings (`mailflow://oauth/outlook`).
4. Under **API permissions**, add delegated permissions: `openid`, `profile`, `email`, `offline_access`, `User.Read`, `Mail.Send`.
5. Copy the **Application (client) ID** into `.env` (`EXPO_PUBLIC_MICROSOFT_CLIENT_ID`) or **Settings → OAuth Provider Configuration**.

### 4. Run the App

```bash
# Start Metro bundler
npx expo start

# Run a local Android development build (recommended for OAuth deep links)
npx expo run:android

# Run a local iOS development build
npx expo run:ios
```

---

## Verification Commands

```bash
# TypeScript typecheck
npx tsc --noEmit

# ESLint
npx eslint .

# Unit tests (HTML preservation, hyperlink extraction, recipient validation, MIME encoding)
npm test
```

---

## Project Structure

```text
app/
  _layout.tsx              # Root Stack + ThemeProvider + MailFlowProvider
  preview.tsx              # Pre-send HTML preview, link audit & multi-sender dispatch
  accounts/index.tsx       # Gmail & Outlook OAuth account management
  templates/[id].tsx       # Create, preview, edit, duplicate & delete body templates
  history/[id].tsx         # Send history record inspection
  (tabs)/
    _layout.tsx            # 5-tab bottom navigation (Home, Compose, Templates, History, Settings)
    index.tsx              # Home dashboard
    compose.tsx            # Multi-sender email composer & rich HTML editor
    templates.tsx          # Saved email body templates list & search
    history.tsx            # Sending history log & status filter
    settings.tsx           # OAuth config, theme, safeguards & local data settings
src/
  components/              # RichHtmlEditor, RichHtmlPreview, LinkEditorModal, RecipientInput, ProviderBadge, HapticTab
  context/                 # MailFlowContext (reactive state + SQLite/SecureStore orchestration)
  services/                # oauth.ts (PKCE + refresh) & emailSender.ts (Gmail API + Graph API)
  storage/                 # database.ts (SQLite schema & queries) & secureTokens.ts (chunked SecureStore)
  types/                   # TypeScript domain models
  utils/                   # html.ts (sanitization & link preservation), mime.ts, email.ts
```

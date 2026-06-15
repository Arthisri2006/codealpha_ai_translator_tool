# AI Translate — AI Language Translator

![AI Translate Logo](public/logo.png)

**AI Translate** is a premium, full-stack language translation web application inspired by the clean, minimal, and professional design aesthetics of Google Translate and Microsoft Translator.

It features a responsive split-pane layout, support for over 130+ languages, real-time debounced translation, and speech synthesis.

---

## 🎨 Design & Aesthetic Highlights

- **Clean UI**: Solid white panels set against a soft gray page background (`#f8f9fa`) with standard corporate-blue accents (`#1a73e8`).
- **Dark/Light Theme Switcher**: A theme toggle button in the header allows users to switch between light mode and a stunning slate-blue dark theme, with preferences saved in `localStorage`.
- **Micro-Animations**: Features smooth visual transitions, a rotating ring around the branding logo, and a floating circular action button.
- **Dynamic Text Areas**: Scrollbars are completely removed; both panels auto-resize vertically in sync as the user types, maintaining alignment.
- **Dynamic Auto-Detect**: When the source language is set to "Detect Language", the UI updates the selector text (e.g. *"Spanish - Detected"*) and flag icon on the fly.
- **High-Quality SVG Flags**: Uses flag icons to display clean flags on all client operating systems (including Windows, which natively renders country flags as text letters).

---

## 🚀 Key Features

- 🌍 **130+ Languages**: Fetched dynamically on load from Google Translation API.
- 🔍 **Searchable Selectors**: Type keywords directly into the selector triggers to filter languages.
- ⚡ **Auto-Translation**: Automatically translates text 800ms after the user stops typing (with a manual Translate fallback button).
- 🔊 **Indian-Preferred TTS**: Text-to-Speech voicing on both panels with slow, clear, Indian-accented English and regional script support.
- 📋 **Clipboard Helpers**: One-click paste (source) and one-click copy (target) with animated confirmation.
- 🔗 **Dual-API Translation Fallback**: If the Google Cloud API is key-restricted or fails, the backend automatically proxies requests to the public **MyMemory Translation API** to ensure zero downtime.

---

## 💡 Key Learnings & Outcomes

By building this full-stack application, I mastered several key software development and API integration concepts:
- **API Lifecycle & Endpoint Consumption**: Learned how to consume REST API endpoints, send POST/GET payloads, and parse complex JSON responses using `axios` in Node.js.
- **Backend Request Proxying & Security**: Gained hands-on experience routing requests through a Node.js/Express backend to keep API keys secure and hidden from the client browser.
- **API Resilience & Fallbacks**: Designed a robust, multi-API architecture that switches to secondary APIs (like MyMemory Translation API) when primary APIs are rate-limited or unconfigured.
- **Asynchronous Flow Control**: Implemented 800ms input debouncing in client-side JavaScript to reduce API load and control request frequencies.
- **Browser Web APIs**: Integrated the native Web Speech API for multi-lingual Text-to-Speech synthesis.

---

## 🛠️ Installation & Setup

### 1. Prerequisites
Ensure you have **Node.js** installed:
[Download Node.js (LTS Version)](https://nodejs.org/)

### 2. Setup Files
Clone the repository and open a terminal in the root folder. Install NPM dependencies:
```bash
npm install
```

### 3. Add Google Translation API Key
Create a `.env` file in the root directory and add your key:
```env
GOOGLE_API_KEY=your_google_cloud_api_key
PORT=3000
```
*(If no key is configured, the server will default to the MyMemory API fallback).*

### 4. Run the Server
Start the development server:
```bash
npm run dev
```
Open **`http://localhost:3000`** in your browser.

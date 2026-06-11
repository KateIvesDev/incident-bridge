# ♊ Google Cloud & Gemini Ecosystem Setup Guide

This guide provides instructions to configure **Google Gemini API**, **Cloud Firestore**, and **Google OAuth Sign-In** for **Incident Bridge**.

Incident Bridge leverages Google Cloud to deliver enterprise-grade cognitive intelligence, secure zero-trust identity verification, and real-time state synchronization.

---

## 🚀 Step 1: Google Gemini API Key Setup

We utilize Gemini models to power our real-time cognitive reasoning engine:
*   🚀 **`gemini-2.5-flash`** (SRE Triage Agent): Low-latency log parsing and Zendesk ticket classifications.
*   🧠 **`gemini-2.5-pro`** (Drafting Agent): High-reasoning synchronized communications drafts.

### Getting an API Key
1. Go to [Google AI Studio](https://aistudio.google.com/).
2. Log in with your Google Account and click **Get API Key**.
3. Create a new API Key in a new or existing Google Cloud project.
4. Copy the key and add it to your `.env` file:
   ```ini
   GEMINI_API_KEY=AIzaSyXXXX...
   ```

---

## 🗄️ Step 2: Google Cloud Firestore Setup

**Cloud Firestore** provides the real-time database backbone of Incident Bridge, streaming triage console logs and state transitions instantly to the Vite dashboard.

1. Go to the [Google Cloud Console](https://console.cloud.google.com/) or [Firebase Console](https://console.firebase.google.com/).
2. Create a new project (e.g., `incident-bridge`).
3. Navigate to **Firestore Database** and click **Create Database**.
4. Select **Native Mode** and choose a database location closest to you.
5. Under rules, you can use the standard developer rules (or set up secure private read/write permissions).
6. Enable automatic environment resolution by adding your GCP project ID to `.env`:
   ```ini
   GCLOUD_PROJECT_ID=your-gcp-project-id
   ```

### Local Credentials Authentication (ADC)
To run the Firebase Admin SDK locally:
1. Go to **IAM & Admin > Service Accounts** in the GCP Console.
2. Click **Create Service Account**, give it the **Cloud Datastore Owner** (or **Firebase Admin**) role, and click done.
3. Select the created Service Account, go to the **Keys** tab, click **Add Key > Create New Key (JSON)**.
4. Securely download the JSON key file and reference its absolute path in `.env`:
   ```ini
   GOOGLE_APPLICATION_CREDENTIALS=/absolute/path/to/service-account.json
   ```
   *(Note: When deployed to Google Cloud Run, Firebase credentials will resolve automatically without requiring a service account key file.)*

---

## 🛡️ Step 3: Google Sign-In & JWT Auth (OAuth 2.0)

Incident Bridge enforces zero-trust identity access using **Google Identity Services (GSI)**. Only whitelisted users from approved domains can access the Admin Dashboard.

### Creating OAuth 2.0 Credentials
1. Go to the GCP Console and navigate to **APIs & Services > Credentials**.
2. Click **Configure Consent Screen** (if you haven't already), choose **External**, enter your App Name and Email, and click save.
3. Return to the **Credentials** page, click **Create Credentials > OAuth Client ID**.
4. Select **Web Application** as the application type.
5. Configure the JavaScript Origins and Redirects:
   *   **Authorised JavaScript origins**: Add `http://localhost:8080` (local development) and your production Cloud Run URL.
6. Click **Create** and copy your **Client ID**.
7. Configure the auth block in your `.env` file:
   ```ini
   GOOGLE_CLIENT_ID=your-google-client-id.apps.googleusercontent.com
   ALLOWED_INDIVIDUAL_EMAILS=your.email@google.com
   ```

### 🔒 Domain Access & Whitelisting
To prevent unauthorized access, our Express backend JWT-verification middleware decodes GSI JSON Web Signatures and enforces:
*   **Whitelisted Domains**: `@google.com`, `@dynatrace.com`, `@devpost.com`, `@rapid-agent.devpost.com`.
*   **Individual Whitelisting**: Any email listed in `ALLOWED_INDIVIDUAL_EMAILS` is granted admin dashboard access regardless of their domain.

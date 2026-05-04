# Bartending App

Tablet-friendly React drink guide for bar employees, with admin-only drink management.

Employees can browse/search drinks without signing in. Admins sign in with Firebase Authentication email and password, then can add, edit, and delete drinks.

## Run Locally

```bash
npm install
npm run dev -- --host 0.0.0.0
```

If Firebase environment variables are not set, the app falls back to browser `localStorage` and demo admin credentials:

```text
Email: admin001@bartending.local
Password: Pour@123
```

## Firebase Setup

You created a Realtime Database, so this app is now configured to use Firebase Realtime Database.

In Firebase Console, enable:

- Realtime Database
- Authentication: Email/password provider
- Optional: Firebase Hosting

Create an admin auth user in Firebase Authentication. Example:

```text
Email: admin001@bartending.local
Password: your-password
```

## Environment Variables

Copy `.env.example` to `.env` and fill in the Firebase web app values from Firebase project settings:

```text
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_AUTH_DOMAIN=...
VITE_FIREBASE_DATABASE_URL=https://your-project-id-default-rtdb.firebaseio.com
VITE_FIREBASE_PROJECT_ID=...
VITE_FIREBASE_STORAGE_BUCKET=...
VITE_FIREBASE_MESSAGING_SENDER_ID=...
VITE_FIREBASE_APP_ID=...
```

Your database URL is visible at the top of the Realtime Database screen.

## Firebase CLI Setup

Install the Firebase CLI, then log in:

```bash
npm install -g firebase-tools
firebase login
```

Copy `.firebaserc.example` to `.firebaserc` and replace `your-firebase-project-id` with your Firebase project ID.

Deploy Realtime Database rules:

```bash
firebase deploy --only database
```

Deploy the app to Firebase Hosting:

```bash
npm run build
firebase deploy --only hosting
```

## Import Starter Drinks

The app includes a small export script that turns `src/drinks.js` into a Firebase Realtime Database import file.

Create the import file:

```bash
npm run firebase:export-json
```

Then open Firebase Console > Realtime Database, click the three-dot menu in the data viewer, choose **Import JSON**, and upload:

```text
database-import.json
```

## Realtime Database Rules

The rules in `database.rules.json` allow employees to read drinks, while only signed-in admins can add/delete drinks:

```json
{
  "rules": {
    "drinks": {
      ".read": true,
      ".write": "auth != null"
    }
  }
}
```

For a stricter production version, add custom claims or an `admins` node so only approved users can write.

## Build

```bash
npm run build
```

The production output is created in `dist`.

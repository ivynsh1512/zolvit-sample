# Firebase Setup Guide

- **Project ID:** `wadhwani-assosiates` (exact spelling retained)
- **Auth Domain:** `wadhwani-assosiates.firebaseapp.com`
- **Storage Bucket:** `wadhwani-assosiates.firebasestorage.app`
- **Messaging Sender ID:** `630942506886`
- **App ID:** `1:630942506886:web:6152e7f94e5e5d42aa9607`
- **Measurement ID:** `G-69Q511RQPL`

## Frontend Configuration
1. Copy `frontend/.env.example` to `frontend/.env` and verify `EXPO_PUBLIC_FIREBASE_*` values.
2. Firebase is initialized once in `frontend/src/firebase/firebase.ts` with `AsyncStorage` persistence on native and `browserLocalPersistence` on web.
3. Analytics is loaded lazily on web only when `isSupported()` resolves true.

## Backend Configuration
1. Generate a Firebase Admin SDK service account JSON in Firebase Console for `wadhwani-assosiates`.
2. Set `FIREBASE_SERVICE_ACCOUNT_JSON` in backend secrets (never commit to git or `EXPO_PUBLIC_*`).
3. Set `ADMIN_BOOTSTRAP_UID` and `ADMIN_BOOTSTRAP_SECRET` for initial `super_admin` setup via `POST /api/auth/bootstrap-admin`, then clear them.
4. Configure authorized domains (`wadhwaniassociates.in`) in Firebase Authentication settings.

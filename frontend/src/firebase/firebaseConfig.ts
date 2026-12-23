export const firebaseConfig = {
  apiKey:
    process.env.EXPO_PUBLIC_FIREBASE_API_KEY ||
    "AIzaSyAivpJQ3TfmU5NxZzm_ugQKGuCmlA5_2yg",
  authDomain:
    process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN ||
    "wadhwani-assosiates.firebaseapp.com",
  projectId:
    process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID || "wadhwani-assosiates",
  storageBucket:
    process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET ||
    "wadhwani-assosiates.firebasestorage.app",
  messagingSenderId:
    process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || "630942506886",
  appId:
    process.env.EXPO_PUBLIC_FIREBASE_APP_ID ||
    "1:630942506886:web:6152e7f94e5e5d42aa9607",
  measurementId:
    process.env.EXPO_PUBLIC_FIREBASE_MEASUREMENT_ID || "G-69Q511RQPL",
};

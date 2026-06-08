import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getAnalytics, isSupported } from "firebase/analytics";

const firebaseConfig = {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "AIzaSyDtC_05drxP4erY3s8V7bEVcsj_Zrmg-8Y",
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "nuevosistemapedagogico.firebaseapp.com",
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "nuevosistemapedagogico",
    storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "nuevosistemapedagogico.firebasestorage.app",
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "421341450104",
    appId: import.meta.env.VITE_FIREBASE_APP_ID || "1:421341450104:web:234256c19321feac9b028d",
    measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || "G-GWWZXWJVFP"
};

let app, db = null, analytics = null;

try {
    const configValid = Object.values(firebaseConfig).some(val => val && val.length > 0);
    if (!configValid) {
        console.warn("⚠️ Firebase credentials missing/empty. Ensure environment variables are configured in your hosting platform (Netlify).");
    } else {
        // [ACTIVADO PARA PRODUCCIÓN / ALMACENAMIENTO EN LA NUBE]
        app = initializeApp(firebaseConfig);
        db = getFirestore(app);
        isSupported().then(yes => yes && (analytics = getAnalytics(app)));
        console.log("✅ Firebase Inicializado correctamente. Los datos se almacenarán en tiempo real.");
    }
} catch (error) {
    console.error("Error en inicialización de Firebase:", error);
}

export { db, analytics };
import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getAuth } from "firebase/auth";
import { getAnalytics } from "firebase/analytics";

const firebaseConfig = {
  apiKey: "AIzaSyCEOI_J-piG7_qyW6hD1LMlo7Qb9zgwRE4",
  authDomain: "app-easy-menu-bolos-br.firebaseapp.com",
  projectId: "app-easy-menu-bolos-br",
  storageBucket: "app-easy-menu-bolos-br.firebasestorage.app",
  messagingSenderId: "760310742220",
  appId: "1:760310742220:web:c3ac1fe918f2cc2601d669",
  measurementId: "G-MEMTJ9PK9B"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);
export const analytics = getAnalytics(app);

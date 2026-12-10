export const firebaseConfig = {
  apiKey:            'AIzaSyCWKJmGyca2vDVq7Yy6_PU5SK4WIxsW71s',
  authDomain:        'sjss-website-9229.firebaseapp.com',
  projectId:         'sjss-website-9229',
  storageBucket:     'sjss-website-9229.firebasestorage.app',
  messagingSenderId: '900599878470',
  appId:             '1:900599878470:web:db2617e6d5c3a83da28b47',
  measurementId:     'G-XXRE3DZ35E'
};

/**
 * This project uses a *named* Firestore database rather than the `(default)`
 * one, so it must be passed explicitly to getFirestore(). Without it the SDK
 * targets `(default)`, which does not exist here, and every read/write fails.
 */
export const FIRESTORE_DATABASE_ID = 'sjrenovation9229';

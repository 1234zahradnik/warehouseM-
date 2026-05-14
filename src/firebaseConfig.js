// Firebase config for the warehouse project.
//
// Project: warehouse-c0bdc
// Console: https://console.firebase.google.com/project/warehouse-c0bdc
//
// HOW TO FILL IN THE TODO VALUES:
//   1. Open the Firebase console link above.
//   2. Click the gear icon (Project settings).
//   3. Scroll down to "Your apps". If you don't have a Web app yet:
//        - Click the </> icon to "Add app" → Web.
//        - Name it "warehouse-web" (no need to set up hosting here).
//        - Firebase will show you a `firebaseConfig` block. Copy those values.
//   4. Paste apiKey, messagingSenderId, and appId below.
//   5. Double-check databaseURL — if your DB is in Europe or Asia the host will
//      be something like *.europe-west1.firebasedatabase.app instead. The
//      console shows the exact URL on the Realtime Database page.
//
// Note: these values are safe to commit. Firebase frontend keys identify the
// project, they aren't secrets. Security is enforced by the database rules.

import { initializeApp } from 'firebase/app'
import { getDatabase } from 'firebase/database'

const firebaseConfig = {
  apiKey: 'AIzaSyD_KzvY24X4-noZIjqXeQe2y7n0EnGsSVw',
  authDomain: 'warehouse-c0bdc.firebaseapp.com',
  databaseURL: 'https://warehouse-c0bdc-default-rtdb.firebaseio.com',
  projectId: 'warehouse-c0bdc',
  storageBucket: 'warehouse-c0bdc.firebasestorage.app',
  messagingSenderId: '661039716596',
  appId: '1:661039716596:web:eae99f40ece607e71da6a1',
}

const app = initializeApp(firebaseConfig)
export const db = getDatabase(app)
export default app

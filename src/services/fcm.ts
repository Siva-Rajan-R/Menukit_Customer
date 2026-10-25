/**
 * Firebase Cloud Messaging (FCM) Service for Menukit Customer App.
 * Handles customer order status push notifications on mobile (Android/iOS) and desktop.
 */

import { initializeApp, getApps, FirebaseApp } from 'firebase/app';
import { getMessaging, getToken, onMessage, Messaging, MessagePayload } from 'firebase/messaging';
import { api } from './api';

let firebaseApp: FirebaseApp | null = null;
let messagingInstance: Messaging | null = null;

export function isFirebaseConfigured(): boolean {
  const apiKey = import.meta.env.VITE_FIREBASE_API_KEY;
  const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID;
  const messagingSenderId = import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID;
  const appId = import.meta.env.VITE_FIREBASE_APP_ID;
  return Boolean(apiKey && projectId && messagingSenderId && appId);
}

export function initFirebase(): { app: FirebaseApp | null; messaging: Messaging | null } {
  if (firebaseApp && messagingInstance) {
    return { app: firebaseApp, messaging: messagingInstance };
  }

  if (!isFirebaseConfigured()) {
    return { app: null, messaging: null };
  }

  try {
    const firebaseConfig = {
      apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
      authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || `${import.meta.env.VITE_FIREBASE_PROJECT_ID}.firebaseapp.com`,
      projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
      storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || `${import.meta.env.VITE_FIREBASE_PROJECT_ID}.appspot.com`,
      messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
      appId: import.meta.env.VITE_FIREBASE_APP_ID,
      measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
    };

    const existingApps = getApps();
    firebaseApp = existingApps.length > 0 ? existingApps[0] : initializeApp(firebaseConfig);

    if (typeof window !== 'undefined' && 'Notification' in window && 'serviceWorker' in navigator) {
      messagingInstance = getMessaging(firebaseApp);
    }

    return { app: firebaseApp, messaging: messagingInstance };
  } catch (error) {
    console.warn('[FCM Customer] Failed to initialize Firebase:', error);
    return { app: null, messaging: null };
  }
}

export async function registerCustomerFCMToken(
  customerPhone?: string
): Promise<{ success: boolean; token?: string; error?: string }> {
  if (typeof window === 'undefined') return { success: false, error: 'Window not defined' };
  if (!('Notification' in window)) return { success: false, error: 'Notifications not supported' };
  if (!('serviceWorker' in navigator)) return { success: false, error: 'Service workers not supported' };
  if (!isFirebaseConfigured()) return { success: false, error: 'Firebase not configured' };

  const { messaging } = initFirebase();
  if (!messaging) return { success: false, error: 'Messaging not available' };

  try {
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      return { success: false, error: 'Permission denied' };
    }

    let swReg = await navigator.serviceWorker.getRegistration('/firebase-messaging-sw.js');
    if (!swReg) {
      swReg = await navigator.serviceWorker.register('/firebase-messaging-sw.js', { scope: '/' });
    }

    const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY || undefined;
    const token = await getToken(messaging, {
      vapidKey: vapidKey && vapidKey.trim() ? vapidKey.trim() : undefined,
      serviceWorkerRegistration: swReg,
    });

    if (!token) return { success: false, error: 'Could not obtain token' };

    localStorage.setItem('customer_fcm_token', token);

    const ua = navigator.userAgent || '';
    const isIOS = /iPad|iPhone|iPod/.test(ua);
    const isAndroid = /Android/.test(ua);
    const platform = isIOS ? 'ios' : isAndroid ? 'android' : 'web';
    const deviceType = isIOS || isAndroid ? 'mobile' : 'desktop';

    const phone = customerPhone || localStorage.getItem('customer_phone') || undefined;

    await api.post('/notifications/fcm/register', {
      token,
      customer_phone: phone,
      platform,
      device_type: deviceType,
      user_agent: ua,
    });

    return { success: true, token };
  } catch (err: any) {
    console.warn('[FCM Customer] Registration error:', err);
    return { success: false, error: err?.message || 'Failed to register token' };
  }
}

export function setupCustomerForegroundListener(
  onNotification?: (payload: MessagePayload) => void
): () => void {
  const { messaging } = initFirebase();
  if (!messaging) return () => {};

  try {
    return onMessage(messaging, (payload) => {
      console.info('[FCM Customer] Foreground message:', payload);
      if (onNotification) onNotification(payload);
    });
  } catch {
    return () => {};
  }
}

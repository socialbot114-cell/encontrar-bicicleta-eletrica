import { Capacitor, registerPlugin } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';
import { LocalNotifications } from '@capacitor/local-notifications';
import type { BackgroundGeolocationPlugin } from '@capacitor-community/background-geolocation';
import { classifyLocationError, toGpsFix, type GpsFix, type LocationErrorKind } from './gpsFix';

interface LocationCoords {
  latitude: number;
  longitude: number;
}

export type { GpsFix, LocationErrorKind } from './gpsFix';

/** Native-only: keeps delivering fixes while the app is in the background, with a notification. */
const BackgroundGeolocation = registerPlugin<BackgroundGeolocationPlugin>('BackgroundGeolocation');

export type StopWatch = () => Promise<void>;

/**
 * `granted`: precise location, what a route needs.
 * `approximate`: the user chose coarse location only (Android 12+ and iOS reduced accuracy); fixes would be too rough.
 * `denied`: no location at all.
 */
export type LocationPermission = 'granted' | 'approximate' | 'denied';

export interface WatchNotice {
  /** Title of the ongoing notification shown while recording in the background. */
  title: string;
  message: string;
}

function isNative(): boolean {
  return Capacitor.isNativePlatform();
}

/**
 * Asks for precise location before a recording starts. On the web the browser prompts when the
 * watch starts, so this resolves to `granted`.
 */
export async function requestLocationPermission(): Promise<LocationPermission> {
  if (!isNative()) return 'granted';
  let status = await Geolocation.checkPermissions();
  if (status.location !== 'granted') {
    status = await Geolocation.requestPermissions({ permissions: ['location', 'coarseLocation'] });
  }
  if (status.location === 'granted') return 'granted';
  return status.coarseLocation === 'granted' ? 'approximate' : 'denied';
}

/**
 * Android 13+ needs a runtime permission to show the foreground-service notification. Without it
 * recording still works, but the user cannot see that it is running. iOS shows its own indicator.
 */
export async function requestNotificationPermission(): Promise<boolean> {
  if (!isNative() || Capacitor.getPlatform() !== 'android') return true;
  try {
    const current = await LocalNotifications.checkPermissions();
    if (current.display === 'granted') return true;
    const next = await LocalNotifications.requestPermissions();
    return next.display === 'granted';
  } catch {
    return false;
  }
}

/** Opens this app's page in the system settings, where the user can change location access. */
export async function openLocationSettings(): Promise<void> {
  if (!isNative()) return;
  await BackgroundGeolocation.openSettings().catch(() => undefined);
}

/**
 * Streams GPS fixes until the returned function is called. Native platforms keep streaming with the
 * app in the background (the notification in `notice` is shown meanwhile). The web only streams in
 * the foreground.
 */
export async function watchLocation(
  onFix: (fix: GpsFix) => void,
  onError: (kind: LocationErrorKind) => void,
  notice: WatchNotice,
): Promise<StopWatch> {
  if (isNative()) {
    const id = await BackgroundGeolocation.addWatcher(
      {
        backgroundTitle: notice.title,
        backgroundMessage: notice.message,
        // Permission is already granted by `requestLocationPermission`; the plugin still asks iOS to
        // upgrade "while using" to "always", which is what background recording needs.
        requestPermissions: true,
        stale: false,
        distanceFilter: 0,
      },
      (location, error) => {
        if (error || !location) {
          onError(classifyLocationError(error));
          return;
        }
        const fix = toGpsFix(location, Date.now());
        if (fix) onFix(fix);
      },
    );
    return async () => {
      await BackgroundGeolocation.removeWatcher({ id });
    };
  }

  if (!navigator.geolocation) {
    throw new Error('Geolocation not supported');
  }
  const id = navigator.geolocation.watchPosition(
    (position) => {
      const fix = toGpsFix(
        {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy,
          altitude: position.coords.altitude,
          time: position.timestamp,
        },
        Date.now(),
      );
      if (fix) onFix(fix);
    },
    (error) => onError(classifyLocationError(error)),
    { enableHighAccuracy: true, timeout: 15_000, maximumAge: 0 },
  );
  return async () => {
    navigator.geolocation.clearWatch(id);
  };
}

export async function getCurrentPosition(): Promise<LocationCoords> {
  if (isNative()) {
    const pos = await Geolocation.getCurrentPosition();
    return {
      latitude: pos.coords.latitude,
      longitude: pos.coords.longitude,
    };
  }

  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Geolocation not supported'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
      }),
      reject,
    );
  });
}

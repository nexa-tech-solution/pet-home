import { useEffect } from 'react';
import { Platform } from 'react-native';
import {
  PERMISSIONS,
  requestMultiple,
  type Permission,
} from 'react-native-permissions';

/**
 * Android only needs CAMERA: gallery picking goes through the SAF document
 * picker, which grants per-file access without a permission. iOS gates the
 * camera and the photo library separately behind WKWebView's file picker.
 */
const MEDIA_PERMISSIONS = Platform.select<Permission[]>({
  android: [PERMISSIONS.ANDROID.CAMERA],
  ios: [PERMISSIONS.IOS.CAMERA, PERMISSIONS.IOS.PHOTO_LIBRARY],
  default: [],
});

/**
 * Asks for the permissions behind the web app's image upload up front, on mount.
 *
 * The WebView exposes no hook into its file chooser, so there is no way to ask
 * at the moment the user taps Upload -- asking on mount is the only point we
 * control. On Android this is also load-bearing rather than cosmetic: once
 * CAMERA is declared in the manifest, RNCWebViewModuleImpl.needsCameraPermission()
 * strips the camera option from the chooser while the permission is ungranted.
 */
export const useMediaPermissions = () => {
  useEffect(() => {
    if (MEDIA_PERMISSIONS.length === 0) {
      return;
    }

    requestMultiple(MEDIA_PERMISSIONS).catch(error => {
      // Best-effort: the upload chooser still opens without this, so a failed
      // prompt must never stop the WebView from rendering.
      console.warn('[permissions] media permission request failed', error);
    });
  }, []);
};

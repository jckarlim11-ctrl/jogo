import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  reauthenticateWithPopup,
  signInWithPopup,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../../firebase-applet-config.json';
import {
  DriveAuthExpiredError,
  verifyDriveTokenAccess,
} from '../character/googleDriveMixamo';
import { clearDriveSessionCache } from '../character/googleDriveSessionCache';

export const SCOPES = [
  'https://www.googleapis.com/auth/drive.readonly',
] as const;

const DEFAULT_TOKEN_TTL_MS = 50 * 60 * 1000; // 50 min conservative TTL (Google OAuth tokens last ~60 min)
const TOKEN_EXPIRY_BUFFER_MS = 60 * 1000; // Invalidate 60s before theoretical expiry

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

let isSigningIn = false;
let pendingAuthPromise: Promise<{ user: User; accessToken: string }> | null = null;

// Keep OAuth access token strictly in memory (never in localStorage or sessionStorage)
let cachedAccessToken: string | null = null;
let cachedTokenExpiresAt = 0;
let cachedUser: User | null = null;

export function isTokenStillValid(
  token: string | null,
  expiresAt: number,
  now = Date.now()
): boolean {
  if (!token || token.trim().length === 0) return false;
  return now < expiresAt - TOKEN_EXPIRY_BUFFER_MS;
}

function createDriveProvider(options?: {
  forceConsent?: boolean;
  loginHint?: string | null;
  includeAccountPicker?: boolean;
}): GoogleAuthProvider {
  const driveProvider = new GoogleAuthProvider();
  for (let i = 0; i < SCOPES.length; i++) {
    driveProvider.addScope(SCOPES[i]);
  }

  const customParams: Record<string, string> = {};
  if (options?.includeAccountPicker === false) {
    customParams.prompt = 'consent';
  } else if (options?.forceConsent) {
    customParams.prompt = 'consent select_account';
  } else {
    customParams.prompt = 'select_account consent';
  }

  if (options?.loginHint) {
    customParams.login_hint = options.loginHint;
  }

  driveProvider.setCustomParameters(customParams);
  return driveProvider;
}

function formatFirebaseAuthError(error: unknown): Error {
  if (error instanceof Error) {
    const code = (error as { code?: string }).code;
    switch (code) {
      case 'auth/popup-closed-by-user':
        return new Error(
          'A janela de autorização do Google foi fechada antes da conclusão.'
        );
      case 'auth/popup-blocked':
        return new Error(
          'O navegador bloqueou o pop-up de login do Google. Libere pop-ups para este site e tente novamente.'
        );
      case 'auth/cancelled-popup-request':
        return new Error(
          'Solicitação anterior de login cancelada. Conclua na janela mais recente.'
        );
      case 'auth/unauthorized-domain':
        return new Error(
          'Este domínio ainda não está autorizado no Firebase Authentication para login Google.'
        );
      case 'auth/network-request-failed':
        return new Error(
          'Falha de rede ao comunicar com os servidores de autenticação do Google.'
        );
      case 'auth/operation-not-allowed':
        return new Error(
          'O provedor de login Google não está ativado no Firebase Authentication deste projeto.'
        );
      default:
        return error;
    }
  }
  return new Error('Falha inesperada na autenticação com o Google Drive.');
}

function getDriveAccessTokenSync(): string | null {
  if (!isTokenStillValid(cachedAccessToken, cachedTokenExpiresAt)) {
    clearCachedDriveToken();
    return null;
  }
  return cachedAccessToken;
}

export function clearCachedDriveToken(): void {
  cachedAccessToken = null;
  cachedTokenExpiresAt = 0;
}

export function hasActiveFirebaseSession(): boolean {
  return Boolean(auth.currentUser || cachedUser);
}

export function getCurrentDriveUser(): User | null {
  return auth.currentUser ?? cachedUser;
}

export function getDriveTokenRemainingSeconds(): number {
  const token = getDriveAccessTokenSync();
  if (!token) return 0;
  return Math.max(0, Math.floor((cachedTokenExpiresAt - Date.now()) / 1000));
}

export function initDriveAuth(
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void,
  onAuthNeedsRenewal?: (user: User) => void
): () => void {
  return onAuthStateChanged(auth, (user: User | null) => {
    const prevUid = cachedUser?.uid ?? null;
    cachedUser = user;

    if (user) {
      if (prevUid && prevUid !== user.uid) {
        clearCachedDriveToken();
        clearDriveSessionCache();
      }
      const validToken = getDriveAccessTokenSync();
      if (validToken) {
        onAuthSuccess?.(user, validToken);
      } else if (!isSigningIn) {
        clearCachedDriveToken();
        if (onAuthNeedsRenewal) {
          onAuthNeedsRenewal(user);
        } else {
          onAuthFailure?.();
        }
      }
    } else {
      clearCachedDriveToken();
      clearDriveSessionCache();
      onAuthFailure?.();
    }
  });
}

async function finalizeCredentialAndVerify(
  user: User,
  accessToken: string | undefined
): Promise<{ user: User; accessToken: string }> {
  if (!accessToken || !accessToken.trim()) {
    clearCachedDriveToken();
    throw new DriveAuthExpiredError(
      'O Google não retornou um token OAuth 2.0 válido. Tente autorizar novamente marcando a permissão do Google Drive.'
    );
  }

  // Verify the token and drive.readonly scope immediately against Drive API
  // before caching it in memory.
  await verifyDriveTokenAccess(accessToken);

  cachedAccessToken = accessToken;
  cachedTokenExpiresAt = Date.now() + DEFAULT_TOKEN_TTL_MS;
  cachedUser = user;
  return { user, accessToken };
}

export async function signInWithGoogleDrive(options?: {
  forceConsent?: boolean;
}): Promise<{
  user: User;
  accessToken: string;
}> {
  if (pendingAuthPromise) {
    return pendingAuthPromise;
  }

  pendingAuthPromise = (async () => {
    try {
      isSigningIn = true;
      const driveProvider = createDriveProvider({
        forceConsent: options?.forceConsent ?? true,
        includeAccountPicker: true,
      });
      const result = await signInWithPopup(auth, driveProvider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      return await finalizeCredentialAndVerify(result.user, credential?.accessToken);
    } catch (error) {
      clearCachedDriveToken();
      throw formatFirebaseAuthError(error);
    } finally {
      isSigningIn = false;
      pendingAuthPromise = null;
    }
  })();

  return pendingAuthPromise;
}

export async function renewDriveAccessToken(options?: {
  forceConsent?: boolean;
}): Promise<{
  user: User;
  accessToken: string;
}> {
  if (pendingAuthPromise) {
    return pendingAuthPromise;
  }

  const currentUser = auth.currentUser ?? cachedUser;
  if (!currentUser) {
    return signInWithGoogleDrive({ forceConsent: options?.forceConsent ?? true });
  }

  pendingAuthPromise = (async () => {
    try {
      isSigningIn = true;
      const driveProvider = createDriveProvider({
        forceConsent: options?.forceConsent ?? true,
        includeAccountPicker: false,
        loginHint: currentUser.email,
      });

      try {
        const result = await reauthenticateWithPopup(currentUser, driveProvider);
        const credential = GoogleAuthProvider.credentialFromResult(result);
        return await finalizeCredentialAndVerify(result.user, credential?.accessToken);
      } catch (err) {
        const code = (err as { code?: string })?.code;
        if (
          code === 'auth/user-mismatch' ||
          code === 'auth/requires-recent-login' ||
          code === 'auth/user-token-expired' ||
          code === 'auth/null-user'
        ) {
          const fallbackProvider = createDriveProvider({
            forceConsent: true,
            includeAccountPicker: true,
          });
          const fallbackResult = await signInWithPopup(auth, fallbackProvider);
          const fallbackCredential =
            GoogleAuthProvider.credentialFromResult(fallbackResult);
          return await finalizeCredentialAndVerify(
            fallbackResult.user,
            fallbackCredential?.accessToken
          );
        }
        throw err;
      }
    } catch (error) {
      clearCachedDriveToken();
      throw formatFirebaseAuthError(error);
    } finally {
      isSigningIn = false;
      pendingAuthPromise = null;
    }
  })();

  return pendingAuthPromise;
}

export async function getDriveAccessToken(): Promise<string | null> {
  return getDriveAccessTokenSync();
}

export async function ensureValidDriveAccessToken(options?: {
  allowInteractiveRenewal?: boolean;
  forceConsent?: boolean;
}): Promise<string | null> {
  const current = getDriveAccessTokenSync();
  if (current) {
    return current;
  }

  if (options?.allowInteractiveRenewal) {
    const renewed = await renewDriveAccessToken({
      forceConsent: options.forceConsent ?? true,
    });
    return renewed.accessToken;
  }

  return null;
}

export async function logoutGoogleDrive(): Promise<void> {
  clearCachedDriveToken();
  clearDriveSessionCache();
  cachedUser = null;
  await auth.signOut();
}

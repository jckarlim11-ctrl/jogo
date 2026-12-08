import type { CharacterAnimState } from './types';
import type { DriveFbxFile } from './googleDriveMixamo';

export interface DriveSessionCacheSnapshot {
  hasScanned: boolean;
  searchFilter: string;
  driveFiles: DriveFbxFile[];
  selectedSlotIds: Partial<Record<CharacterAnimState, string>>;
  notice: string | null;
  downloadedIdleBuffer: ArrayBuffer | null;
  downloadedAnimBuffers: Partial<Record<CharacterAnimState, ArrayBuffer>>;
  downloadedIdleName: string | null;
  downloadedSlotNames: Partial<Record<CharacterAnimState, string>>;
  appliedToMatch: boolean;
}

// Strictly in-memory session cache across modal unmount/remount (Main Menu <-> TESTE FBX).
// Access tokens are NEVER stored here or in localStorage/sessionStorage.
let sessionCache: DriveSessionCacheSnapshot = createEmptySessionCache();

function createEmptySessionCache(): DriveSessionCacheSnapshot {
  return {
    hasScanned: false,
    searchFilter: '',
    driveFiles: [],
    selectedSlotIds: {},
    notice: null,
    downloadedIdleBuffer: null,
    downloadedAnimBuffers: {},
    downloadedIdleName: null,
    downloadedSlotNames: {},
    appliedToMatch: false,
  };
}

export function getDriveSessionCache(): DriveSessionCacheSnapshot {
  return sessionCache;
}

export function updateDriveSessionCache(
  patch: Partial<DriveSessionCacheSnapshot>
): void {
  sessionCache = {
    ...sessionCache,
    ...patch,
  };
}

export function clearDriveSessionCache(): void {
  sessionCache = createEmptySessionCache();
}

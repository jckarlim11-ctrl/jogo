import { CHARACTER_ANIM_STATES, type CharacterAnimState } from './types';

export interface DriveFbxFile {
  id: string;
  name: string;
  sizeBytes: number;
  modifiedTime: string;
  mimeType: string;
}

const DRIVE_API_BASE = 'https://www.googleapis.com/drive/v3';
const DRIVE_FILES_ENDPOINT = `${DRIVE_API_BASE}/files`;
const DRIVE_ABOUT_ENDPOINT = `${DRIVE_API_BASE}/about`;

export class DriveAuthExpiredError extends Error {
  readonly status = 401;

  constructor(
    message = 'Token do Google Drive expirado ou inválido (401). Renove a autorização para continuar.'
  ) {
    super(message);
    this.name = 'DriveAuthExpiredError';
  }
}

export class DriveScopeInsufficientError extends Error {
  readonly status = 403;
  readonly reason: string;

  constructor(
    reason = 'insufficientPermissions',
    message = 'Permissão de leitura do Google Drive (drive.readonly) não foi concedida (403). Autorize novamente e marque a permissão do Google Drive na tela do Google.'
  ) {
    super(message);
    this.name = 'DriveScopeInsufficientError';
    this.reason = reason;
  }
}

export class DrivePermissionError extends Error {
  readonly status = 403;
  readonly reason: string;

  constructor(reason: string, message: string) {
    super(message);
    this.name = 'DrivePermissionError';
    this.reason = reason;
  }
}

interface GoogleApiErrorPayload {
  error?: {
    code?: number;
    message?: string;
    status?: string;
    errors?: Array<{
      message?: string;
      domain?: string;
      reason?: string;
    }>;
    details?: Array<{
      reason?: string;
      domain?: string;
      message?: string;
      metadata?: Record<string, string>;
    }>;
  };
}

export function classifyDriveHttpError(
  status: number,
  bodyText: string,
  fallbackLabel = 'Google Drive'
): Error {
  let apiMessage = '';
  let primaryReason = '';
  let detailReason = '';
  let apiStatus = '';
  let consumerInfo = '';

  if (bodyText.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(bodyText) as GoogleApiErrorPayload;
      apiMessage = parsed.error?.message ?? '';
      apiStatus = parsed.error?.status ?? '';
      const errReason = parsed.error?.errors?.[0]?.reason ?? '';
      const errorInfoDetail = parsed.error?.details?.find((d) => Boolean(d.reason));
      detailReason = errorInfoDetail?.reason ?? '';
      primaryReason = errReason || detailReason || '';
      consumerInfo = errorInfoDetail?.metadata?.consumer ?? '';
    } catch {
      // Non-JSON or malformed error body; fall through safely
    }
  }

  const reasonsTag = [primaryReason, detailReason && detailReason !== primaryReason ? detailReason : '', apiStatus]
    .filter(Boolean)
    .join(' / ');
  const rawDetail = [
    reasonsTag ? `reason: ${reasonsTag}` : '',
    consumerInfo ? `consumer: ${consumerInfo}` : '',
    apiMessage ? `API: "${apiMessage}"` : (!apiMessage && bodyText.trim() ? `API: ${bodyText.trim().slice(0, 220)}` : ''),
  ]
    .filter(Boolean)
    .join(' | ');

  if (status === 401) {
    return new DriveAuthExpiredError(
      `Sessão de acesso ao Google Drive expirou ou foi revogada (401)${rawDetail ? ` [${rawDetail}]` : '.'} Clique em conectar/renovar para gerar um novo token.`
    );
  }

  if (status === 403) {
    const reasonLower = `${primaryReason} ${detailReason}`.toLowerCase();
    const messageLower = apiMessage.toLowerCase();

    if (
      reasonLower.includes('insufficientpermissions') ||
      reasonLower.includes('access_token_scope_insufficient') ||
      reasonLower.includes('insufficientfilepermissions') ||
      messageLower.includes('insufficient authentication scopes') ||
      messageLower.includes('insufficient permission')
    ) {
      return new DriveScopeInsufficientError(
        primaryReason || detailReason || 'insufficientPermissions',
        `Permissão de leitura do Google Drive (drive.readonly) não foi concedida (403). Autorize novamente marcando a permissão do Google Drive.${rawDetail ? ` [${rawDetail}]` : ''}`
      );
    }

    if (
      reasonLower.includes('accessnotconfigured') ||
      reasonLower.includes('service_disabled') ||
      reasonLower.includes('api_key_service_blocked') ||
      messageLower.includes('has not been used in project') ||
      messageLower.includes('is disabled')
    ) {
      return new DrivePermissionError(
        primaryReason || detailReason || 'accessNotConfigured',
        `Erro 403 da Google Drive API (API desativada/bloqueada para o projeto do token).${rawDetail ? ` [${rawDetail}]` : ''}`
      );
    }

    if (
      reasonLower.includes('ratelimitexceeded') ||
      reasonLower.includes('userratelimitexceeded') ||
      reasonLower.includes('sharingratelimitexceeded')
    ) {
      return new DrivePermissionError(
        primaryReason || detailReason,
        `Limite de requisições da API do Google Drive atingido temporariamente (403). Aguarde alguns segundos e tente novamente.${rawDetail ? ` [${rawDetail}]` : ''}`
      );
    }

    if (
      reasonLower.includes('cannotdownloadfile') ||
      reasonLower.includes('appnotauthorizedtofile') ||
      reasonLower.includes('domainpolicy')
    ) {
      return new DrivePermissionError(
        primaryReason || detailReason,
        `O Google Drive recusou o acesso ou download (403).${rawDetail ? ` [${rawDetail}]` : ''}`
      );
    }

    return new DrivePermissionError(
      primaryReason || detailReason || 'forbidden',
      `Acesso negado pelo Google Drive (403).${rawDetail ? ` [${rawDetail}]` : ''}`
    );
  }

  if (status === 404) {
    return new Error(
      `Arquivo não encontrado ou sem acesso visível no Google Drive (404).${rawDetail ? ` [${rawDetail}]` : ''}`
    );
  }

  const concise = apiMessage || bodyText.slice(0, 180) || 'Erro inesperado';
  return new Error(`Erro no ${fallbackLabel} (${status}): ${concise}`);
}

function assertNonEmptyToken(accessToken: string): string {
  const trimmed = accessToken.trim();
  if (!trimmed) {
    throw new DriveAuthExpiredError(
      'Token de acesso do Google Drive ausente ou expirado. Conecte sua conta Google novamente.'
    );
  }
  return trimmed;
}

export async function verifyDriveTokenAccess(
  accessToken: string
): Promise<{ emailAddress?: string; displayName?: string }> {
  const token = assertNonEmptyToken(accessToken);
  const params = new URLSearchParams({
    fields: 'user(emailAddress,displayName)',
  });

  const res = await fetch(`${DRIVE_ABOUT_ENDPOINT}?${params.toString()}`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => res.statusText);
    throw classifyDriveHttpError(res.status, errText, 'validação do Google Drive');
  }

  const data = (await res.json()) as {
    user?: { emailAddress?: string; displayName?: string };
  };
  return {
    emailAddress: data.user?.emailAddress,
    displayName: data.user?.displayName,
  };
}

export async function listMixamoDriveFbxFiles(
  accessToken: string,
  nameFilter?: string
): Promise<DriveFbxFile[]> {
  const token = assertNonEmptyToken(accessToken);
  const safeFilter = nameFilter?.trim().replace(/['\\]/g, '') ?? '';
  const baseQuery =
    "trashed = false and (name contains '.fbx' or name contains '.FBX' or fileExtension = 'fbx' or name contains '.glb' or name contains '.GLB' or fileExtension = 'glb' or name contains '.gltf' or name contains '.GLTF' or fileExtension = 'gltf')";
  const fullQuery = safeFilter
    ? `${baseQuery} and name contains '${safeFilter}'`
    : baseQuery;

  const params = new URLSearchParams({
    q: fullQuery,
    fields: 'files(id,name,size,modifiedTime,mimeType)',
    orderBy: 'modifiedTime desc',
    pageSize: '100',
    supportsAllDrives: 'true',
    includeItemsFromAllDrives: 'true',
  });

  const res = await fetch(`${DRIVE_FILES_ENDPOINT}?${params.toString()}`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => res.statusText);
    throw classifyDriveHttpError(res.status, errText, 'listagem do Google Drive');
  }

  const data = (await res.json()) as {
    files?: Array<{
      id?: string;
      name?: string;
      size?: string;
      modifiedTime?: string;
      mimeType?: string;
    }>;
  };

  const files: DriveFbxFile[] = [];
  const rawFiles = data.files ?? [];
  for (let i = 0; i < rawFiles.length; i++) {
    const f = rawFiles[i];
    if (!f.id || !f.name) continue;
    files.push({
      id: f.id,
      name: f.name,
      sizeBytes: f.size ? Number(f.size) || 0 : 0,
      modifiedTime: f.modifiedTime ?? '',
      mimeType: f.mimeType ?? 'application/octet-stream',
    });
  }
  return files;
}

const STATE_NAME_HINTS: Record<CharacterAnimState, readonly string[]> = {
  IDLE: ['idle'],
  WALK: ['walk', 'walking'],
  RUN: ['run', 'running', 'sprint'],
  AIM: ['aim', 'aiming', 'ads'],
  SHOOT: ['shoot', 'fire', 'firing', 'gunplay'],
  RELOAD: ['reload', 'reloading'],
  DEATH: ['death', 'dying', 'dead'],
};

export function autoMatchMixamoSlots(
  files: DriveFbxFile[]
): Partial<Record<CharacterAnimState, DriveFbxFile>> {
  const matched: Partial<Record<CharacterAnimState, DriveFbxFile>> = {};
  const usedIds = new Set<string>();

  // First pass: exact stem matches (e.g., IDLE.fbx, IDLE.glb, walk.gltf)
  for (let s = 0; s < CHARACTER_ANIM_STATES.length; s++) {
    const state = CHARACTER_ANIM_STATES[s];
    const stateLower = state.toLowerCase();
    const exact = files.find((f) => {
      if (usedIds.has(f.id)) return false;
      const stem = f.name.trim().toLowerCase().replace(/\.(fbx|glb|gltf)$/i, '');
      return stem === stateLower;
    });
    if (exact) {
      matched[state] = exact;
      usedIds.add(exact.id);
    }
  }

  // Second pass: substring hints for remaining unmatched slots
  for (let s = 0; s < CHARACTER_ANIM_STATES.length; s++) {
    const state = CHARACTER_ANIM_STATES[s];
    if (matched[state]) continue;
    const hints = STATE_NAME_HINTS[state];
    const fuzzy = files.find((f) => {
      if (usedIds.has(f.id)) return false;
      const lower = f.name.toLowerCase().replace(/\.(fbx|glb|gltf)$/i, '');
      return hints.some((h) => lower === h || lower.includes(h));
    });
    if (fuzzy) {
      matched[state] = fuzzy;
      usedIds.add(fuzzy.id);
    }
  }

  return matched;
}

export async function downloadDriveFileArrayBuffer(
  accessToken: string,
  fileId: string
): Promise<ArrayBuffer> {
  const token = assertNonEmptyToken(accessToken);
  const url = `${DRIVE_FILES_ENDPOINT}/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`;
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => res.statusText);
    throw classifyDriveHttpError(res.status, errText, 'download do Google Drive');
  }

  return res.arrayBuffer();
}

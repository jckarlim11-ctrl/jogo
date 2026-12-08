import {
  AlertTriangle,
  Bone,
  CheckCircle2,
  CloudDownload,
  Download,
  FileUp,
  LogOut,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type PointerEvent,
  type WheelEvent,
} from 'react';
import {
  clearCachedDriveToken,
  ensureValidDriveAccessToken,
  getCurrentDriveUser,
  hasActiveFirebaseSession,
  initDriveAuth,
  logoutGoogleDrive,
  renewDriveAccessToken,
  signInWithGoogleDrive,
} from '../game/auth/googleDriveAuth';
import {
  CHARACTER_ANIM_STATES,
  DriveAuthExpiredError,
  DrivePermissionError,
  DriveScopeInsufficientError,
  LOCOMOTION_PREVIEW_STATES,
  MIXAMO_DEFAULT_FOLDER_LAYOUT,
  MixamoPreviewRenderer,
  autoMatchMixamoSlots,
  createInitialIdlePreviewReport,
  downloadDriveFileArrayBuffer,
  getDriveSessionCache,
  listMixamoDriveFbxFiles,
  updateDriveSessionCache,
  verifyDriveTokenAccess,
  type CharacterAnimState,
  type DriveFbxFile,
  type IdlePreviewValidationReport,
} from '../game/character';

interface MixamoPreviewModalProps {
  onClose: () => void;
  onApplyToGame?: (
    idleModelBuffer: ArrayBuffer,
    animationBuffers: Partial<Record<CharacterAnimState, ArrayBuffer>>,
    idleFileName?: string
  ) => Promise<boolean> | boolean | void;
  onFallbackToProvisional?: () => void;
}

function StatusRow({
  label,
  ok,
  detail,
}: {
  label: string;
  ok: boolean;
  detail: string;
}) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-900/75 px-3 py-2">
      <div className="flex items-center gap-2 min-w-0">
        {ok ? (
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
        ) : (
          <XCircle className="h-4 w-4 shrink-0 text-slate-500" />
        )}
        <span className="text-xs font-semibold text-slate-200 truncate">{label}</span>
      </div>
      <span
        className={`font-mono-hud text-[11px] shrink-0 ${
          ok ? 'text-emerald-300' : 'text-slate-400'
        }`}
      >
        {detail}
      </span>
    </div>
  );
}

function saveArrayBufferAsFile(buffer: ArrayBuffer, filename: string): void {
  const blob = new Blob([buffer], { type: 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function MixamoPreviewModal({
  onClose,
  onApplyToGame,
  onFallbackToProvisional,
}: MixamoPreviewModalProps) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<MixamoPreviewRenderer | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const walkFileInputRef = useRef<HTMLInputElement>(null);
  const runFileInputRef = useRef<HTMLInputElement>(null);
  const lastDragPosRef = useRef<{ x: number; y: number } | null>(null);

  const initialSessionCache = getDriveSessionCache();

  const downloadedBuffersRef = useRef<{
    idle: ArrayBuffer | null;
    anims: Partial<Record<CharacterAnimState, ArrayBuffer>>;
  }>({
    idle: initialSessionCache.downloadedIdleBuffer,
    anims: { ...initialSessionCache.downloadedAnimBuffers },
  });

  const [report, setReport] = useState<IdlePreviewValidationReport>(
    createInitialIdlePreviewReport
  );
  const [showSkeleton, setShowSkeleton] = useState(false);
  const [paused, setPaused] = useState(false);
  const [activeState, setActiveState] = useState<CharacterAnimState>('IDLE');
  const [appliedToMatch, setAppliedToMatch] = useState(
    initialSessionCache.appliedToMatch
  );

  // Google Drive Auth & Discovery State
  const [needsAuth, setNeedsAuth] = useState(true);
  const [needsRenewal, setNeedsRenewal] = useState(false);
  const [forceConsentRequired, setForceConsentRequired] = useState(false);
  const [driveUserEmail, setDriveUserEmail] = useState<string | null>(
    () => getCurrentDriveUser()?.email ?? getCurrentDriveUser()?.displayName ?? null
  );
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [isScanningDrive, setIsScanningDrive] = useState(false);
  const [isDownloadingDrive, setIsDownloadingDrive] = useState(false);
  const [driveSearchFilter, setDriveSearchFilter] = useState(
    initialSessionCache.searchFilter
  );
  const [driveFiles, setDriveFiles] = useState<DriveFbxFile[]>(
    initialSessionCache.driveFiles
  );
  const [selectedSlotIds, setSelectedSlotIds] = useState<
    Partial<Record<CharacterAnimState, string>>
  >(initialSessionCache.selectedSlotIds);
  const [driveNotice, setDriveNotice] = useState<string | null>(
    initialSessionCache.notice
  );
  const [driveError, setDriveError] = useState<string | null>(null);

  const [isApplyingToGame, setIsApplyingToGame] = useState(false);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    const preview = new MixamoPreviewRenderer(el, (nextReport) => {
      setReport(nextReport);
      setActiveState(nextReport.activePreviewState);
    });
    rendererRef.current = preview;

    const cached = getDriveSessionCache();
    if (cached.downloadedIdleBuffer) {
      void preview.loadFullMixamoBuffers(
        cached.downloadedIdleBuffer,
        cached.downloadedAnimBuffers,
        cached.downloadedIdleName ?? 'IDLE.fbx',
        cached.downloadedSlotNames
      );
    }

    return () => {
      preview.dispose();
      rendererRef.current = null;
    };
  }, []);

  const executeWithValidDriveToken = useCallback(
    async <T,>(
      interactive: boolean,
      operation: (token: string) => Promise<T>
    ): Promise<T> => {
      let token = await ensureValidDriveAccessToken({
        allowInteractiveRenewal: interactive,
        forceConsent: forceConsentRequired,
      });

      if (!token) {
        setNeedsAuth(true);
        setNeedsRenewal(hasActiveFirebaseSession());
        throw new DriveAuthExpiredError(
          'Conecte ou renove a autorização do Google Drive antes de continuar.'
        );
      }

      try {
        return await operation(token);
      } catch (err) {
        if (err instanceof DriveAuthExpiredError) {
          clearCachedDriveToken();
          if (interactive) {
            const renewed = await renewDriveAccessToken({ forceConsent: true });
            setNeedsAuth(false);
            setNeedsRenewal(false);
            setForceConsentRequired(false);
            setDriveUserEmail(
              renewed.user.email ??
                renewed.user.displayName ??
                'Conta Google conectada'
            );
            token = renewed.accessToken;
            return await operation(token);
          }
          setNeedsAuth(true);
          setNeedsRenewal(hasActiveFirebaseSession());
          throw err;
        }

        if (err instanceof DriveScopeInsufficientError) {
          clearCachedDriveToken();
          setNeedsAuth(true);
          setNeedsRenewal(hasActiveFirebaseSession());
          setForceConsentRequired(true);
          throw err;
        }

        throw err;
      }
    },
    [forceConsentRequired]
  );

  const scanDriveForFbx = useCallback(
    async (options?: {
      tokenOverride?: string;
      filter?: string;
      interactive?: boolean;
    }) => {
      const filterToUse = options?.filter ?? driveSearchFilter;
      const interactive = options?.interactive ?? false;
      setIsScanningDrive(true);
      setDriveError(null);
      setDriveNotice(null);
      try {
        const files = options?.tokenOverride
          ? await listMixamoDriveFbxFiles(options.tokenOverride, filterToUse)
          : await executeWithValidDriveToken(interactive, (validToken) =>
              listMixamoDriveFbxFiles(validToken, filterToUse)
            );

        setDriveFiles(files);

        const matched = autoMatchMixamoSlots(files);
        const mergedSlots: Partial<Record<CharacterAnimState, string>> = {
          ...getDriveSessionCache().selectedSlotIds,
        };
        for (let i = 0; i < CHARACTER_ANIM_STATES.length; i++) {
          const st = CHARACTER_ANIM_STATES[i];
          if (matched[st]) {
            mergedSlots[st] = matched[st]!.id;
          }
        }
        setSelectedSlotIds(mergedSlots);

        const foundCount = Object.keys(matched).length;
        const noticeText =
          files.length === 0
            ? 'Nenhum arquivo .fbx foi encontrado no seu Google Drive com esse filtro.'
            : `${files.length} arquivo(s) .fbx encontrado(s) no Google Drive (${foundCount}/7 correspondências automáticas).`;

        setDriveNotice(noticeText);
        updateDriveSessionCache({
          hasScanned: true,
          searchFilter: filterToUse,
          driveFiles: files,
          selectedSlotIds: mergedSlots,
          notice: noticeText,
        });
      } catch (err) {
        if (err instanceof DriveAuthExpiredError) {
          clearCachedDriveToken();
          setNeedsAuth(true);
          setNeedsRenewal(hasActiveFirebaseSession());
        } else if (err instanceof DriveScopeInsufficientError) {
          clearCachedDriveToken();
          setNeedsAuth(true);
          setNeedsRenewal(hasActiveFirebaseSession());
          setForceConsentRequired(true);
        } else if (err instanceof DrivePermissionError) {
          // 403 unrelated to token expiration (e.g. API disabled / rate limit): keep session state
        }
        setDriveError(
          err instanceof Error
            ? err.message
            : 'Falha ao buscar arquivos no Google Drive.'
        );
      } finally {
        setIsScanningDrive(false);
      }
    },
    [driveSearchFilter, executeWithValidDriveToken]
  );

  useEffect(() => {
    const unsubscribe = initDriveAuth(
      (user, token) => {
        setNeedsAuth(false);
        setNeedsRenewal(false);
        setForceConsentRequired(false);
        setDriveError(null);
        setDriveUserEmail(
          user.email ?? user.displayName ?? 'Conta Google conectada'
        );
        const cached = getDriveSessionCache();
        if (!cached.hasScanned) {
          void scanDriveForFbx({
            tokenOverride: token,
            filter: cached.searchFilter,
            interactive: false,
          });
        }
      },
      () => {
        setNeedsAuth(true);
        setNeedsRenewal(false);
        setForceConsentRequired(false);
        setDriveUserEmail(null);
      },
      (user) => {
        setNeedsAuth(true);
        setNeedsRenewal(true);
        setDriveUserEmail(user.email ?? user.displayName ?? null);
      }
    );
    return unsubscribe;
  }, [scanDriveForFbx]);

  const handleGoogleSignIn = async (forceConsent = true) => {
    setIsLoggingIn(true);
    setDriveError(null);
    setDriveNotice(null);
    try {
      const result = await signInWithGoogleDrive({ forceConsent });
      setNeedsAuth(false);
      setNeedsRenewal(false);
      setForceConsentRequired(false);
      setDriveUserEmail(
        result.user.email ?? result.user.displayName ?? 'Conta Google conectada'
      );
      await scanDriveForFbx({
        tokenOverride: result.accessToken,
        filter: driveSearchFilter,
        interactive: true,
      });
    } catch (err) {
      if (err instanceof DriveScopeInsufficientError) {
        setForceConsentRequired(true);
      }
      setNeedsAuth(true);
      setNeedsRenewal(hasActiveFirebaseSession());
      setDriveError(
        err instanceof Error
          ? err.message
          : 'Não foi possível concluir a autenticação com o Google Drive.'
      );
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleRenewDriveSession = async (forceConsent = true) => {
    setIsLoggingIn(true);
    setDriveError(null);
    setDriveNotice(null);
    try {
      const result = await renewDriveAccessToken({ forceConsent });
      setNeedsAuth(false);
      setNeedsRenewal(false);
      setForceConsentRequired(false);
      setDriveUserEmail(
        result.user.email ?? result.user.displayName ?? 'Conta Google conectada'
      );
      const cached = getDriveSessionCache();
      if (!cached.hasScanned || cached.driveFiles.length === 0) {
        await scanDriveForFbx({
          tokenOverride: result.accessToken,
          filter: driveSearchFilter,
          interactive: true,
        });
      } else {
        setDriveNotice(
          'Autorização do Google Drive renovada. Arquivos anteriores preservados.'
        );
      }
    } catch (err) {
      if (err instanceof DriveScopeInsufficientError) {
        setForceConsentRequired(true);
      }
      setNeedsAuth(true);
      setNeedsRenewal(hasActiveFirebaseSession());
      setDriveError(
        err instanceof Error
          ? err.message
          : 'Não foi possível renovar o acesso ao Google Drive.'
      );
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleDriveLogout = async () => {
    await logoutGoogleDrive();
    downloadedBuffersRef.current = { idle: null, anims: {} };
    setNeedsAuth(true);
    setNeedsRenewal(false);
    setForceConsentRequired(false);
    setDriveUserEmail(null);
    setDriveFiles([]);
    setSelectedSlotIds({});
    setDriveSearchFilter('');
    setAppliedToMatch(false);
    setDriveNotice(null);
    setDriveError(null);
  };

  const handleDownloadAndValidateFromDrive = async () => {
    const idleId = selectedSlotIds.IDLE;
    if (!idleId) {
      setDriveError(
        'Selecione o arquivo IDLE.fbx (With Skin) na lista do Google Drive antes de baixar.'
      );
      return;
    }

    setIsDownloadingDrive(true);
    setDriveError(null);
    setDriveNotice(null);
    setAppliedToMatch(false);

    try {
      const { idleBuffer, animBuffers } = await executeWithValidDriveToken(
        true,
        async (validToken) => {
          // Verify token availability & read scope before starting binary downloads
          await verifyDriveTokenAccess(validToken);

          const idleBuf = await downloadDriveFileArrayBuffer(validToken, idleId);
          const animBufs: Partial<Record<CharacterAnimState, ArrayBuffer>> = {};

          const secondaryStates = CHARACTER_ANIM_STATES.filter((s) => s !== 'IDLE');
          await Promise.all(
            secondaryStates.map(async (state) => {
              const fileId = selectedSlotIds[state];
              if (!fileId) return;
              animBufs[state] = await downloadDriveFileArrayBuffer(validToken, fileId);
            })
          );

          return { idleBuffer: idleBuf, animBuffers: animBufs };
        }
      );

      downloadedBuffersRef.current = {
        idle: idleBuffer,
        anims: animBuffers,
      };

      const idleMeta = driveFiles.find((f) => f.id === idleId);
      const sourceLabel = `Google Drive: ${idleMeta?.name ?? 'IDLE.fbx'}`;
      const slotFileNames: Partial<Record<CharacterAnimState, string>> = {
        IDLE: idleMeta?.name ?? 'IDLE.fbx',
      };
      for (let i = 0; i < CHARACTER_ANIM_STATES.length; i++) {
        const st = CHARACTER_ANIM_STATES[i];
        if (st === 'IDLE') continue;
        const fid = selectedSlotIds[st];
        if (!fid) continue;
        const meta = driveFiles.find((f) => f.id === fid);
        slotFileNames[st] = meta?.name ?? `${st}.fbx`;
      }

      const resultReport = await rendererRef.current?.loadFullMixamoBuffers(
        idleBuffer,
        animBuffers,
        sourceLabel,
        slotFileNames
      );

      const readyForMatch = Boolean(resultReport?.validForMainCharacter);
      updateDriveSessionCache({
        downloadedIdleBuffer: idleBuffer,
        downloadedAnimBuffers: animBuffers,
        downloadedIdleName: sourceLabel,
        downloadedSlotNames: slotFileNames,
        appliedToMatch: readyForMatch,
      });

      if (readyForMatch && resultReport) {
        setAppliedToMatch(true);
        const noticeText = `Carregamento confirmado: ${resultReport.importedStates.length}/7 estado(s) validados no esqueleto (será aplicado ao jogo ao fechar ou clicando em ATIVAR).`;
        setDriveNotice(noticeText);
        updateDriveSessionCache({ notice: noticeText, appliedToMatch: true });
      } else if (resultReport) {
        setAppliedToMatch(false);
        setDriveError(resultReport.message);
      }
    } catch (err) {
      if (err instanceof DriveAuthExpiredError) {
        clearCachedDriveToken();
        setNeedsAuth(true);
        setNeedsRenewal(hasActiveFirebaseSession());
      } else if (err instanceof DriveScopeInsufficientError) {
        clearCachedDriveToken();
        setNeedsAuth(true);
        setNeedsRenewal(hasActiveFirebaseSession());
        setForceConsentRequired(true);
      }
      setDriveError(
        err instanceof Error
          ? err.message
          : 'Erro ao baixar arquivos 3D do Google Drive.'
      );
    } finally {
      setIsDownloadingDrive(false);
    }
  };

  const syncBuffersToGame = async (
    idleBuffer: ArrayBuffer,
    animBuffers: Partial<Record<CharacterAnimState, ArrayBuffer>>,
    idleFileName?: string
  ): Promise<boolean> => {
    if (!onApplyToGame) return false;
    setIsApplyingToGame(true);
    try {
      const ok = await onApplyToGame(idleBuffer, animBuffers, idleFileName);
      const mounted = ok !== false;
      setAppliedToMatch(mounted);
      updateDriveSessionCache({ appliedToMatch: mounted });
      return mounted;
    } finally {
      setIsApplyingToGame(false);
    }
  };

  const handleApplyToGame = () => {
    const { idle, anims } = downloadedBuffersRef.current;
    if (!idle || !report.validForMainCharacter || !onApplyToGame) return;
    const idleName = getDriveSessionCache().downloadedSlotNames?.IDLE ?? undefined;
    void syncBuffersToGame(idle, anims, idleName);
  };

  const handleSwitchToFallback = () => {
    onFallbackToProvisional?.();
    setAppliedToMatch(false);
    updateDriveSessionCache({ appliedToMatch: false });
  };

  const handleDownloadSavedSet = () => {
    const { idle, anims } = downloadedBuffersRef.current;
    if (!idle) return;
    saveArrayBufferAsFile(idle, 'IDLE.fbx');
    for (let i = 0; i < CHARACTER_ANIM_STATES.length; i++) {
      const state = CHARACTER_ANIM_STATES[i];
      if (state === 'IDLE') continue;
      const buf = anims[state];
      if (buf) {
        saveArrayBufferAsFile(buf, `${state}.fbx`);
      }
    }
  };

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    lastDragPosRef.current = { x: e.clientX, y: e.clientY };
    rendererRef.current?.setDragging(true);
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!lastDragPosRef.current) return;
    const dx = e.clientX - lastDragPosRef.current.x;
    const dy = e.clientY - lastDragPosRef.current.y;
    lastDragPosRef.current = { x: e.clientX, y: e.clientY };
    rendererRef.current?.rotateByDelta(dx, dy);
  };

  const handlePointerUp = () => {
    lastDragPosRef.current = null;
    rendererRef.current?.setDragging(false);
  };

  const handleWheel = (e: WheelEvent<HTMLDivElement>) => {
    rendererRef.current?.adjustZoom(e.deltaY);
  };

  const handleToggleSkeleton = () => {
    const next = !showSkeleton;
    setShowSkeleton(next);
    rendererRef.current?.setShowSkeletonHelper(next);
  };

  const handleTogglePause = () => {
    const next = !paused;
    setPaused(next);
    rendererRef.current?.setAnimationPaused(next);
  };

  const handlePlayState = (state: CharacterAnimState) => {
    const ok = rendererRef.current?.playPreviewState(state);
    if (ok) {
      setPaused(false);
      setActiveState(state);
    }
  };

  const handleRecheckProjectFile = () => {
    void rendererRef.current?.loadFromConfiguredIdlePath();
  };

  const handleLocalFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;

    const mainFile =
      files.find((f) => /\.(fbx|glb|gltf)$/i.test(f.name)) ?? files[0];
    const companionFileUrls = new Map<string, string>();

    try {
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        if (f !== mainFile) {
          companionFileUrls.set(f.name.toLowerCase(), URL.createObjectURL(f));
        }
      }

      const buffer = await mainFile.arrayBuffer();
      const prevAnims = { ...downloadedBuffersRef.current.anims };
      const prevNames = { ...getDriveSessionCache().downloadedSlotNames };
      const nextNames: Partial<Record<CharacterAnimState, string>> = {
        ...prevNames,
        IDLE: mainFile.name,
      };
      downloadedBuffersRef.current = { idle: buffer, anims: prevAnims };
      setDriveError(null);

      const resultReport = await rendererRef.current?.loadFromLocalFileBuffer(
        buffer,
        mainFile.name,
        prevAnims,
        nextNames,
        companionFileUrls
      );

      const readyForMatch = Boolean(resultReport?.validForMainCharacter);
      setAppliedToMatch(readyForMatch);
      updateDriveSessionCache({
        downloadedIdleBuffer: buffer,
        downloadedAnimBuffers: prevAnims,
        downloadedIdleName: mainFile.name,
        downloadedSlotNames: nextNames,
        appliedToMatch: readyForMatch,
      });
    } catch (err) {
      setAppliedToMatch(false);
      setDriveError(
        err instanceof Error
          ? err.message
          : 'Falha ao ler arquivo 3D local selecionado.'
      );
    } finally {
      companionFileUrls.forEach((url) => URL.revokeObjectURL(url));
      e.target.value = '';
    }
  };

  const handleExternalAnimFileChange = async (
    state: 'WALK' | 'RUN',
    e: ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buffer = await file.arrayBuffer();
      const nextAnims: Partial<Record<CharacterAnimState, ArrayBuffer>> = {
        ...downloadedBuffersRef.current.anims,
        [state]: buffer,
      };
      const nextNames: Partial<Record<CharacterAnimState, string>> = {
        ...getDriveSessionCache().downloadedSlotNames,
        [state]: file.name,
      };
      downloadedBuffersRef.current.anims = nextAnims;
      const resultReport = await rendererRef.current?.attachExternalAnimationBuffer(
        state,
        buffer,
        file.name
      );
      const readyForMatch = Boolean(resultReport?.validForMainCharacter);
      setAppliedToMatch(readyForMatch);
      updateDriveSessionCache({
        downloadedAnimBuffers: nextAnims,
        downloadedSlotNames: nextNames,
        appliedToMatch: readyForMatch,
      });
    } finally {
      e.target.value = '';
    }
  };

  const hasDownloadedBuffers = Boolean(downloadedBuffersRef.current.idle);

  return (
    <div className="fixed inset-0 z-40 flex flex-col justify-between bg-[#070b12]/96 p-4 sm:p-6 overflow-y-auto">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/10 pb-3">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-amber-500/40 bg-amber-500/15 text-amber-400">
            <UserCheck className="h-4 w-4" />
          </div>
          <div>
            <h2 className="font-display text-lg font-bold tracking-wider text-white sm:text-xl">
              MIXAMO 3D · GOOGLE DRIVE & VALIDAÇÃO FBX
            </h2>
            <p className="text-xs text-slate-400">
              Conecte o Google Drive para localizar e validar IDLE.fbx (With Skin) + animações Without Skin
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-200 transition-colors hover:bg-slate-800 hover:text-white"
        >
          <X className="h-4 w-4" />
          FECHAR
        </button>
      </div>

      {/* Main Content */}
      <div className="my-4 grid flex-1 gap-4 lg:grid-cols-[1.25fr_1fr] items-stretch">
        {/* Left: 3D Preview Viewport */}
        <div className="relative min-h-[300px] overflow-hidden rounded-xl border border-slate-700/75 bg-[#090e17]">
          <div
            ref={viewportRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onWheel={handleWheel}
            className="h-full w-full cursor-grab active:cursor-grabbing touch-none"
            aria-label="Pré-visualização 3D do personagem Mixamo"
          />

          <div className="pointer-events-none absolute top-3 left-3 flex flex-wrap items-center gap-2">
            <span className="rounded bg-black/75 px-2.5 py-1 font-display text-xs font-bold tracking-wider text-amber-400">
              AMBIENTE DE TESTE · FORA DA PARTIDA
            </span>
            {report.validForMainCharacter && (
              <span className="rounded bg-emerald-950/90 border border-emerald-500/40 px-2.5 py-1 font-mono-hud text-[11px] text-emerald-300">
                {report.importedStates.length}/7 ANIMAÇÕES ATIVAS
              </span>
            )}
          </div>

          {report.status === 'missing' && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
              <div className="max-w-md rounded-xl border border-amber-500/35 bg-[#0c121d]/92 p-4 text-center">
                <AlertTriangle className="mx-auto h-7 w-7 text-amber-400" />
                <p className="mt-2 font-display text-sm font-bold tracking-wider text-white">
                  AGUARDANDO ARQUIVOS 3D (FBX / GLB / GLTF)
                </p>
                <p className="mt-1 text-xs text-slate-300">
                  Faça login com o Google ao lado para buscar seus arquivos no{' '}
                  <strong className="text-amber-300">Google Drive</strong> ou envie um arquivo `.fbx`, `.glb` ou `.gltf` local.
                </p>
              </div>
            </div>
          )}

          {report.status === 'error' && (
            <div className="absolute inset-0 flex items-center justify-center bg-[#090e17]/88 p-6">
              <div className="max-w-md rounded-xl border border-rose-500/50 bg-[#120d16]/95 p-5 text-center shadow-xl">
                <XCircle className="mx-auto h-8 w-8 text-rose-400" />
                <p className="mt-2 font-display text-sm font-bold tracking-wider text-rose-200">
                  MODELO 3D INCOMPATÍVEL OU FALHA NO CARREGAMENTO
                </p>
                <p className="mt-2 text-xs leading-relaxed text-slate-200">
                  {report.message}
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="rounded-lg bg-amber-500 px-3 py-1.5 font-display text-xs font-bold text-slate-950 hover:bg-amber-400"
                  >
                    SELECIONAR OUTRO ARQUIVO
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-lg border border-slate-600 bg-slate-900 px-3 py-1.5 font-display text-xs font-semibold text-slate-200 hover:bg-slate-800"
                  >
                    VOLTAR AO JOGO
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* State Switcher Bar inside viewport when animations are loaded */}
          {report.importedStates.length > 0 && (
            <div className="absolute left-3 bottom-3 flex max-w-[65%] flex-wrap gap-1.5">
              {CHARACTER_ANIM_STATES.map((st) => {
                const imported = report.importedStates.includes(st);
                const isActive = activeState === st;
                return (
                  <button
                    key={st}
                    type="button"
                    disabled={!imported}
                    onClick={() => handlePlayState(st)}
                    className={`rounded px-2.5 py-1 font-display text-[11px] font-bold tracking-wider transition-colors ${
                      isActive
                        ? 'bg-amber-500 text-slate-950'
                        : imported
                          ? 'border border-slate-600 bg-slate-900/90 text-slate-100 hover:border-amber-400'
                          : 'border border-slate-800 bg-slate-950/70 text-slate-600 cursor-not-allowed'
                    }`}
                  >
                    {st}
                  </button>
                );
              })}
            </div>
          )}

          {/* Viewport Controls */}
          <div className="absolute right-3 bottom-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleTogglePause}
              disabled={!report.hasAnimation}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 font-display text-xs font-bold tracking-wider text-slate-950 transition-colors hover:bg-amber-400 disabled:opacity-45"
            >
              {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
              {paused ? 'RETOMAR' : 'PAUSAR'}
            </button>

            <button
              type="button"
              onClick={handleToggleSkeleton}
              disabled={!report.hasSkeleton}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-display text-xs font-semibold tracking-wider transition-colors disabled:opacity-45 ${
                showSkeleton
                  ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                  : 'border-slate-600 bg-slate-900/90 text-slate-200 hover:border-amber-400'
              }`}
            >
              <Bone className="h-3.5 w-3.5 text-cyan-400" />
              ESQUELETO
            </button>

            <button
              type="button"
              onClick={() => rendererRef.current?.resumeAutoRotate()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/90 px-2.5 py-1.5 text-xs text-slate-300 hover:text-white"
              title="Retomar rotação automática"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Right: Google Drive Importer & Validation Diagnostics */}
        <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-800 bg-[#0d131d] p-4 sm:p-5 overflow-y-auto max-h-[75vh]">
          <div className="space-y-3">
            {/* Google Drive Connection Box */}
            <div className="rounded-lg border border-slate-700/80 bg-slate-900/80 p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="font-display text-xs font-bold tracking-wider text-cyan-300">
                  GOOGLE DRIVE · ARQUIVOS MIXAMO (.FBX)
                </p>
                {(!needsAuth || driveUserEmail) && (
                  <button
                    type="button"
                    onClick={() => void handleDriveLogout()}
                    className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-white"
                  >
                    <LogOut className="h-3 w-3" />
                    Sair
                  </button>
                )}
              </div>

              {needsAuth ? (
                <div className="mt-2.5 space-y-2">
                  {needsRenewal ? (
                    <>
                      <p className="text-[11px] text-slate-300">
                        Conta <strong className="text-white">{driveUserEmail ?? 'Google'}</strong> conectada, mas o token temporário do Google Drive precisa ser autorizado/renovado em memória.
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={isLoggingIn}
                          onClick={() => void handleRenewDriveSession(true)}
                          className="inline-flex min-h-[40px] items-center gap-2 rounded-md bg-cyan-500 px-4 py-2 font-display text-xs font-bold tracking-wider text-slate-950 shadow-sm transition-colors hover:bg-cyan-400 disabled:opacity-60"
                        >
                          <RefreshCw className="h-4 w-4" />
                          {isLoggingIn
                            ? 'AUTORIZANDO...'
                            : forceConsentRequired
                              ? 'CONCEDER PERMISSÃO DO DRIVE'
                              : 'RENOVAR ACESSO AO DRIVE'}
                        </button>
                        <button
                          type="button"
                          disabled={isLoggingIn}
                          onClick={() => void handleGoogleSignIn(true)}
                          className="inline-flex min-h-[40px] items-center gap-2 rounded-md border border-slate-600 bg-slate-800 px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-slate-400 hover:text-white disabled:opacity-60"
                        >
                          Trocar conta Google
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <p className="text-[11px] text-slate-300">
                        Entre com sua conta Google e marque a permissão de leitura do Google Drive para listar e baixar os arquivos FBX reais.
                      </p>
                      <button
                        type="button"
                        disabled={isLoggingIn}
                        onClick={() => void handleGoogleSignIn(true)}
                        className="gsi-material-button inline-flex min-h-[40px] items-center gap-3 rounded-md border border-[#747775] bg-white px-4 py-2 text-sm font-medium text-[#1f1f1f] shadow-sm transition-colors hover:bg-slate-100 disabled:opacity-60"
                      >
                        <span className="gsi-material-button-icon h-5 w-5 shrink-0">
                          <svg
                            version="1.1"
                            xmlns="http://www.w3.org/2000/svg"
                            viewBox="0 0 48 48"
                            style={{ display: 'block' }}
                          >
                            <path
                              fill="#EA4335"
                              d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                            />
                            <path
                              fill="#4285F4"
                              d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                            />
                            <path
                              fill="#FBBC05"
                              d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                            />
                            <path
                              fill="#34A853"
                              d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                            />
                            <path fill="none" d="M0 0h48v48H0z" />
                          </svg>
                        </span>
                        <span className="gsi-material-button-contents">
                          {isLoggingIn ? 'Conectando...' : 'Sign in with Google'}
                        </span>
                      </button>
                    </>
                  )}
                </div>
              ) : (
                <div className="mt-2 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300">
                    <span className="truncate">
                      Conectado: <strong className="text-white">{driveUserEmail}</strong>
                    </span>
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={driveSearchFilter}
                      onChange={(e) => {
                        const val = e.target.value;
                        setDriveSearchFilter(val);
                        updateDriveSessionCache({ searchFilter: val });
                      }}
                      placeholder="Filtrar nome (opcional)"
                      className="flex-1 rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={isScanningDrive}
                      onClick={() =>
                        void scanDriveForFbx({
                          filter: driveSearchFilter,
                          interactive: true,
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-md border border-cyan-500/40 bg-cyan-500/15 px-3 py-1.5 font-display text-[11px] font-bold tracking-wider text-cyan-200 hover:bg-cyan-500/25 disabled:opacity-50"
                    >
                      <Search className="h-3.5 w-3.5" />
                      {isScanningDrive ? 'BUSCANDO...' : 'BUSCAR FBX'}
                    </button>
                  </div>

                  {/* 7 State File Slots mapped from real Drive results */}
                  <div className="space-y-1.5">
                    {CHARACTER_ANIM_STATES.map((state) => {
                      const selectedId = selectedSlotIds[state] ?? '';
                      const compatReport = report.compatibilityReports[state];
                      return (
                        <div
                          key={state}
                          className="flex items-center justify-between gap-2 rounded border border-slate-800 bg-slate-950/70 px-2.5 py-1.5"
                        >
                          <div className="min-w-[82px]">
                            <span className="font-display text-[11px] font-bold text-slate-200">
                              {state}.fbx
                            </span>
                            <p className="text-[10px] text-slate-500">
                              {state === 'IDLE' ? 'With Skin' : 'Without Skin'}
                            </p>
                          </div>

                          <select
                            value={selectedId}
                            onChange={(e) => {
                              const nextVal = e.target.value || undefined;
                              setSelectedSlotIds((prev) => {
                                const next = {
                                  ...prev,
                                  [state]: nextVal,
                                };
                                updateDriveSessionCache({ selectedSlotIds: next });
                                return next;
                              });
                            }}
                            className="flex-1 min-w-0 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-200 focus:border-amber-400 focus:outline-none"
                          >
                            <option value="">-- Não selecionado ({driveFiles.length} FBX) --</option>
                            {driveFiles.map((f) => (
                              <option key={f.id} value={f.id}>
                                {f.name} ({Math.max(1, Math.round(f.sizeBytes / 1024))} KB)
                              </option>
                            ))}
                          </select>

                          {compatReport && (
                            <span
                              title={compatReport.reason}
                              className={`text-[10px] font-mono-hud shrink-0 ${
                                compatReport.compatible ? 'text-emerald-400' : 'text-rose-400'
                              }`}
                            >
                              {compatReport.compatible ? 'OK' : 'INCOMP.'}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={isDownloadingDrive || !selectedSlotIds.IDLE}
                      onClick={() => void handleDownloadAndValidateFromDrive()}
                      className="inline-flex flex-1 min-h-[38px] items-center justify-center gap-2 rounded-lg bg-cyan-500 px-3 py-2 font-display text-xs font-bold tracking-wider text-slate-950 transition-colors hover:bg-cyan-400 disabled:opacity-45"
                    >
                      <CloudDownload className="h-4 w-4" />
                      {isDownloadingDrive
                        ? 'BAIXANDO DO DRIVE...'
                        : 'BAIXAR & VALIDAR DO DRIVE'}
                    </button>

                    {hasDownloadedBuffers && (
                      <button
                        type="button"
                        onClick={handleDownloadSavedSet}
                        title="Salvar arquivos baixados com os nomes exatos para public/assets/characters/mixamo/"
                        className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 font-display text-xs font-semibold tracking-wider text-slate-200 hover:border-amber-400"
                      >
                        <Download className="h-3.5 w-3.5 text-amber-400" />
                        SALVAR FBX
                      </button>
                    )}
                  </div>
                </div>
              )}

              {driveNotice && (
                <p className="mt-2 text-[11px] text-emerald-300">{driveNotice}</p>
              )}
              {driveError && (
                <p className="mt-2 break-words rounded border border-rose-500/30 bg-rose-950/35 px-2.5 py-2 text-[11px] leading-relaxed text-rose-300">
                  {driveError}
                </p>
              )}
            </div>

            {/* Locomotion Validation & Smooth Transition Controls: IDLE / WALK / RUN */}
            <div className="rounded-lg border border-amber-500/35 bg-slate-900/85 p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-display text-xs font-bold tracking-wider text-amber-400">
                  ANIMAÇÕES DE LOCOMOÇÃO · IDLE / WALK / RUN
                </p>
                <div className="flex items-center gap-1 text-[10px] text-slate-400">
                  <span>CrossFade:</span>
                  {[0.15, 0.22, 0.35].map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => rendererRef.current?.setFadeDuration(sec)}
                      className={`rounded px-1.5 py-0.5 font-mono-hud transition-colors ${
                        Math.abs(report.fadeDurationSec - sec) < 0.02
                          ? 'bg-amber-500 text-slate-950 font-bold'
                          : 'bg-slate-800 text-slate-300 hover:text-white'
                      }`}
                    >
                      {sec.toFixed(2)}s
                    </button>
                  ))}
                </div>
              </div>

              {/* Quick Switcher Buttons: IDLE · WALK · RUN */}
              <div className="grid grid-cols-3 gap-2">
                {LOCOMOTION_PREVIEW_STATES.map((st) => {
                  const slot = report.locomotionSlots[st];
                  const isAvailable =
                    slot.status === 'loaded' && report.importedStates.includes(st);
                  const isActive = activeState === st && report.validForMainCharacter;
                  return (
                    <button
                      key={st}
                      type="button"
                      disabled={!isAvailable}
                      onClick={() => handlePlayState(st)}
                      className={`flex flex-col items-center justify-center rounded-lg border px-2 py-2 font-display text-xs font-bold tracking-wider transition-all ${
                        isActive
                          ? 'border-amber-400 bg-amber-500 text-slate-950 shadow-sm'
                          : isAvailable
                            ? 'border-slate-600 bg-slate-950 text-slate-100 hover:border-amber-400 hover:bg-slate-800'
                            : 'border-slate-800 bg-slate-950/50 text-slate-500 cursor-not-allowed'
                      }`}
                    >
                      <span>{st}</span>
                      <span
                        className={`mt-0.5 font-mono-hud text-[9px] font-normal ${
                          isActive
                            ? 'text-slate-900'
                            : slot.status === 'loaded'
                              ? 'text-emerald-400'
                              : slot.status === 'incompatible' || slot.status === 'error'
                                ? 'text-rose-400'
                                : 'text-slate-500'
                        }`}
                      >
                        {slot.status === 'loaded'
                          ? `${slot.durationSec.toFixed(2)}s`
                          : slot.status === 'incompatible'
                            ? 'INCOMPATÍVEL'
                            : slot.status === 'error'
                              ? 'ERRO'
                              : 'AUSENTE'}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Per-file compatibility & import controls */}
              <div className="space-y-1.5">
                {LOCOMOTION_PREVIEW_STATES.map((st) => {
                  const slot = report.locomotionSlots[st];
                  const isOk = slot.status === 'loaded';
                  const isBad = slot.status === 'incompatible' || slot.status === 'error';
                  const inputRef =
                    st === 'IDLE'
                      ? fileInputRef
                      : st === 'WALK'
                        ? walkFileInputRef
                        : runFileInputRef;
                  const disabledExternal = st !== 'IDLE' && !report.validForMainCharacter;

                  return (
                    <div
                      key={st}
                      className={`rounded-md border px-2.5 py-2 ${
                        isOk
                          ? 'border-emerald-500/30 bg-emerald-950/20'
                          : isBad
                            ? 'border-rose-500/40 bg-rose-950/25'
                            : 'border-slate-800 bg-slate-950/70'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          {isOk ? (
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                          ) : isBad ? (
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                          ) : (
                            <XCircle className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                          )}
                          <span className="font-display text-[11px] font-bold text-slate-100">
                            {st}.fbx
                          </span>
                          <span className="text-[10px] text-slate-400 truncate">
                            {slot.fileName
                              ? slot.fileName
                              : st === 'IDLE'
                                ? 'With Skin (modelo principal)'
                                : 'Without Skin (animação)'}
                          </span>
                        </div>

                        <button
                          type="button"
                          disabled={disabledExternal}
                          onClick={() => inputRef.current?.click()}
                          title={
                            disabledExternal
                              ? 'Carregue IDLE.fbx primeiro'
                              : `Selecionar ${st}.fbx do dispositivo`
                          }
                          className="inline-flex shrink-0 items-center gap-1 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[10px] font-semibold text-slate-200 hover:border-amber-400 disabled:opacity-40"
                        >
                          <FileUp className="h-3 w-3 text-amber-400" />
                          {isOk ? 'Trocar' : `Importar ${st}`}
                        </button>
                      </div>
                      <p
                        className={`mt-1 text-[10px] leading-snug ${
                          isOk
                            ? 'text-emerald-300'
                            : isBad
                              ? 'text-rose-300'
                              : 'text-slate-400'
                        }`}
                      >
                        {slot.message}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Validation Checklist */}
            <div>
              <p className="font-display text-xs font-bold tracking-wider text-amber-400">
                DIAGNÓSTICO DE VALIDAÇÃO 3D
              </p>
              <p className="mt-1 text-xs leading-relaxed text-slate-300">{report.message}</p>
            </div>

            <div className="space-y-1.5">
              <StatusRow
                label="1. Arquivo principal (IDLE.fbx)"
                ok={report.fileFound}
                detail={report.fileFound ? 'CARREGADO' : 'AGUARDANDO'}
              />
              <StatusRow
                label="2. Malha 3D (Skin)"
                ok={report.hasMesh}
                detail={
                  report.hasMesh
                    ? `${report.meshCount} malha(s) · ${report.skinnedMeshCount} skinned`
                    : '0 malhas'
                }
              />
              <StatusRow
                label="3. Esqueleto (Skeleton)"
                ok={report.hasSkeleton}
                detail={
                  report.hasSkeleton
                    ? `${report.boneCount} ossos${report.isHumanoidRig ? ' · Humanoide' : ''}`
                    : '0 ossos'
                }
              />
              <StatusRow
                label="4. Animações no mesmo esqueleto"
                ok={report.hasAnimation && report.animationCompatible}
                detail={`${report.importedStates.length}/7 estados`}
              />
            </div>

            {report.warnings.length > 0 && (
              <div className="rounded-lg border border-amber-500/35 bg-amber-950/25 px-3 py-2 text-[11px] text-amber-200 space-y-1">
                <p className="font-display text-[10px] font-bold tracking-wider text-amber-300">
                  AVISOS DE COMPATIBILIDADE / TEXTURAS ({report.sourceFormat?.toUpperCase() ?? '3D'})
                </p>
                {report.warnings.map((w, idx) => (
                  <p key={idx} className="leading-snug">
                    • {w}
                  </p>
                ))}
              </div>
            )}

            {report.rootBoneName && (
              <div className="rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2 text-[11px] text-slate-400">
                Osso raiz: <code className="text-slate-200">{report.rootBoneName}</code>
                {' · '}Pasta alvo:{' '}
                <code className="text-amber-300">
                  {MIXAMO_DEFAULT_FOLDER_LAYOUT.publicBaseDir}
                </code>
              </div>
            )}
          </div>

          <div className="space-y-2 border-t border-slate-800 pt-3">
            <div className="flex flex-wrap gap-2">
              {onApplyToGame && (
                <button
                  type="button"
                  disabled={!report.validForMainCharacter || !hasDownloadedBuffers || isApplyingToGame}
                  onClick={handleApplyToGame}
                  className="inline-flex flex-1 min-h-[38px] items-center justify-center gap-2 rounded-lg bg-amber-500 px-3 py-2 font-display text-xs font-bold tracking-wider text-slate-950 transition-colors hover:bg-amber-400 disabled:opacity-40"
                >
                  <UserCheck className="h-3.5 w-3.5" />
                  {isApplyingToGame
                    ? 'APLICANDO NA PARTIDA...'
                    : appliedToMatch
                      ? 'MIXAMO ATIVO NA PARTIDA'
                      : 'ATIVAR MIXAMO NA PARTIDA'}
                </button>
              )}

              {onFallbackToProvisional && appliedToMatch && (
                <button
                  type="button"
                  onClick={handleSwitchToFallback}
                  className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 font-display text-xs font-semibold tracking-wider text-slate-200 hover:border-rose-400 hover:text-rose-200"
                >
                  USAR FALLBACK
                </button>
              )}

              <button
                type="button"
                onClick={handleRecheckProjectFile}
                className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 font-display text-xs font-semibold tracking-wider text-slate-200 hover:border-amber-400"
              >
                <RefreshCw className="h-3.5 w-3.5 text-amber-400" />
                PASTA DO PROJETO
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 font-display text-xs font-semibold tracking-wider text-slate-200 hover:border-amber-400"
              >
                <FileUp className="h-3.5 w-3.5 text-amber-400" />
                LOCAL (FBX / GLB)
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept=".fbx,.glb,.gltf,.bin,image/*"
                multiple
                onChange={handleLocalFileChange}
                className="hidden"
              />
              <input
                ref={walkFileInputRef}
                type="file"
                accept=".fbx,.glb,.gltf"
                onChange={(e) => void handleExternalAnimFileChange('WALK', e)}
                className="hidden"
              />
              <input
                ref={runFileInputRef}
                type="file"
                accept=".fbx,.glb,.gltf"
                onChange={(e) => void handleExternalAnimFileChange('RUN', e)}
                className="hidden"
              />
            </div>

            <p className="text-[11px] text-slate-400">
              Operadores existentes, mapas, bots e armas permanecem preservados.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

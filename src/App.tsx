import { useCallback, useEffect, useRef, useState } from 'react';
import { EndOfDayModal } from './components/EndOfDayModal';
import { GameHud, type ToastItem } from './components/GameHud';
import { ManagementComputerModal } from './components/ManagementComputerModal';
import { MultiplayerModal } from './components/MultiplayerModal';
import { PauseModal } from './components/PauseModal';
import { PromoBoardModal } from './components/PromoBoardModal';
import { SettingsModal } from './components/SettingsModal';
import { TitleScreen } from './components/TitleScreen';
import {
  SupermarketEngine,
  type HoveredItemInspectorInfo,
  type InteractionPromptInfo,
  type LayoutPlacementInfo,
} from './engine/SupermarketEngine';
import { completeEndOfDayShift, setActivePromo } from './game/business';
import { createInitialShopSaveState } from './game/catalog';
import { startNextShiftObjectives } from './game/economy';
import {
  type LayoutHistory,
  type LayoutSnapshot,
  applyLayoutSnapshotToState,
  captureLayoutSnapshot,
  createLayoutHistory,
  pushLayoutHistory,
  redoLayoutHistory,
  undoLayoutHistory,
} from './game/placement';
import {
  loadGraphicsSettings,
  loadKeyBindings,
  loadShopStateLocal,
  saveGraphicsSettings,
  saveKeyBindings,
  saveShopStateLocal,
} from './game/storage';
import {
  DEFAULT_UI_THEME_ID,
  type UiThemeId,
  loadUiTheme,
  saveUiTheme,
} from './game/themes';
import { getNextWeather, normalizeWeather } from './game/weather';
import type {
  ActiveOverlay,
  BoxState,
  CheckoutSession,
  GamePhase,
  GraphicsSettings,
  KeyBindings,
  MultiplayerRoomState,
  ShopCustomizationState,
  ShopSaveState,
  StaffRoleLabel,
  WeatherType,
} from './game/types';
import { MultiplayerClient } from './network/multiplayerClient';

const INITIAL_LAYOUT_INFO: LayoutPlacementInfo = {
  active: false,
  mode: 'browse',
  catalogId: null,
  fixtureId: null,
  fixtureName: null,
  valid: true,
  reason: null,
  rotationDeg: 0,
  gridSnap: true,
  canPackHovered: false,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SupermarketEngine | null>(null);
  const mpClientRef = useRef<MultiplayerClient | null>(null);
  const layoutHistoryRef = useRef<LayoutHistory>(createLayoutHistory());

  const [existingSave, setExistingSave] = useState<ShopSaveState | null>(() => loadShopStateLocal());
  const [shopState, setShopState] = useState<ShopSaveState>(() =>
    existingSave ?? createInitialShopSaveState('VEXARO'),
  );
  const [shopNameInput, setShopNameInput] = useState<string>(() => shopState.shopName);
  const [graphics, setGraphics] = useState<GraphicsSettings>(() => loadGraphicsSettings());
  const [keyBindings, setKeyBindings] = useState<KeyBindings>(() => loadKeyBindings());
  const [uiTheme, setUiTheme] = useState<UiThemeId>(() => loadUiTheme());

  const [phase, setPhase] = useState<GamePhase>('title');
  const [overlay, setOverlay] = useState<ActiveOverlay>('none');
  const [endOfDayForced, setEndOfDayForced] = useState(false);
  const [prompt, setPrompt] = useState<InteractionPromptInfo | null>(null);
  const [hoveredItem, setHoveredItem] = useState<HoveredItemInspectorInfo | null>(null);
  const [heldBox, setHeldBox] = useState<BoxState | null>(null);
  const [checkoutSession, setCheckoutSession] = useState<CheckoutSession | null>(null);
  const [cctvActive, setCctvActive] = useState(false);
  const [weather, setWeather] = useState<WeatherType>(() => shopState.weather ?? 'clear');
  const [playerFloor, setPlayerFloor] = useState<number>(1);
  const [isMuted, setIsMuted] = useState(false);
  const [musicPlaying, setMusicPlaying] = useState(false);
  const [musicVolume, setMusicVolume] = useState(0.55);
  const [showObjectivesHud, setShowObjectivesHud] = useState(true);
  const [layoutInfo, setLayoutInfo] = useState<LayoutPlacementInfo>(INITIAL_LAYOUT_INFO);
  const [historyDepth, setHistoryDepth] = useState<{ undo: number; redo: number }>({ undo: 0, redo: 0 });
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [roomState, setRoomState] = useState<MultiplayerRoomState>({
    roomCode: '',
    isConnected: false,
    isHost: false,
    localPlayerId: '',
    localPlayerName: 'Owner',
    players: [],
    statusMessage: null,
  });

  const shopStateRef = useRef(shopState);
  shopStateRef.current = shopState;
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const overlayRef = useRef(overlay);
  overlayRef.current = overlay;
  const roomRef = useRef(roomState);
  roomRef.current = roomState;

  const toastSeqRef = useRef(1);
  const pushToast = useCallback((message: string, tone: 'info' | 'success' | 'warning' = 'info') => {
    const id = toastSeqRef.current++;
    setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  }, []);

  const syncHistoryDepth = useCallback(() => {
    setHistoryDepth({
      undo: layoutHistoryRef.current.past.length,
      redo: layoutHistoryRef.current.future.length,
    });
  }, []);

  const commitState = useCallback(
    (next: ShopSaveState, syncEngine = true) => {
      shopStateRef.current = next;
      setShopState(next);
      if (syncEngine) {
        engineRef.current?.syncState(next);
      }
      if (!roomRef.current.isConnected || roomRef.current.isHost) {
        saveShopStateLocal(next);
        setExistingSave(next);
      }
      if (roomRef.current.isConnected && roomRef.current.isHost) {
        mpClientRef.current?.broadcastHostState(next);
      }
    },
    [],
  );

  const handlePushLayoutHistory = useCallback(
    (prevSnapshot: LayoutSnapshot) => {
      layoutHistoryRef.current = pushLayoutHistory(layoutHistoryRef.current, prevSnapshot);
      syncHistoryDepth();
    },
    [syncHistoryDepth],
  );

  const handleUndoLayout = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const currentSnap = captureLayoutSnapshot(shopStateRef.current);
    const step = undoLayoutHistory(layoutHistoryRef.current, currentSnap);
    if (!step) {
      pushToast('Nothing to undo.', 'info');
      return;
    }
    engine.clearActiveGhostOnly();
    layoutHistoryRef.current = step.history;
    syncHistoryDepth();
    const nextState = applyLayoutSnapshotToState(shopStateRef.current, step.snapshot);
    commitState(nextState, true);
    engine.sound.playBoxHandle(true);
    pushToast('Undid last layout change.', 'info');
  }, [commitState, pushToast, syncHistoryDepth]);

  const handleRedoLayout = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const currentSnap = captureLayoutSnapshot(shopStateRef.current);
    const step = redoLayoutHistory(layoutHistoryRef.current, currentSnap);
    if (!step) {
      pushToast('Nothing to redo.', 'info');
      return;
    }
    engine.clearActiveGhostOnly();
    layoutHistoryRef.current = step.history;
    syncHistoryDepth();
    const nextState = applyLayoutSnapshotToState(shopStateRef.current, step.snapshot);
    commitState(nextState, true);
    engine.sound.playBoxHandle(false);
    pushToast('Redid layout change.', 'info');
  }, [commitState, pushToast, syncHistoryDepth]);

  // Sync document.body.dataset.state & engine playing/overlay flags
  useEffect(() => {
    document.body.dataset.state = phase;
    engineRef.current?.setPlaying(phase === 'playing');
  }, [phase]);

  useEffect(() => {
    document.documentElement.dataset.uiTheme = uiTheme;
  }, [uiTheme]);

  useEffect(() => {
    engineRef.current?.setOverlayOpen(overlay !== 'none');
  }, [overlay]);

  // Mount Three.js SupermarketEngine & MultiplayerClient ONCE
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const mp = new MultiplayerClient({
      onRoomUpdate: (r) => {
        setRoomState(r);
        engineRef.current?.syncRemotePlayers(r.players, r.localPlayerId);
      },
      onRemoteStateSync: (remoteState) => {
        shopStateRef.current = remoteState;
        setShopState(remoteState);
        engineRef.current?.syncState(remoteState);
      },
      onClientActionForHost: (_fromId, action) => {
        if (action.kind === 'state_patch' && action.state && typeof action.state === 'object') {
          const candidate = action.state as ShopSaveState;
          if (
            typeof candidate.moneyPaise === 'number' &&
            Number.isInteger(candidate.moneyPaise) &&
            candidate.moneyPaise >= 0 &&
            typeof candidate.level === 'number' &&
            candidate.level >= 1 &&
            Array.isArray(candidate.shelves) &&
            candidate.shelves.length >= 1
          ) {
            commitState(candidate, true);
          }
        }
      },
      onToast: (msg, tone) => pushToast(msg, tone),
    });
    mpClientRef.current = mp;

    const engine = new SupermarketEngine(
      mount,
      shopStateRef.current,
      graphics,
      keyBindings,
      {
        onStateSync: (next) => {
          shopStateRef.current = next;
          setShopState(next);
          if (!roomRef.current.isConnected || roomRef.current.isHost) {
            saveShopStateLocal(next);
            setExistingSave(next);
            mp.broadcastHostState(next);
          } else {
            mp.sendStaffAction({ kind: 'state_patch', state: next });
          }
        },
        onPromptChange: (p) => setPrompt(p),
        onHoveredItemChange: (info) => setHoveredItem(info),
        onOpenManagementPc: () => setOverlay('management_pc'),
        onOpenPromoBoard: () => setOverlay('promo_board'),
        onOpenCheckoutModal: (session) => {
          setCheckoutSession(session);
        },
        onCheckoutSessionUpdate: (session) => setCheckoutSession(session),
        onToast: (m, tone) => pushToast(m, tone),
        onPauseRequest: () => {
          setOverlay('pause');
          setPhase('paused');
        },
        onCctvChange: (active) => setCctvActive(active),
        onLocalTransform: (x, y, z, yaw, heldProductId) => {
          mp.broadcastTransform(x, y, z, yaw, heldProductId);
        },
        onHeldBoxChange: (b) => setHeldBox(b),
        onLayoutPlacementChange: (info) => setLayoutInfo(info),
        onPushLayoutHistory: (snap) => handlePushLayoutHistory(snap),
        onUndoLayoutRequest: () => handleUndoLayout(),
        onRedoLayoutRequest: () => handleRedoLayout(),
        onToggleObjectives: () => setShowObjectivesHud((prev) => !prev),
        onDayMinutesUpdate: (minutes) => {
          const next = { ...shopStateRef.current, dayMinutes: minutes };
          shopStateRef.current = next;
          setShopState(next);
        },
        onWeatherChange: (w) => {
          setWeather(w);
          const next = { ...shopStateRef.current, weather: w };
          shopStateRef.current = next;
          setShopState(next);
        },
        onPlayerFloorChange: (fl) => setPlayerFloor(fl),
        onEndOfDayReached: () => {
          setEndOfDayForced(true);
          setOverlay('end_of_day');
        },
      },
    );
    engineRef.current = engine;

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      setPhase('playing');
      document.body.dataset.state = 'playing';
      engine.setPlaying(true);
    }
    const weatherParam = params.get('weather');
    if (weatherParam) {
      const normalized = normalizeWeather(weatherParam);
      engine.setWeather(normalized);
      setWeather(normalized);
    }
    const timeParam = params.get('time');
    if (timeParam) {
      if (timeParam === 'night') engine.setDayMinutes(1220);
      else if (timeParam === 'evening' || timeParam === 'sunset') engine.setDayMinutes(1065);
      else if (timeParam === 'morning') engine.setDayMinutes(480);
      else {
        const parsed = Number(timeParam);
        if (Number.isFinite(parsed)) engine.setDayMinutes(parsed);
      }
    }
    const pxRaw = params.get('px');
    const pzRaw = params.get('pz');
    const pyRaw = params.get('py');
    const pyawRaw = params.get('pyaw');
    const ppitchRaw = params.get('ppitch');
    if (pxRaw !== null && pzRaw !== null) {
      const px = Number(pxRaw);
      const pz = Number(pzRaw);
      const py = pyRaw !== null ? Number(pyRaw) : undefined;
      const pyaw = pyawRaw !== null ? Number(pyawRaw) : 0;
      const ppitch = ppitchRaw !== null ? Number(ppitchRaw) : undefined;
      if (Number.isFinite(px) && Number.isFinite(pz)) {
        engine.setPlayerPose(
          px,
          pz,
          Number.isFinite(pyaw) ? pyaw : 0,
          py !== undefined && Number.isFinite(py) ? py : undefined,
          ppitch !== undefined && Number.isFinite(ppitch) ? ppitch : undefined,
        );
      }
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
      mp.disconnect();
      mpClientRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const closeOverlayToPlay = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setOverlay('none');
    setPhase('playing');
    document.body.dataset.state = 'playing';
    engineRef.current?.setPlaying(true);
    engineRef.current?.setOverlayOpen(false);
  }, []);

  const startGame = useCallback(
    (useSave: boolean) => {
      const cleanName = shopNameInput.trim() || 'VEXARO';
      let targetState: ShopSaveState;
      if (useSave && existingSave) {
        targetState = { ...existingSave, shopName: cleanName };
      } else {
        targetState = createInitialShopSaveState(cleanName);
      }
      layoutHistoryRef.current = createLayoutHistory();
      syncHistoryDepth();
      engineRef.current?.setLayoutMode(false);
      commitState(targetState, true);
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      setOverlay('none');
      setPhase('playing');
      document.body.dataset.state = 'playing';
      engineRef.current?.setPlaying(true);
      engineRef.current?.setOverlayOpen(false);
    },
    [commitState, existingSave, shopNameInput, syncHistoryDepth],
  );

  // Title Enter/Space start, overlay Escape/Tab toggles, & global HUD shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const activeTag = document.activeElement?.tagName ?? '';
      const isTyping = ['INPUT', 'TEXTAREA', 'SELECT'].includes(activeTag);
      if (overlayRef.current !== 'none') {
        if (e.code === 'Escape') {
          if (overlayRef.current === 'end_of_day' && endOfDayForced) return;
          e.preventDefault();
          if (overlayRef.current === 'settings' || overlayRef.current === 'multiplayer') {
            if (phaseRef.current === 'paused') {
              setOverlay('pause');
            } else if (phaseRef.current === 'playing') {
              closeOverlayToPlay();
            } else {
              setOverlay('none');
            }
          } else {
            closeOverlayToPlay();
          }
          return;
        }
      }
      if (e.code === 'Tab' && !isTyping) {
        if (overlayRef.current === 'management_pc') {
          e.preventDefault();
          closeOverlayToPlay();
          return;
        }
        if (phaseRef.current === 'playing' && overlayRef.current === 'none') {
          e.preventDefault();
          if (document.pointerLockElement) {
            try {
              document.exitPointerLock?.();
            } catch {
              // ignore
            }
          }
          setOverlay('management_pc');
          return;
        }
      }
      if (isTyping) {
        return;
      }
      if (phaseRef.current === 'title' && overlayRef.current === 'none') {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          startGame(Boolean(existingSave));
        }
        return;
      }
      if (e.code === 'KeyM' && phaseRef.current === 'playing' && overlayRef.current === 'none') {
        setIsMuted((prev) => {
          const next = !prev;
          engineRef.current?.sound.setMuted(next);
          return next;
        });
      } else if (e.code === 'KeyO' && phaseRef.current === 'playing' && overlayRef.current === 'none') {
        setShowObjectivesHud((prev) => !prev);
      } else if (e.code === 'F5' && phaseRef.current === 'playing') {
        e.preventDefault();
        saveShopStateLocal(shopStateRef.current);
        setExistingSave(shopStateRef.current);
        pushToast('Game saved safely.', 'success');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [closeOverlayToPlay, endOfDayForced, existingSave, pushToast, startGame]);

  const handleUpdateGraphics = (next: GraphicsSettings) => {
    setGraphics(next);
    saveGraphicsSettings(next);
    engineRef.current?.updateGraphicsSettings(next);
  };

  const handleUpdateKeys = (next: KeyBindings) => {
    setKeyBindings(next);
    saveKeyBindings(next);
    engineRef.current?.updateKeyBindings(next);
  };

  const handleUpdateUiTheme = (nextTheme: UiThemeId) => {
    setUiTheme(nextTheme);
    saveUiTheme(nextTheme);
  };
  void DEFAULT_UI_THEME_ID;

  const handleStartNextShiftObjectives = useCallback(() => {
    const res = startNextShiftObjectives(shopStateRef.current, Date.now());
    if (!res.ok) {
      pushToast(res.error, 'warning');
      return;
    }
    commitState(res.state, true);
    pushToast(`Day ${res.state.dailyObjectives.dayNumber} objectives ready!`, 'success');
  }, [commitState, pushToast]);

  const handleStartNextDay = useCallback(() => {
    const nextState = completeEndOfDayShift(shopStateRef.current, Date.now());
    commitState(nextState, true);
    engineRef.current?.setDayMinutes(480);
    setEndOfDayForced(false);
    closeOverlayToPlay();
    pushToast(`Day ${nextState.dailyShift?.dayNumber ?? 2} started — 08:00 AM!`, 'success');
  }, [closeOverlayToPlay, commitState, pushToast]);

  const handlePreviewCustomization = (preview: ShopCustomizationState | null) => {
    engineRef.current?.setCustomizationPreview(preview);
  };

  const handlePlaceFurnitureFromModal = (catalogId: string, nextState?: ShopSaveState) => {
    if (nextState) {
      commitState(nextState, true);
    }
    closeOverlayToPlay();
    window.setTimeout(() => {
      engineRef.current?.startPlacingNewFurniture(catalogId);
    }, 30);
  };

  return (
    <main className="relative w-full h-full overflow-hidden bg-slate-950">
      <div
        ref={canvasMountRef}
        data-testid="game-canvas-mount"
        className="absolute inset-0 w-full h-full"
      />

      {phase === 'title' && overlay === 'none' && (
        <TitleScreen
          shopNameInput={shopNameInput}
          onShopNameChange={setShopNameInput}
          existingSave={existingSave}
          onStartNewOrContinue={startGame}
          onOpenSettings={() => setOverlay('settings')}
          onOpenMultiplayer={() => setOverlay('multiplayer')}
        />
      )}

      {phase === 'playing' && (
        <GameHud
          shopState={shopState}
          weather={weather}
          playerFloor={playerFloor}
          overlayOpen={overlay !== 'none'}
          prompt={overlay === 'none' ? prompt : null}
          hoveredItem={overlay === 'none' ? hoveredItem : null}
          heldBox={heldBox}
          activeCheckout={checkoutSession}
          cctvActive={cctvActive}
          isMuted={isMuted}
          roomCode={roomState.roomCode}
          showObjectives={showObjectivesHud}
          layoutInfo={layoutInfo}
          canUndoLayout={historyDepth.undo > 0}
          canRedoLayout={historyDepth.redo > 0}
          toasts={toasts}
          onCycleWeather={() => {
            const nextW = getNextWeather(weather);
            engineRef.current?.setWeather(nextW);
            setWeather(nextW);
          }}
          onToggleObjectives={() => setShowObjectivesHud((prev) => !prev)}
          onStartNextShiftObjectives={handleStartNextShiftObjectives}
          onToggleShopOpen={() => engineRef.current?.toggleShopOpen()}
          onToggleLayoutMode={() => engineRef.current?.setLayoutMode(!layoutInfo.active)}
          onToggleCctv={() => engineRef.current?.setCctvMode(!cctvActive)}
          onToggleGridSnap={() => engineRef.current?.toggleGridSnap()}
          onRotateGhost={() => engineRef.current?.rotateActiveGhost(1, true)}
          onUndoLayout={handleUndoLayout}
          onRedoLayout={handleRedoLayout}
          onPackHovered={() => engineRef.current?.packSelectedOrHoveredFixture()}
          onOpenManagementPc={() => setOverlay('management_pc')}
          onOpenSettings={() => setOverlay('settings')}
          onEndDay={() => {
            setEndOfDayForced(false);
            setOverlay('end_of_day');
          }}
          onToggleMute={() => {
            const next = !isMuted;
            setIsMuted(next);
            engineRef.current?.sound.setMuted(next);
          }}
          onManualSave={() => {
            saveShopStateLocal(shopState);
            setExistingSave(shopState);
            pushToast('Shop progress saved.', 'success');
          }}
          onOpenMultiplayer={() => setOverlay('multiplayer')}
          onOpenPause={() => {
            setOverlay('pause');
            setPhase('paused');
          }}
        />
      )}

      {overlay === 'management_pc' && (
        <ManagementComputerModal
          shopState={shopState}
          musicPlaying={musicPlaying}
          musicVolume={musicVolume}
          onMusicChange={(trackId, playing, volume) => {
            setMusicPlaying(playing);
            setMusicVolume(volume);
            engineRef.current?.sound.setMusicPlayer(trackId, playing, volume);
          }}
          onUpdateState={(next) => commitState(next, true)}
          onPreviewCustomization={handlePreviewCustomization}
          onPlaceFurniture={handlePlaceFurnitureFromModal}
          onOpenLayoutMode={() => {
            closeOverlayToPlay();
            engineRef.current?.setLayoutMode(true);
          }}
          onToast={pushToast}
          onClose={closeOverlayToPlay}
        />
      )}

      {overlay === 'end_of_day' && (
        <EndOfDayModal
          shopState={shopState}
          forcedClosing={endOfDayForced}
          onStartNextDay={handleStartNextDay}
          onClose={endOfDayForced ? undefined : closeOverlayToPlay}
        />
      )}

      {overlay === 'promo_board' && (
        <PromoBoardModal
          shopState={shopState}
          onSelectPromo={(promo) => {
            const nextState = setActivePromo(shopStateRef.current, promo);
            commitState(nextState, true);
            pushToast(
              promo ? `Activated ${promo.discountPct}% OFF deal on the store signboard!` : 'Cleared active deal.',
              promo ? 'success' : 'info',
            );
            closeOverlayToPlay();
          }}
          onClose={closeOverlayToPlay}
        />
      )}

      {overlay === 'pause' && (
        <PauseModal
          shopState={shopState}
          onResume={closeOverlayToPlay}
          onSave={() => {
            saveShopStateLocal(shopState);
            setExistingSave(shopState);
            pushToast('Shop saved safely.', 'success');
          }}
          onOpenSettings={() => setOverlay('settings')}
          onOpenMultiplayer={() => setOverlay('multiplayer')}
          onReturnToTitle={() => {
            saveShopStateLocal(shopState);
            setExistingSave(shopState);
            setOverlay('none');
            setPhase('title');
          }}
        />
      )}

      {overlay === 'settings' && (
        <SettingsModal
          graphics={graphics}
          keyBindings={keyBindings}
          uiTheme={uiTheme}
          onChangeGraphics={handleUpdateGraphics}
          onChangeKeyBindings={handleUpdateKeys}
          onChangeUiTheme={handleUpdateUiTheme}
          onClose={() => {
            if (phase === 'paused') setOverlay('pause');
            else if (phase === 'playing') closeOverlayToPlay();
            else setOverlay('none');
          }}
        />
      )}

      {overlay === 'multiplayer' && (
        <MultiplayerModal
          room={roomState}
          onCreateRoom={(name) => mpClientRef.current?.createRoom(name, shopState)}
          onJoinRoom={(code, name) => mpClientRef.current?.joinRoom(code, name)}
          onDisconnect={() => mpClientRef.current?.disconnect('Left room.')}
          onSetRole={(id, role: StaffRoleLabel) => mpClientRef.current?.setPlayerRoleLabel(id, role)}
          onKickPlayer={(id) => mpClientRef.current?.kickPlayer(id)}
          onClose={() => {
            if (phase === 'paused') setOverlay('pause');
            else if (phase === 'playing') closeOverlayToPlay();
            else setOverlay('none');
          }}
        />
      )}
    </main>
  );
}

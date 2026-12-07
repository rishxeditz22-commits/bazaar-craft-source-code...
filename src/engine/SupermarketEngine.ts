import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import {
  PERISHABLE_CATEGORIES,
  evaluatePriceDemand,
  getDayClockInfo,
  getEffectiveSellPricePaise,
  performAutoStockerTransfer,
  processPayrollCycle,
  recordFloorSpillCleaned,
  tickVendingPassiveSales,
} from '../game/business';
import { getCustomizationById, getFurnitureById, getProductById } from '../game/catalog';
import {
  addCashChangeDenomination,
  applyCardKeypadInput,
  chooseCustomerCashTenderedPaise,
  completeCheckoutTransaction,
  createBoxesForDeliveredOrder,
  createCheckoutSession,
  formatINR,
  formatStorageTypeLabel,
  generateCustomer,
  getExpectedCashChangePaise,
  getMaxRestockPerAction,
  recordEmptyBoxRecycle,
  recordShopObjectiveEvents,
  resetCashChangeGiven,
  restockShelfFromBox,
  validateCardPayment,
} from '../game/economy';
import {
  buildNavGrid,
  findGridPath,
  hasClearLineOfSight,
  type NavGrid,
  type NavPoint,
} from '../game/pathfinding';
import {
  type LayoutSnapshot,
  FLOOR_1_Y,
  FLOOR_2_Y,
  FLOOR_3_Y,
  FLOOR_BASEMENT_Y,
  INTERACT_MAX_REACH_M,
  captureLayoutSnapshot,
  clampPositionInsideHall,
  collectAllFixtures,
  computeCheckoutLWingFootprint,
  computeCheckoutNpcRearBlocker,
  computeCheckoutQueueSpot,
  computeDisplayFrontSpot,
  computeFixtureAABB,
  getFixtureDimensions,
  getFloorBaseY,
  getFloorIndexFromY,
  getHallBounds,
  getShelfCatalogId,
  getStorageRoomBounds,
  getUpperStairwellBounds,
  getWalkSurfaceY,
  moveExistingFixture,
  packFixtureToInventory,
  placeNewFurnitureFromInventory,
  snapPosition,
  stepRotation,
  validateFurniturePlacement,
} from '../game/placement';
import type {
  BoxState,
  CheckoutSession,
  CustomerState,
  GraphicsSettings,
  KeyBindings,
  PlacedFurnitureItem,
  ProductDef,
  RemotePlayerState,
  ShelfState,
  ShopCustomizationState,
  ShopSaveState,
  WeatherType,
} from '../game/types';
import {
  computeEffectiveCustomerCap,
  computeWeatherEntranceSpawnInterval,
  computeWeatherPedestrianCount,
  getNextWeather,
  getWeatherProfile,
  isPointUnderStoreCanopyOrRoof,
  normalizeWeather,
  pickDailyWeather,
} from '../game/weather';
import {
  type CardboardBoxVisual,
  type CheckoutVisualHandle,
  type CustomerEmoteKind,
  type CustomerVisualHandle,
  type FirstPersonHandsHandle,
  type PlacementGhostHandle,
  type PromoBoardVisualHandle,
  type ShelfVisualHandle,
  type StaffVisualHandle,
  type StorageDoorVisualHandle,
  type TrafficSignalHandle,
  type TrafficVehicleVariant,
  type WallLightSwitchHandle,
  type WindSwayHandle,
  applyBoxProductLabel,
  createBackroomRackGroup,
  createBasementStaircaseGroup,
  createBasketMesh,
  createBroomStandGroup,
  createBroomToolGroup,
  createBuildingBalconyGroup,
  createCardboardBoxGroup,
  createCatenaryWire,
  createCctvCameraGroup,
  createCeilingAcDiffuserGroup,
  createCheckoutGroup,
  createCityBenchGroup,
  createCityTrashBinGroup,
  createDecorObject,
  createDeliveryTruckGroup,
  createDepartmentSignGroup,
  createFireEscapeGroup,
  createFirstPersonHandsGroup,
  createFloorSpillGroup,
  createFoodCourtZoneGroup,
  createInteriorWallPosterGroup,
  createMallGalleryMezzanineGroup,
  createManagementDeskGroup,
  createNeighborStorefrontGroup,
  createNeighborhoodHouseGroup,
  createOutdoorCafeSetGroup,
  createOutdoorDumpsterGroup,
  createPlaceableDecorGroup,
  createPlacementGhostGroup,
  createProductMesh,
  createPromoBoardGroup,
  createRealisticRemotePlayerGroup,
  createRooftopHvacUnitGroup,
  createRooftopWaterTankGroup,
  createShelfGroup,
  createSidewalkBollardGroup,
  createSidewalkShrubGroup,
  createSoftSkyCloudsGroup,
  createStaffAvatarGroup,
  createStorageDoorGroup,
  createStoreHubDeskGroup,
  createStormDrainGrateGroup,
  createStreetLampGroup,
  createStreetSignpostGroup,
  createTrafficSignalGroup,
  createTrafficVehicleGroup,
  createUpperFloorStaircaseGroup,
  createUtilityPoleGroup,
  createWallAcUnitGroup,
  createWallLightSwitchGroup,
  createWetFloorSignGroup,
  getSharedEmoteMaterials,
  setCardboardBoxFlapProgress,
  updateBillingMonitorCanvas,
  updateCardTerminalCanvas,
  updatePromoBoardCanvas,
  updateShelfHeaderCanvas,
} from './models';
import { FoliageAndParticlesSystem, type TreeInstanceSpec } from './FoliageAndParticles';
import { createNPCHumanoidRig, updateNPCHumanoidPose } from './NPCHumanoidRig';
import { PhysicsWorld, type PhysicsRect, type PlayerPhysicsState } from './PhysicsWorld';
import { SoundManager } from './sound';
import {
  createBarkTexture,
  createCardboardTexture,
  createCeilingTexture,
  createCityWindowTexture,
  createFacadeTexture,
  createFloorTexture,
  createLeafCardTexture,
  createOpenSignTexture,
  createSidewalkTexture,
  createSignboardTexture,
  createTactilePaverTexture,
  createWallTexture,
  createWelcomeMatTexture,
} from './textures';
import {
  UltraGraphicsPipeline,
  createAsphaltPBRTextures,
  createBrickStonePBRTextures,
  createPorcelainTilePBRTextures,
  detectSoftwareWebGL,
} from './UltraGraphicsPipeline';

export interface InteractionPromptInfo {
  text: string;
  subtext?: string;
  interactType: string;
  targetId?: string;
}

export interface LayoutPlacementInfo {
  active: boolean;
  mode: 'browse' | 'placing_new' | 'moving';
  catalogId: string | null;
  fixtureId: string | null;
  fixtureName: string | null;
  valid: boolean;
  reason: string | null;
  rotationDeg: number;
  gridSnap: boolean;
  canPackHovered: boolean;
}

export interface HoveredItemInspectorInfo {
  title: string;
  source: 'shelf' | 'box';
  storageType?: ProductDef['storageType'];
  stockCount: number;
  capacity?: number;
  wholesaleCostPaise: number;
  retailPricePaise: number;
  marketPricePaise: number;
  profitPaise: number;
  marginPct: number;
  promoDiscountPct?: number | null;
}

export interface EngineCallbacks {
  onStateSync: (state: ShopSaveState) => void;
  onPromptChange: (prompt: InteractionPromptInfo | null) => void;
  onHoveredItemChange?: (info: HoveredItemInspectorInfo | null) => void;
  onOpenManagementPc: () => void;
  onOpenPromoBoard?: () => void;
  onOpenCheckoutModal: (session: CheckoutSession) => void;
  onCheckoutSessionUpdate: (session: CheckoutSession | null) => void;
  onToast: (message: string, tone?: 'info' | 'success' | 'warning') => void;
  onPauseRequest: () => void;
  onCctvChange?: (active: boolean) => void;
  onLocalTransform?: (x: number, y: number, z: number, yaw: number, heldProductId: string | null) => void;
  onHeldBoxChange: (box: BoxState | null) => void;
  onLayoutPlacementChange?: (info: LayoutPlacementInfo) => void;
  onPushLayoutHistory?: (prevSnapshot: LayoutSnapshot) => void;
  onUndoLayoutRequest?: () => void;
  onRedoLayoutRequest?: () => void;
  onToggleObjectives?: () => void;
  onDayMinutesUpdate?: (minutes: number) => void;
  onWeatherChange?: (weather: WeatherType) => void;
  onPlayerFloorChange?: (floor: number) => void;
  onEndOfDayReached?: () => void;
}

interface CollisionRect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

interface FlyingRestockItem {
  mesh: THREE.Group;
  start: THREE.Vector3;
  end: THREE.Vector3;
  elapsed: number;
  duration: number;
}

const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _vec3C = new THREE.Vector3();
const _floorHit = new THREE.Vector3();
const _floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.06);
const _rayOrigin = new THREE.Vector2(0, 0);

function shortestAngleDiff(current: number, target: number): number {
  let d = (target - current) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export class SupermarketEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  public sound: SoundManager;

  private gfxPipeline!: UltraGraphicsPipeline;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private isSoftwareGl = false;
  private frameId = 0;
  private disposed = false;
  private lastTickMs = 0;

  // Player state
  private playerPos = new THREE.Vector3(0.4, 1.7, 2.3);
  private playerVelX = 0;
  private playerVelZ = 0;
  private playerVelY = 0;
  private bobWeight = 0;
  private isGrounded = true;
  private yaw = 0.22;
  private pitch = -0.04;
  private targetYaw = 0.22;
  private targetPitch = -0.04;
  private currentFov = 70;
  private walkBobPhase = 0;
  private stepDistAccum = 0;
  private keysPressed = new Set<string>();
  private keyBindings: KeyBindings;
  private graphics: GraphicsSettings;
  private isPlaying = false;
  private isOverlayOpen = false;
  private pointerLocked = false;
  private isDraggingLook = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private dragDownX = 0;
  private dragDownY = 0;
  private pointerDownInLayout = false;

  // World & Customization references
  private anisotropy = 4;
  private productTextures = new Map<string, THREE.CanvasTexture>();
  private cardboardTex!: THREE.CanvasTexture;
  private floorMesh!: THREE.Mesh;
  private floorMat!: THREE.MeshStandardMaterial;
  private ceilingMesh!: THREE.Mesh;
  private ceilingMat!: THREE.MeshStandardMaterial;
  private wallMeshes: THREE.Mesh[] = [];
  private wallMat!: THREE.MeshStandardMaterial;
  private exteriorWallMeshes: THREE.Mesh[] = [];
  private exteriorMat!: THREE.MeshStandardMaterial;
  private backInnerLeftWall!: THREE.Mesh;
  private backInnerRightWall!: THREE.Mesh;
  private backInnerLintel!: THREE.Mesh;
  private backOuterLeftWall!: THREE.Mesh;
  private backOuterRightWall!: THREE.Mesh;
  private backOuterLintel!: THREE.Mesh;
  private groundGroup = new THREE.Group();
  private storageDoorHandle?: StorageDoorVisualHandle;
  private storageDoorOpen = 0;
  private storageDoorLatchTimer = 0;
  private backDoorFrameGroup = new THREE.Group();
  private storageFloorMesh!: THREE.Mesh;
  private storageCeilingMesh!: THREE.Mesh;
  private storageBackWall!: THREE.Mesh;
  private storageLeftWall!: THREE.Mesh;
  private storageRightWall!: THREE.Mesh;
  private storageFrontLeftWall!: THREE.Mesh;
  private storageFrontRightWall!: THREE.Mesh;
  private storageLight!: THREE.PointLight;
  private basementStairLight!: THREE.PointLight;
  private storageRacksGroup = new THREE.Group();
  private basementStairsGroup = new THREE.Group();
  private upperBuildingGroup = new THREE.Group();
  private upperFloorsGroup = new THREE.Group();
  private upperFloorLights: THREE.PointLight[] = [];
  private backroomRackColliders: CollisionRect[] = [];
  private leftInnerWall!: THREE.Mesh;
  private leftOuterWall!: THREE.Mesh;
  private rightInnerWall!: THREE.Mesh;
  private rightOuterWall!: THREE.Mesh;
  private baseBack!: THREE.Mesh;
  private baseBackLeft!: THREE.Mesh;
  private baseLeft!: THREE.Mesh;
  private baseRight!: THREE.Mesh;
  private crownBack!: THREE.Mesh;
  private crownLeft!: THREE.Mesh;
  private crownRight!: THREE.Mesh;
  private leftKnee!: THREE.Mesh;
  private leftSill!: THREE.Mesh;
  private leftHeader!: THREE.Mesh;
  private leftTransom!: THREE.Mesh;
  private leftGlass!: THREE.Mesh;
  private leftInnerStile!: THREE.Mesh;
  private leftMullionA!: THREE.Mesh;
  private leftMullionB!: THREE.Mesh;
  private leftCornerCol!: THREE.Mesh;
  private rightKnee!: THREE.Mesh;
  private rightSill!: THREE.Mesh;
  private rightHeader!: THREE.Mesh;
  private rightTransom!: THREE.Mesh;
  private rightGlass!: THREE.Mesh;
  private rightInnerStile!: THREE.Mesh;
  private rightMullionA!: THREE.Mesh;
  private rightMullionB!: THREE.Mesh;
  private rightCornerCol!: THREE.Mesh;
  private lintelMesh!: THREE.Mesh;
  private canopyMesh!: THREE.Mesh;
  private canopyValanceMesh!: THREE.Mesh;
  private acBody!: THREE.Mesh;
  private acFan!: THREE.Mesh;
  private binBody!: THREE.Mesh;
  private binTop!: THREE.Mesh;
  private rearInteriorLight!: THREE.PointLight;
  private signboardMesh!: THREE.Mesh;
  private openSignMesh!: THREE.Mesh;
  private openSignHitbox!: THREE.Mesh;
  private doorLeftPivot!: THREE.Group;
  private doorRightPivot!: THREE.Group;
  private doorOpenAmount = 0;

  // Lights & Atmosphere
  private sky!: Sky;
  private skyCloudsGroup?: THREE.Group;
  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private interiorLights: THREE.PointLight[] = [];
  private ceilingFixturesGroup = new THREE.Group();
  private decorGroup = new THREE.Group();
  private departmentSignsGroup = new THREE.Group();
  private cctvGroup = new THREE.Group();
  private mallZonesGroup = new THREE.Group();
  private clockHands: { hour: THREE.Mesh; minute: THREE.Mesh } | null = null;
  private foliageAndParticles: FoliageAndParticlesSystem | null = null;
  private streetLampBulbs: THREE.MeshStandardMaterial[] = [];
  private cafeLightMats: THREE.MeshStandardMaterial[] = [];
  private cafeTerraceLights: THREE.PointLight[] = [];
  private cityWindowNightMat?: THREE.MeshStandardMaterial;
  private cityTraffic: Array<{
    group: THREE.Group;
    headlightMats: THREE.MeshStandardMaterial[];
    wheels: THREE.Object3D[];
    wheelRadius: number;
    laneZ: number;
    dir: 1 | -1;
    speed: number;
  }> = [];
  private streetPedestrians: Array<{
    id: string;
    handle: CustomerVisualHandle;
    x: number;
    z: number;
    rotY: number;
    dir: 1 | -1;
    speed: number;
    sidewalkZ: number;
    mode:
      | 'sidewalk'
      | 'crossing'
      | 'window_approach'
      | 'window_wait'
      | 'window_depart'
      | 'shelter_approach'
      | 'shelter_wait'
      | 'shelter_depart';
    crossDir: 1 | -1;
    crossTimer: number;
    waitTimer: number;
    phaseOffset: number;
    reactedClosed: boolean;
    hasUmbrella: boolean;
    shelterChecked: boolean;
  }> = [];
  private nextPedestrianSeq = 1;
  private carHornCooldown = 0;
  private checkoutFullToastCooldown = 0;
  private lightsOffTickAccum = 0;
  private lightSwitchHandle!: WallLightSwitchHandle;
  private ceilingEmissiveMats: THREE.MeshBasicMaterial[] = [];
  private boxCarrySwayX = 0;
  private boxCarrySwayY = 0;
  private prevSwayYaw = 0.22;
  private prevSwayPitch = -0.04;
  private windSwayTargets: WindSwayHandle[] = [];
  private dumpsterPos = new THREE.Vector3(6.2, 0.06, 5.2);
  private sidewalkTopY = 0.06;
  private roadTopY = 0.02;
  private promoBoardHandle!: PromoBoardVisualHandle;
  private lastClockSyncMinute = -1;
  private endOfDayTriggered = false;

  // Dynamic Weather System
  private weather: WeatherType = 'clear';
  private weatherOvercastBlend = 0;
  private weatherRainBlend = 0;
  private weatherAutoShiftMin = 840;
  private weatherAutoShiftDone = false;
  private roadMat?: THREE.MeshStandardMaterial;
  private sidewalkMat?: THREE.MeshStandardMaterial;
  private rainPuddles: Array<{ mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial }> = [];

  // Dynamic Game Entities
  private shopState: ShopSaveState;
  private shelfHandles = new Map<string, ShelfVisualHandle>();
  private shelfMetaCache = new Map<string, string>();
  private shelfCatalogCache = new Map<string, string>();
  private checkoutHandles = new Map<string, CheckoutVisualHandle>();
  private checkoutCatalogCache = new Map<string, string>();
  private pcHandles = new Map<string, { group: THREE.Group; catalogId: string }>();
  private decorHandles = new Map<string, { group: THREE.Group; catalogId: string }>();
  private boxVisuals = new Map<string, CardboardBoxVisual>();
  private physicsWorld = new PhysicsWorld();
  private pendingDumpsterCheckIds = new Set<string>();
  private boxFlapProgress = new Map<string, number>();
  private heldBoxFlapOpen = true;
  private heldBoxFlapProgress = 1;
  private checkoutFx = new Map<string, { scanFlash: number; beltScroll: number }>();
  private conveyorAnimItems: Array<{ mesh: THREE.Object3D; targetX: number; targetZ: number }> = [];
  private holdingBroom = false;
  private heldBroomMesh?: THREE.Group;
  private broomSwingTimer = 0;
  private broomStandHandle?: { group: THREE.Group; hitbox: THREE.Mesh; broomMesh: THREE.Group };
  private trafficSignals: TrafficSignalHandle[] = [];
  private trafficSignalTimer = 0;
  private trafficSignalPhase: 'green' | 'amber' | 'red' = 'green';
  private handsHandle!: FirstPersonHandsHandle;
  private heldBoxId: string | null = null;
  private currentPlayerFloor = 1;

  // Flying restock visual items
  private activeFlyItems: FlyingRestockItem[] = [];

  // Layout Editing Mode & Ghost
  private layoutMode = false;
  private gridSnap = true;
  private placingNewCatalogId: string | null = null;
  private movingFixtureId: string | null = null;
  private movingCatalogId: string | null = null;
  private hoveredFixtureId: string | null = null;
  private hoveredFixtureKind: string | null = null;
  private ghostTargetX = 0;
  private ghostTargetZ = 0;
  private ghostTargetRotY = 0;
  private ghostValid = true;
  private ghostReason: string | null = null;
  private placementGhost!: PlacementGhostHandle;
  private floorGridHelper!: THREE.GridHelper;
  private lastLayoutInfoKey = '';

  // Customers & Checkout
  private customers: CustomerState[] = [];
  private customerVisuals = new Map<string, CustomerVisualHandle>();
  private customerNavCache = new Map<
    string,
    {
      goalX: number;
      goalZ: number;
      waypoints: NavPoint[];
      idx: number;
      stallTimer: number;
      lastX: number;
      lastZ: number;
    }
  >();
  private customerStallTracker = new Map<
    string,
    { idleSec: number; emoteKind: CustomerEmoteKind | null; emoteTimer: number }
  >();
  private navGrid: NavGrid | null = null;
  private navGridDirty = true;
  private activeCheckoutSession: CheckoutSession | null = null;
  private customerSpawnTimer = 1.5;
  private nextCustomerSeq = 1;
  private customerQueueSeq = new Map<string, number>();
  private nextQueueSeq = 1;
  private lastPromptKey = '';

  // Staff NPCs & Business Simulation Timers
  private staffVisuals = new Map<
    string,
    { handle: StaffVisualHandle; x: number; z: number; rotY: number; targetX: number; targetZ: number }
  >();
  private cashierWorkTimer = 0;
  private stockerWorkTimer = 2.5;
  private businessTickAccum = 0;
  private vendingTickAccum = 0;
  private payrollTimer = 0;
  private securityTimer = 25;

  // Delivery Truck
  private truckGroup!: THREE.Group;
  private truckHazardMats: THREE.MeshStandardMaterial[] = [];
  private truckBrakeMats: THREE.MeshStandardMaterial[] = [];
  private truckWheels: THREE.Object3D[] = [];
  private truckAnimActive = false;
  private truckTimer = 0;
  private truckPendingOrderId: string | null = null;
  private truckUnloaded = false;

  // CCTV, Floor Spills & Inspector
  private cctvModeActive = false;
  private spills: Array<{ id: string; x: number; z: number; group: THREE.Group; hitbox: THREE.Mesh }> = [];
  private spillSpawnTimer = 26;
  private nextSpillSeq = 1;
  private lastInspectorKey = '';

  // Remote Multiplayer Avatars
  private remoteAvatars = new Map<
    string,
    { group: THREE.Group; targetPos: THREE.Vector3; targetYaw: number; heldBox: THREE.Mesh }
  >();

  // Raycasting
  private raycaster = new THREE.Raycaster();
  private occlusionRaycaster = new THREE.Raycaster();
  private occlusionMeshes: THREE.Object3D[] = [];
  private raycastOccluders: THREE.Object3D[] = [];
  private interactables: THREE.Object3D[] = [];
  private staticColliders: CollisionRect[] = [];
  private basementWallColliders: CollisionRect[] = [];
  private floor2Colliders: CollisionRect[] = [];
  private floor3Colliders: CollisionRect[] = [];
  private exteriorStaticColliders: CollisionRect[] = [];
  private npcStaticColliders: CollisionRect[] = [];
  private previewCustomization: ShopCustomizationState | null = null;
  private netBroadcastAccum = 0;

  // Bound event listeners for clean disposal
  private resizeObserver: ResizeObserver | null = null;
  private onKeyDownBound: (e: KeyboardEvent) => void;
  private onKeyUpBound: (e: KeyboardEvent) => void;
  private onMouseMoveBound: (e: MouseEvent) => void;
  private onMouseDownBound: (e: MouseEvent) => void;
  private onWheelBound: (e: WheelEvent) => void;
  private onContextMenuBound: (e: MouseEvent) => void;
  private onMouseUpBound: (e: MouseEvent) => void;
  private onPointerLockChangeBound: () => void;
  private onWindowBlurBound: () => void;

  constructor(
    container: HTMLElement,
    initialState: ShopSaveState,
    graphics: GraphicsSettings,
    keyBindings: KeyBindings,
    callbacks: EngineCallbacks,
  ) {
    this.container = container;
    this.shopState = structuredClone(initialState);
    this.graphics = { ...graphics };
    this.keyBindings = { ...keyBindings };
    this.callbacks = callbacks;
    this.sound = new SoundManager();
    this.sound.setVolumes(graphics.masterVolume, graphics.sfxVolume, graphics.ambientVolume);

    this.isSoftwareGl = detectSoftwareWebGL();
    this.initRendererAndScene();
    this.buildWorldGeometry();
    this.syncShelvesFromState();
    this.syncFurnitureFromState();
    this.syncBoxesFromState();
    this.applyCustomizationToWorld(this.shopState.customization);
    this.updateOpenSignVisual();
    this.updateCheckoutVisuals();
    this.rebuildStaticColliders();
    this.gfxPipeline.precompileShaders();

    this.onKeyDownBound = this.handleKeyDown.bind(this);
    this.onKeyUpBound = this.handleKeyUp.bind(this);
    this.onMouseMoveBound = this.handleMouseMove.bind(this);
    this.onMouseDownBound = this.handleMouseDown.bind(this);
    this.onWheelBound = this.handleWheel.bind(this);
    this.onContextMenuBound = (e: MouseEvent) => {
      if (this.layoutMode && this.isPlaying && !this.isOverlayOpen) {
        e.preventDefault();
        this.cancelActivePlacement();
      }
    };
    this.onMouseUpBound = (e: MouseEvent) => {
      if (this.pointerDownInLayout && this.layoutMode && !this.pointerLocked) {
        const dist = Math.hypot(e.clientX - this.dragDownX, e.clientY - this.dragDownY);
        if (dist < 8) {
          this.performLayoutClick();
        }
      }
      this.isDraggingLook = false;
      this.pointerDownInLayout = false;
    };
    this.onPointerLockChangeBound = () => {
      this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    };
    this.onWindowBlurBound = () => {
      this.keysPressed.clear();
      this.isDraggingLook = false;
      this.pointerDownInLayout = false;
    };

    this.targetYaw = this.yaw;
    this.targetPitch = this.pitch;
    this.currentFov = graphics.fov;
    document.body.dataset.hwGl = this.isSoftwareGl ? '0' : '1';
    this.weather = normalizeWeather(this.shopState.weather);
    const initWeatherProfile = getWeatherProfile(this.weather);
    this.weatherOvercastBlend = initWeatherProfile.overcastFactor;
    this.weatherRainBlend = initWeatherProfile.rainIntensity;
    this.updateDayNightLighting(this.shopState.dayMinutes ?? 480);

    this.bindEvents();
    this.lastTickMs = performance.now();
    this.tick();
  }

  private initRendererAndScene(): void {
    this.gfxPipeline = new UltraGraphicsPipeline(this.container, this.graphics, this.isSoftwareGl);
    this.renderer = this.gfxPipeline.renderer;
    this.scene = this.gfxPipeline.scene;
    this.camera = this.gfxPipeline.camera;
    this.anisotropy = this.gfxPipeline.anisotropy;

    this.sky = new Sky();
    this.sky.scale.setScalar(400);
    const skyUniforms = this.sky.material.uniforms;
    skyUniforms['turbidity'].value = 3.0;
    skyUniforms['rayleigh'].value = 1.4;
    skyUniforms['mieCoefficient'].value = 0.0012;
    skyUniforms['mieDirectionalG'].value = 0.44;
    const sunPos = new THREE.Vector3().setFromSphericalCoords(
      1,
      THREE.MathUtils.degToRad(52),
      THREE.MathUtils.degToRad(142),
    );
    skyUniforms['sunPosition'].value.copy(sunPos);
    this.scene.add(this.sky);

    this.skyCloudsGroup = createSoftSkyCloudsGroup();
    this.scene.add(this.skyCloudsGroup);

    this.hemiLight = new THREE.HemisphereLight('#8fb8de', '#6b5d4d', 0.44);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#fff3e0', 1.15);
    this.sunLight.position.set(16, 24, 18);
    this.sunLight.castShadow = !this.isSoftwareGl && this.graphics.shadows;
    const targetShadowSize = this.graphics.preset === 'high' ? 4096 : this.graphics.shadowMapSize;
    this.sunLight.shadow.mapSize.set(targetShadowSize, targetShadowSize);
    this.sunLight.shadow.camera.left = -22;
    this.sunLight.shadow.camera.right = 22;
    this.sunLight.shadow.camera.top = 22;
    this.sunLight.shadow.camera.bottom = -22;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 64;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);
    this.applyGraphicsToRenderer();

    const p1 = new THREE.PointLight('#ffedd4', 0.85, 19, 1.55);
    p1.position.set(-2.5, 4.35, -1.0);
    const p2 = new THREE.PointLight('#ffedd4', 0.85, 19, 1.55);
    p2.position.set(2.5, 4.35, 1.0);
    this.rearInteriorLight = new THREE.PointLight('#ffedd4', 0.8, 20, 1.55);
    this.rearInteriorLight.position.set(0, 4.35, -5.0);
    this.interiorLights.push(p1, p2, this.rearInteriorLight);
    this.scene.add(p1, p2, this.rearInteriorLight);

    this.cardboardTex = createCardboardTexture(this.anisotropy);
    this.handsHandle = createFirstPersonHandsGroup(this.cardboardTex);
    this.heldBroomMesh = createBroomToolGroup();
    this.heldBroomMesh.position.set(0.28, -0.58, -0.44);
    this.heldBroomMesh.rotation.set(-0.42, -0.18, 0.2);
    this.heldBroomMesh.visible = false;
    this.handsHandle.group.add(this.heldBroomMesh);
    this.camera.add(this.handsHandle.group);

    this.placementGhost = createPlacementGhostGroup();
    this.scene.add(this.placementGhost.group);

    this.floorGridHelper = new THREE.GridHelper(24, 48, 0x34d399, 0x475569);
    this.floorGridHelper.position.set(0, 0.064, -3.0);
    const gMat = this.floorGridHelper.material;
    if (Array.isArray(gMat)) {
      gMat.forEach((m) => {
        m.transparent = true;
        m.opacity = 0.35;
      });
    } else {
      gMat.transparent = true;
      gMat.opacity = 0.35;
    }
    this.floorGridHelper.visible = false;
    this.scene.add(this.floorGridHelper);

    this.raycaster.far = 6.2;
    this.raycaster.layers.set(1);
    this.occlusionRaycaster.far = 6.2;
    this.occlusionRaycaster.layers.set(0);
  }

  private buildWorldGeometry(): void {
    // Segmented city concrete ground base built dynamically around basement stairwell cutout inside applyHallAndStorageGeometry()
    this.scene.add(this.groundGroup);

    // Multi-Lane Urban Asphalt Road with 1024x1024 PBR aggregate & wear maps
    const asphalt = createAsphaltPBRTextures(this.anisotropy, 22, 3);
    const roadMat = new THREE.MeshStandardMaterial({
      map: asphalt.map,
      normalMap: asphalt.normalMap,
      roughnessMap: asphalt.roughnessMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      color: 0xffffff,
      roughness: 1.0,
      envMapIntensity: 0.28,
    });
    this.roadMat = roadMat;
    const road = new THREE.Mesh(new THREE.BoxGeometry(118, 0.04, 9.1), roadMat);
    road.position.set(0, 0.0, 13.95);
    road.receiveShadow = true;
    this.scene.add(road);
    this.roadTopY = new THREE.Box3().setFromObject(road).max.y;

    // Specular road puddles that appear during rainy weather
    const puddleSpecs = [
      { x: -13.5, z: 10.35, rx: 1.45, rz: 0.95 },
      { x: -1.8, z: 10.25, rx: 1.75, rz: 0.85 },
      { x: 11.2, z: 10.45, rx: 1.5, rz: 1.0 },
      { x: 2.8, z: 17.55, rx: 1.85, rz: 0.92 },
    ];
    for (const p of puddleSpecs) {
      const pMat = new THREE.MeshStandardMaterial({
        color: '#293548',
        roughness: 0.05,
        metalness: 0.28,
        envMapIntensity: 1.1,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      const pMesh = new THREE.Mesh(new THREE.CircleGeometry(1, 20), pMat);
      pMesh.rotation.x = -Math.PI / 2;
      pMesh.scale.set(p.rx, p.rz, 1);
      pMesh.position.set(p.x, this.roadTopY + 0.004, p.z);
      pMesh.receiveShadow = true;
      pMesh.visible = false;
      this.scene.add(pMesh);
      this.rainPuddles.push({ mesh: pMesh, mat: pMat });
    }

    // Double weathered road centerlines, dashed lane lines & dual zebra crosswalks
    const lineMat = new THREE.MeshStandardMaterial({ color: '#cbc7be', roughness: 0.88, metalness: 0.02 });
    const yellowLineMat = new THREE.MeshStandardMaterial({ color: '#b89334', roughness: 0.88, metalness: 0.02 });
    [-0.14, 0.14].forEach((offsetZ) => {
      const centerLine = new THREE.Mesh(new THREE.PlaneGeometry(86, 0.12), yellowLineMat);
      centerLine.rotation.x = -Math.PI / 2;
      centerLine.position.set(0, 0.025, 13.95 + offsetZ);
      this.scene.add(centerLine);
    });
    for (let x = -41; x <= 41; x += 4.6) {
      const dashA = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 0.12), lineMat);
      dashA.rotation.x = -Math.PI / 2;
      dashA.position.set(x, 0.025, 11.7);
      const dashB = dashA.clone();
      dashB.position.z = 16.2;
      this.scene.add(dashA, dashB);
    }
    [-5.2, 5.2, -45.2, 45.2].forEach((cxBase) => {
      for (let sx = -1.1; sx <= 1.1; sx += 0.55) {
        const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 8.2), lineMat);
        stripe.rotation.x = -Math.PI / 2;
        stripe.position.set(cxBase + sx, 0.026, 13.95);
        this.scene.add(stripe);
      }
    });

    // Wide City Sidewalk (z = 4.2..9.4, continuous urban pedestrian promenade up to T-junctions)
    const sidewalkTex = createSidewalkTexture(this.anisotropy);
    const sidewalkMat = new THREE.MeshStandardMaterial({
      map: sidewalkTex.map,
      bumpMap: sidewalkTex.bumpMap,
      roughnessMap: sidewalkTex.roughnessMap,
      bumpScale: 0.025,
      color: 0xffffff,
      roughness: 1.0,
      envMapIntensity: 0.16,
    });
    this.sidewalkMat = sidewalkMat;
    const sidewalk = new THREE.Mesh(new THREE.BoxGeometry(92, 0.08, 5.2), sidewalkMat);
    sidewalk.position.set(0, 0.02, 6.8);
    sidewalk.receiveShadow = true;
    this.scene.add(sidewalk);
    this.sidewalkTopY = new THREE.Box3().setFromObject(sidewalk).max.y;

    // Opposite-side sidewalk across the street (z = 18.5..22.5)
    const oppSidewalk = new THREE.Mesh(new THREE.BoxGeometry(92, 0.08, 4.0), sidewalkMat);
    oppSidewalk.position.set(0, 0.02, 20.5);
    oppSidewalk.receiveShadow = true;
    this.scene.add(oppSidewalk);

    // Granite curbs & weathered tactile warning pavers along road edge
    const curbMat = new THREE.MeshStandardMaterial({ color: '#757c85', roughness: 0.86 });
    const curbFront = new THREE.Mesh(new THREE.BoxGeometry(92, 0.12, 0.18), curbMat);
    curbFront.position.set(0, 0.036, 9.38);
    curbFront.receiveShadow = true;
    const curbOpp = new THREE.Mesh(new THREE.BoxGeometry(92, 0.12, 0.18), curbMat);
    curbOpp.position.set(0, 0.036, 18.52);
    curbOpp.receiveShadow = true;
    this.scene.add(curbFront, curbOpp);

    // Perpendicular Cross-Street T-Junctions at x = -50.5 and x = +50.5 (closing both ends cleanly)
    ([-50.5, 50.5] as const).forEach((jx) => {
      const sideSign = jx < 0 ? -1 : 1;
      const crossRoad = new THREE.Mesh(new THREE.BoxGeometry(9.0, 0.038, 72), roadMat);
      crossRoad.position.set(jx, 0.0, 9.0);
      crossRoad.receiveShadow = true;
      this.scene.add(crossRoad);

      [-0.14, 0.14].forEach((ox) => {
        const lineN = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 24), yellowLineMat);
        lineN.rotation.x = -Math.PI / 2;
        lineN.position.set(jx + ox, 0.025, -6.5);
        const lineS = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 21), yellowLineMat);
        lineS.rotation.x = -Math.PI / 2;
        lineS.position.set(jx + ox, 0.025, 32.8);
        this.scene.add(lineN, lineS);
      });

      [7.4, 20.5].forEach((cz) => {
        for (let sz = -1.1; sz <= 1.1; sz += 0.55) {
          const cw = new THREE.Mesh(new THREE.PlaneGeometry(7.8, 0.32), lineMat);
          cw.rotation.x = -Math.PI / 2;
          cw.position.set(jx, 0.026, cz + sz);
          this.scene.add(cw);
        }
      });

      const farWalkX = jx + sideSign * 6.4;
      const farWalk = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.08, 72), sidewalkMat);
      farWalk.position.set(farWalkX, 0.02, 9.0);
      farWalk.receiveShadow = true;
      const farCurb = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 72), curbMat);
      farCurb.position.set(jx + sideSign * 4.55, 0.036, 9.0);
      farCurb.receiveShadow = true;
      const nearCurbN = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 31.2), curbMat);
      nearCurbN.position.set(jx - sideSign * 4.55, 0.036, -11.4);
      const nearCurbS = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 22.5), curbMat);
      nearCurbS.position.set(jx - sideSign * 4.55, 0.036, 33.7);
      this.scene.add(farWalk, farCurb, nearCurbN, nearCurbS);
    });

    const tactileTex = createTactilePaverTexture(this.anisotropy);
    const tactileMat = new THREE.MeshStandardMaterial({ map: tactileTex, roughness: 0.86 });
    const tactileStrip = new THREE.Mesh(new THREE.PlaneGeometry(52, 0.36), tactileMat);
    tactileStrip.rotation.x = -Math.PI / 2;
    tactileStrip.position.set(0, this.sidewalkTopY + 0.004, 9.1);
    this.scene.add(tactileStrip);

    // Delivery unloading pad outside entrance on clear sidewalk space (z = 5.4..6.8)
    const padBorder = new THREE.Mesh(
      new THREE.PlaneGeometry(2.3, 1.55),
      new THREE.MeshStandardMaterial({ color: '#9c927d', transparent: true, opacity: 0.16, roughness: 0.92 }),
    );
    padBorder.rotation.x = -Math.PI / 2;
    padBorder.position.set(-2.1, this.sidewalkTopY + 0.005, 6.1);
    this.scene.add(padBorder);

    const matTex = createWelcomeMatTexture(this.anisotropy);
    const welcomeMat = new THREE.Mesh(
      new THREE.BoxGeometry(1.55, 0.015, 0.72),
      new THREE.MeshStandardMaterial({ map: matTex, roughness: 0.92 }),
    );
    welcomeMat.position.set(0, 0.068, 4.42);
    welcomeMat.receiveShadow = true;
    this.scene.add(welcomeMat);

    // Base 8x8 interior meshes dynamically scaled to 5.0u height
    this.floorMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.95,
      metalness: 0.04,
      envMapIntensity: 0.22,
    });
    this.floorMesh = new THREE.Mesh(new THREE.BoxGeometry(8.0, 0.08, 8.0), this.floorMat);
    this.floorMesh.position.set(0, 0.02, 0);
    this.floorMesh.receiveShadow = true;
    this.scene.add(this.floorMesh);

    const ceilingTex = createCeilingTexture(this.anisotropy);
    this.ceilingMat = new THREE.MeshStandardMaterial({
      map: ceilingTex,
      color: 0xffffff,
      roughness: 0.82,
    });
    this.ceilingMesh = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.18, 8.4), this.ceilingMat);
    this.ceilingMesh.position.set(0, 5.06, 0);
    this.ceilingMesh.receiveShadow = true;
    this.scene.add(this.ceilingMesh);

    this.wallMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.76, bumpScale: 0.014 });
    this.exteriorMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1.0, bumpScale: 0.022 });

    // Rear wall split around open Staff Backroom Archway (doorCenterX = -1.9, doorHalfWidth = 0.95)
    this.backInnerLeftWall = new THREE.Mesh(new THREE.BoxGeometry(1, 4.94, 0.16), this.wallMat);
    this.backInnerLeftWall.castShadow = true;
    this.backInnerLeftWall.receiveShadow = true;
    this.backInnerRightWall = new THREE.Mesh(new THREE.BoxGeometry(1, 4.94, 0.16), this.wallMat);
    this.backInnerRightWall.castShadow = true;
    this.backInnerRightWall.receiveShadow = true;
    this.backInnerLintel = new THREE.Mesh(new THREE.BoxGeometry(1, 2.29, 0.16), this.wallMat);
    this.backInnerLintel.castShadow = true;
    this.backInnerLintel.receiveShadow = true;
    this.wallMeshes.push(this.backInnerLeftWall, this.backInnerRightWall, this.backInnerLintel);

    this.backOuterLeftWall = new THREE.Mesh(new THREE.BoxGeometry(1, 5.08, 0.08), this.exteriorMat);
    this.backOuterRightWall = new THREE.Mesh(new THREE.BoxGeometry(1, 5.08, 0.08), this.exteriorMat);
    this.backOuterLintel = new THREE.Mesh(new THREE.BoxGeometry(1, 2.34, 0.08), this.exteriorMat);
    this.exteriorWallMeshes.push(this.backOuterLeftWall, this.backOuterRightWall, this.backOuterLintel);

    // Connected Underground Basement Storage Vault (concrete/industrial utility floor + walls + racks)
    const storageFloorMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.72, metalness: 0.05 });
    this.storageFloorMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 0.08, 1), storageFloorMat);
    this.storageFloorMesh.receiveShadow = true;
    this.storageCeilingMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 0.18, 1), this.ceilingMat);
    this.storageCeilingMesh.receiveShadow = true;
    this.storageBackWall = new THREE.Mesh(new THREE.BoxGeometry(1, 4.94, 0.16), this.wallMat);
    this.storageBackWall.castShadow = true;
    this.storageBackWall.receiveShadow = true;
    this.storageLeftWall = new THREE.Mesh(new THREE.BoxGeometry(0.16, 4.94, 1), this.wallMat);
    this.storageLeftWall.castShadow = true;
    this.storageLeftWall.receiveShadow = true;
    this.storageRightWall = new THREE.Mesh(new THREE.BoxGeometry(0.16, 4.94, 1), this.wallMat);
    this.storageRightWall.castShadow = true;
    this.storageRightWall.receiveShadow = true;
    this.storageFrontLeftWall = new THREE.Mesh(new THREE.BoxGeometry(1, 4.94, 0.16), this.wallMat);
    this.storageFrontLeftWall.receiveShadow = true;
    this.storageFrontRightWall = new THREE.Mesh(new THREE.BoxGeometry(1, 4.94, 0.16), this.wallMat);
    this.storageFrontRightWall.receiveShadow = true;
    this.wallMeshes.push(
      this.storageBackWall,
      this.storageLeftWall,
      this.storageRightWall,
      this.storageFrontLeftWall,
      this.storageFrontRightWall,
    );
    this.storageLight = new THREE.PointLight('#f8fafc', 3.4, 22, 0.9);
    this.basementStairLight = new THREE.PointLight('#f8fafc', 2.4, 15, 0.9);

    // Staff doorway trim & header sign
    const doorFrameMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.36, metalness: 0.6 });
    const jambL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.72, 0.22), doorFrameMat);
    jambL.position.set(-0.95, 1.36, 0);
    const jambR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.72, 0.22), doorFrameMat);
    jambR.position.set(0.95, 1.36, 0);
    const jambTop = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.1, 0.24), doorFrameMat);
    jambTop.position.set(0, 2.71, 0);
    const signCanvas = document.createElement('canvas');
    signCanvas.width = 512;
    signCanvas.height = 96;
    const sctx = signCanvas.getContext('2d');
    if (sctx) {
      sctx.fillStyle = '#0f172a';
      sctx.fillRect(0, 0, 512, 96);
      sctx.strokeStyle = '#38bdf8';
      sctx.lineWidth = 4;
      sctx.strokeRect(4, 4, 504, 88);
      sctx.fillStyle = '#f8fafc';
      sctx.font = '700 28px system-ui, sans-serif';
      sctx.textAlign = 'center';
      sctx.textBaseline = 'middle';
      sctx.fillText('STAFF ONLY · BACKROOM STORAGE', 256, 48);
    }
    const signTex = new THREE.CanvasTexture(signCanvas);
    signTex.colorSpace = THREE.SRGBColorSpace;
    const doorSign = new THREE.Mesh(
      new THREE.BoxGeometry(1.48, 0.28, 0.04),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.4 }),
    );
    doorSign.position.set(0, 2.94, 0.11);
    this.storageDoorHandle = createStorageDoorGroup(this.anisotropy, 1.82);
    this.backDoorFrameGroup.add(jambL, jambR, jambTop, doorSign, this.storageDoorHandle.group);
    this.interactables.push(this.storageDoorHandle.hitbox);

    this.leftInnerWall = new THREE.Mesh(new THREE.BoxGeometry(0.16, 4.94, 8.2), this.wallMat);
    this.leftInnerWall.castShadow = true;
    this.leftInnerWall.receiveShadow = true;
    this.wallMeshes.push(this.leftInnerWall);

    this.leftOuterWall = new THREE.Mesh(new THREE.BoxGeometry(0.08, 5.08, 8.4), this.exteriorMat);
    this.exteriorWallMeshes.push(this.leftOuterWall);

    this.rightInnerWall = new THREE.Mesh(new THREE.BoxGeometry(0.16, 4.94, 8.2), this.wallMat);
    this.rightInnerWall.castShadow = true;
    this.rightInnerWall.receiveShadow = true;
    this.wallMeshes.push(this.rightInnerWall);

    this.rightOuterWall = new THREE.Mesh(new THREE.BoxGeometry(0.08, 5.08, 8.4), this.exteriorMat);
    this.exteriorWallMeshes.push(this.rightOuterWall);

    this.scene.add(
      this.backInnerLeftWall,
      this.backInnerRightWall,
      this.backInnerLintel,
      this.backOuterLeftWall,
      this.backOuterRightWall,
      this.backOuterLintel,
      this.backDoorFrameGroup,
      this.storageFloorMesh,
      this.storageCeilingMesh,
      this.storageBackWall,
      this.storageLeftWall,
      this.storageRightWall,
      this.storageFrontLeftWall,
      this.storageFrontRightWall,
      this.storageLight,
      this.basementStairLight,
      this.storageRacksGroup,
      this.basementStairsGroup,
      this.upperBuildingGroup,
      this.upperFloorsGroup,
      this.leftInnerWall,
      this.leftOuterWall,
      this.rightInnerWall,
      this.rightOuterWall,
    );
    this.occlusionMeshes.push(
      this.backInnerLeftWall,
      this.backInnerRightWall,
      this.backInnerLintel,
      this.storageBackWall,
      this.storageLeftWall,
      this.storageRightWall,
      this.leftInnerWall,
      this.rightInnerWall,
    );

    const trimDarkMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.5, metalness: 0.2 });
    const trimCrownMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.6 });
    this.baseBack = new THREE.Mesh(new THREE.BoxGeometry(7.9, 0.14, 0.04), trimDarkMat);
    this.baseBackLeft = new THREE.Mesh(new THREE.BoxGeometry(7.9, 0.14, 0.04), trimDarkMat);
    this.baseLeft = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.14, 7.9), trimDarkMat);
    this.baseRight = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.14, 7.9), trimDarkMat);
    this.crownBack = new THREE.Mesh(new THREE.BoxGeometry(7.9, 0.1, 0.06), trimCrownMat);
    this.crownLeft = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, 7.9), trimCrownMat);
    this.crownRight = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, 7.9), trimCrownMat);
    this.scene.add(
      this.baseBack,
      this.baseBackLeft,
      this.baseLeft,
      this.baseRight,
      this.crownBack,
      this.crownLeft,
      this.crownRight,
    );

    // Scalable 5.0u Front Storefront Wings with framed multi-bay clear glass (subtle sky/street reflections)
    const frameMat = new THREE.MeshStandardMaterial({ color: '#1b222c', roughness: 0.36, metalness: 0.68, envMapIntensity: 0.45 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#b8d0e0',
      roughness: 0.08,
      metalness: 0.18,
      transparent: true,
      opacity: 0.19,
      depthWrite: false,
      envMapIntensity: 0.62,
    });

    const makeWing = () => {
      const knee = new THREE.Mesh(new THREE.BoxGeometry(1, 0.68, 0.2), this.exteriorMat);
      knee.castShadow = true;
      knee.receiveShadow = true;
      this.exteriorWallMeshes.push(knee);
      const sill = new THREE.Mesh(new THREE.BoxGeometry(1, 0.08, 0.28), frameMat);
      const header = new THREE.Mesh(new THREE.BoxGeometry(1, 0.1, 0.28), frameMat);
      const transom = new THREE.Mesh(new THREE.BoxGeometry(1, 0.07, 0.12), frameMat);
      const glass = new THREE.Mesh(new THREE.BoxGeometry(1, 3.05, 0.03), glassMat);
      const innerStile = new THREE.Mesh(new THREE.BoxGeometry(0.08, 3.12, 0.14), frameMat);
      const mullionA = new THREE.Mesh(new THREE.BoxGeometry(0.07, 3.12, 0.12), frameMat);
      const mullionB = new THREE.Mesh(new THREE.BoxGeometry(0.07, 3.12, 0.12), frameMat);
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.16, 5.0, 0.28), frameMat);
      col.castShadow = true;
      this.scene.add(knee, sill, header, transom, glass, innerStile, mullionA, mullionB, col);
      this.occlusionMeshes.push(knee, sill, header, transom, innerStile, mullionA, mullionB, col);
      return { knee, sill, header, transom, glass, innerStile, mullionA, mullionB, col };
    };

    const lw = makeWing();
    this.leftKnee = lw.knee;
    this.leftSill = lw.sill;
    this.leftHeader = lw.header;
    this.leftTransom = lw.transom;
    this.leftGlass = lw.glass;
    this.leftInnerStile = lw.innerStile;
    this.leftMullionA = lw.mullionA;
    this.leftMullionB = lw.mullionB;
    this.leftCornerCol = lw.col;

    const rw = makeWing();
    this.rightKnee = rw.knee;
    this.rightSill = rw.sill;
    this.rightHeader = rw.header;
    this.rightTransom = rw.transom;
    this.rightGlass = rw.glass;
    this.rightInnerStile = rw.innerStile;
    this.rightMullionA = rw.mullionA;
    this.rightMullionB = rw.mullionB;
    this.rightCornerCol = rw.col;

    // Doorway jamb columns (fixed at x = ±1.1, 5.0u tall)
    [-1.1, 1.1].forEach((cx) => {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.14, 5.0, 0.26), frameMat);
      col.position.set(cx, 2.5, 4.02);
      col.castShadow = true;
      this.scene.add(col);
    });

    this.lintelMesh = new THREE.Mesh(new THREE.BoxGeometry(8.4, 1.24, 0.36), this.exteriorMat);
    this.lintelMesh.position.set(0, 4.44, 4.05);
    this.lintelMesh.castShadow = true;
    this.exteriorWallMeshes.push(this.lintelMesh);
    this.scene.add(this.lintelMesh);

    const canopyMat = new THREE.MeshStandardMaterial({ color: '#23423f', roughness: 0.6, metalness: 0.2 });
    const canopyTrimMat = new THREE.MeshStandardMaterial({ color: '#dedad0', roughness: 0.5 });
    this.canopyMesh = new THREE.Mesh(new THREE.BoxGeometry(8.15, 0.09, 1.08), canopyMat);
    this.canopyMesh.position.set(0, 3.65, 4.55);
    this.canopyMesh.rotation.x = 0.14;
    this.canopyMesh.castShadow = true;
    this.canopyValanceMesh = new THREE.Mesh(new THREE.BoxGeometry(8.16, 0.16, 0.04), canopyTrimMat);
    this.canopyValanceMesh.position.set(0, 3.53, 5.06);
    this.scene.add(this.canopyMesh, this.canopyValanceMesh);

    [-4.2, -1.15, 1.15, 4.2].forEach((rx) => {
      const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.85), frameMat);
      bracket.position.set(rx, 3.56, 4.5);
      bracket.rotation.x = 0.14;
      this.scene.add(bracket);
    });

    const sconceBulbMat = new THREE.MeshBasicMaterial({ color: '#fde6ad' });
    [-1.12, 1.12].forEach((sx) => {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.26, 0.12), frameMat);
      box.position.set(sx, 2.55, 4.18);
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.18, 0.04), sconceBulbMat);
      lens.position.set(sx, 2.55, 4.23);
      this.scene.add(box, lens);
    });

    this.signboardMesh = new THREE.Mesh(
      new THREE.BoxGeometry(5.8, 1.04, 0.14),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.38 }),
    );
    this.signboardMesh.position.set(0, 4.44, 4.28);
    this.scene.add(this.signboardMesh);

    const exitSign = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.22, 0.06),
      new THREE.MeshBasicMaterial({ color: '#1b4d33' }),
    );
    exitSign.position.set(0, 3.74, 3.88);
    const doorSensorHousing = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.08, 0.12), frameMat);
    doorSensorHousing.position.set(0, 3.62, 4.14);
    const doorSensorLens = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.035, 0.025),
      new THREE.MeshBasicMaterial({ color: '#0f172a' }),
    );
    doorSensorLens.position.set(0, 3.6, 4.2);
    const doorSensorLed = new THREE.Mesh(
      new THREE.SphereGeometry(0.012, 6, 6),
      new THREE.MeshBasicMaterial({ color: '#22c55e' }),
    );
    doorSensorLed.position.set(0.18, 3.62, 4.205);
    this.scene.add(exitSign, doorSensorHousing, doorSensorLens, doorSensorLed);

    // Dynamic 5-Story Brick VEXARO Building Superstructure, Interior Upper Floors & Fire Escape
    // Built and updated cleanly inside applyHallAndStorageGeometry() per hallTier & upperFloorTier.

    // Automatic Sliding Double Glass Entrance Doors with full perimeter aluminum stiles
    const makeSlidingDoorLeaf = (closedCenterX: number, handleSide: number) => {
      const panel = new THREE.Group();
      panel.position.set(closedCenterX, 0.06, 4.02);
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.94, 3.3, 0.03), glassMat);
      leaf.position.set(0, 1.725, 0);
      const topBar = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.1, 0.07), frameMat);
      topBar.position.set(0, 3.4, 0);
      const botBar = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.14, 0.07), frameMat);
      botBar.position.set(0, 0.07, 0);
      const leftStile = new THREE.Mesh(new THREE.BoxGeometry(0.05, 3.42, 0.07), frameMat);
      leftStile.position.set(-0.485, 1.725, 0);
      const rightStile = new THREE.Mesh(new THREE.BoxGeometry(0.05, 3.42, 0.07), frameMat);
      rightStile.position.set(0.485, 1.725, 0);
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.55, 8), frameMat);
      handle.position.set(handleSide * 0.36, 1.24, 0.055);
      panel.add(leaf, topBar, botBar, leftStile, rightStile, handle);
      this.scene.add(panel);
      return panel;
    };
    this.doorLeftPivot = makeSlidingDoorLeaf(-0.52, 1);
    this.doorRightPivot = makeSlidingDoorLeaf(0.52, -1);

    this.openSignMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.24, 0.03),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 }),
    );
    this.openSignMesh.position.set(0.0, 1.56, 0.05);
    this.doorRightPivot.add(this.openSignMesh);

    this.openSignHitbox = new THREE.Mesh(
      new THREE.BoxGeometry(0.88, 0.88, 0.5),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    this.openSignHitbox.position.set(0.0, 1.56, 0.05);
    this.openSignHitbox.userData = { interactType: 'open_sign' };
    this.openSignHitbox.layers.set(1);
    this.doorRightPivot.add(this.openSignHitbox);
    this.interactables.push(this.openSignHitbox);

    // Shopping Basket Stack near entrance (x = -3.2, z = 3.3) & Caution Wet Floor Sign
    const basketStand = new THREE.Mesh(
      new THREE.BoxGeometry(0.48, 0.14, 0.36),
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.4, metalness: 0.5 }),
    );
    basketStand.position.set(-3.2, 0.07, 3.3);
    this.scene.add(basketStand);
    this.occlusionMeshes.push(basketStand);
    for (let i = 0; i < 4; i++) {
      const b = createBasketMesh('#8a2b30');
      b.position.set(-3.2, 0.14 + i * 0.075, 3.3);
      this.scene.add(b);
    }

    const wetSign = createWetFloorSignGroup(this.anisotropy);
    wetSign.position.set(-2.35, 0.06, 3.55);
    wetSign.rotation.y = 0.45;
    this.scene.add(wetSign);

    // Storefront Promo Signboard near entrance right (x = 1.95, z = 3.35)
    this.promoBoardHandle = createPromoBoardGroup(
      this.shopState.shopName,
      this.shopState.activePromo ?? null,
      this.anisotropy,
    );
    this.promoBoardHandle.group.position.set(1.95, 0.06, 3.35);
    this.promoBoardHandle.group.rotation.y = -0.26;
    this.scene.add(this.promoBoardHandle.group);
    this.interactables.push(this.promoBoardHandle.hitbox);
    this.occlusionMeshes.push(this.promoBoardHandle.group);
    this.syncPromoBoardVisual();

    // Exterior AC Unit & Sidewalk Bin (positioned dynamically per hall tier)
    this.acBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.72, 0.86),
      new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.45, metalness: 0.35 }),
    );
    this.acBody.castShadow = true;
    this.acFan = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.24, 0.04, 14),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.5 }),
    );
    this.acFan.rotation.z = Math.PI / 2;
    this.scene.add(this.acBody, this.acFan);

    this.binBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.2, 0.72, 12),
      new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.35, metalness: 0.6 }),
    );
    this.binBody.castShadow = true;
    this.binTop = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.24, 0.08, 12),
      new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.4 }),
    );
    this.scene.add(this.binBody, this.binTop);

    // Outdoor Box Recycling Dumpster on sidewalk right side
    const dumpster = createOutdoorDumpsterGroup();
    dumpster.position.copy(this.dumpsterPos);
    const dumpsterHitbox = new THREE.Mesh(
      new THREE.BoxGeometry(1.85, 1.35, 1.3),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    dumpsterHitbox.position.set(0, 0.68, 0);
    dumpsterHitbox.userData = { interactType: 'dumpster' };
    dumpsterHitbox.layers.set(1);
    dumpster.add(dumpsterHitbox);
    this.interactables.push(dumpsterHitbox);
    this.occlusionMeshes.push(dumpster);
    this.scene.add(dumpster);

    // Urban road micro-detailing: storm drain grates, pedestrian bollards & utility poles with overhead cables
    [-12.5, -3.5, 4.5, 13.5].forEach((gx) => {
      const drain = createStormDrainGrateGroup();
      drain.position.set(gx, 0.015, 9.65);
      this.scene.add(drain);
    });
    [-6.6, -3.8, 3.8, 6.6].forEach((bx) => {
      const bollard = createSidewalkBollardGroup();
      bollard.position.set(bx, this.sidewalkTopY, 8.85);
      this.scene.add(bollard);
      this.exteriorStaticColliders.push({ minX: bx - 0.16, maxX: bx + 0.16, minZ: 8.85 - 0.16, maxZ: 8.85 + 0.16 });
    });
    const poleXs = [-38, -24, -8, 8, 24, 38];
    poleXs.forEach((px, idx) => {
      const pole = createUtilityPoleGroup();
      pole.position.set(px, 0.06, 18.88);
      this.scene.add(pole);
      this.exteriorStaticColliders.push({ minX: px - 0.22, maxX: px + 0.22, minZ: 18.88 - 0.22, maxZ: 18.88 + 0.22 });
      if (idx > 0) {
        const prevX = poleXs[idx - 1];
        [-0.62, 0.62].forEach((oz) => {
          const wire = createCatenaryWire(
            new THREE.Vector3(prevX, 7.28, 18.88 + oz),
            new THREE.Vector3(px, 7.28, 18.88 + oz),
            0.52,
          );
          this.scene.add(wire);
        });
      }
    });

    this.scene.add(this.ceilingFixturesGroup);
    this.scene.add(this.decorGroup);
    this.scene.add(this.departmentSignsGroup);
    this.scene.add(this.cctvGroup);
    this.scene.add(this.mallZonesGroup);

    this.lightSwitchHandle = createWallLightSwitchGroup();
    this.scene.add(this.lightSwitchHandle.group);
    this.interactables.push(this.lightSwitchHandle.hitbox);

    this.buildExteriorNeighborhood();

    const truckBuilt = createDeliveryTruckGroup(this.anisotropy);
    this.truckGroup = truckBuilt.group;
    this.truckHazardMats = truckBuilt.hazardMats;
    this.truckBrakeMats = truckBuilt.brakeMats;
    this.truckWheels = truckBuilt.wheels;
    this.truckGroup.position.set(-40, this.roadTopY, 10.6);
    this.truckGroup.rotation.y = 0;
    this.truckGroup.visible = false;
    this.scene.add(this.truckGroup);

    // Bus stop lane bay + weathered traffic stop lines + T-junction Traffic Signals
    const busBayMat = new THREE.MeshStandardMaterial({
      color: '#3a2f32',
      roughness: 0.9,
      transparent: true,
      opacity: 0.5,
    });
    const busBay = new THREE.Mesh(new THREE.PlaneGeometry(8.2, 2.0), busBayMat);
    busBay.rotation.x = -Math.PI / 2;
    busBay.position.set(17.5, this.roadTopY + 0.006, 10.55);
    busBay.receiveShadow = true;
    this.scene.add(busBay);

    const stopBarMat = new THREE.MeshStandardMaterial({ color: '#cbc7be', roughness: 0.88 });
    const stopBarEast = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 4.2), stopBarMat);
    stopBarEast.rotation.x = -Math.PI / 2;
    stopBarEast.position.set(-43.0, this.roadTopY + 0.007, 11.7);
    stopBarEast.receiveShadow = true;
    const stopBarWest = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 4.2), stopBarMat);
    stopBarWest.rotation.x = -Math.PI / 2;
    stopBarWest.position.set(43.0, this.roadTopY + 0.007, 16.1);
    stopBarWest.receiveShadow = true;
    this.scene.add(stopBarEast, stopBarWest);

    const sigEast = createTrafficSignalGroup();
    sigEast.group.position.set(-44.2, this.sidewalkTopY, 8.95);
    sigEast.group.rotation.y = 0;
    const sigWest = createTrafficSignalGroup();
    sigWest.group.position.set(44.2, this.sidewalkTopY, 18.85);
    sigWest.group.rotation.y = Math.PI;
    this.scene.add(sigEast.group, sigWest.group);
    this.trafficSignals.push(sigEast, sigWest);
    this.exteriorStaticColliders.push(
      { minX: -44.2 - 0.22, maxX: -44.2 + 0.22, minZ: 8.95 - 0.22, maxZ: 8.95 + 0.22 },
      { minX: 44.2 - 0.22, maxX: 44.2 + 0.22, minZ: 18.85 - 0.22, maxZ: 18.85 + 0.22 },
    );

    // Interactive Cleaning Broom Stand mounted on rear wall near staff archway
    this.broomStandHandle = createBroomStandGroup();
    this.scene.add(this.broomStandHandle.group);
    this.interactables.push(this.broomStandHandle.hitbox);

    this.applyHallAndStorageGeometry(
      this.shopState.hallTier,
      this.shopState.storageTier ?? 1,
      this.shopState.upperFloorTier ?? 1,
    );
    this.initStreetPedestrians();
  }

  private buildExteriorNeighborhood(): void {
    // Connected multi-story city buildings framing main street, side avenues, and both T-junction ends
    const bldgConfigs: Array<{
      x: number;
      z: number;
      w: number;
      h: number;
      d: number;
      color: string;
      style: 'stucco' | 'brick' | 'cladding';
      awningColor: string;
      rotY?: number;
    }> = [
      // Left urban block row (unified heritage brick, weathered limestone & slate-charcoal palette)
      { x: -19.2, z: -3.5, w: 9.5, h: 10.5, d: 13.5, color: '#946150', style: 'brick', awningColor: '#3b2d2c' },
      { x: -29.7, z: -4.0, w: 10.5, h: 13.0, d: 14.0, color: '#6b7580', style: 'cladding', awningColor: '#2b3440' },
      { x: -40.2, z: -3.5, w: 9.8, h: 11.4, d: 13.5, color: '#a3998b', style: 'stucco', awningColor: '#2d3f3a' },
      // Right urban block row
      { x: 19.2, z: -3.5, w: 9.5, h: 11.2, d: 13.5, color: '#707b87', style: 'cladding', awningColor: '#2d3f3a' },
      { x: 29.7, z: -4.0, w: 10.5, h: 14.0, d: 14.0, color: '#8f5747', style: 'brick', awningColor: '#3b2d2c' },
      { x: 40.2, z: -3.5, w: 9.8, h: 12.0, d: 13.5, color: '#9f9689', style: 'stucco', awningColor: '#2b3440' },
      // Rear backdrop block behind store & expandable backroom (z <= -31 -> maxZ <= -26)
      { x: -22, z: -31.0, w: 16, h: 14.5, d: 10, color: '#65707c', style: 'cladding', awningColor: '#2b3440' },
      { x: -3, z: -32.0, w: 18, h: 17.0, d: 10, color: '#a3998b', style: 'stucco', awningColor: '#2d3f3a' },
      { x: 17, z: -31.0, w: 17, h: 13.5, d: 10, color: '#8f5747', style: 'brick', awningColor: '#3b2d2c' },
      { x: 35, z: -31.0, w: 16, h: 14.0, d: 10, color: '#707b87', style: 'cladding', awningColor: '#2b3440' },
      // Across the street storefront row (z > 22)
      { x: -40, z: 27.5, w: 11.5, h: 11.0, d: 10, color: '#8f5747', style: 'brick', awningColor: '#3b2d2c' },
      { x: -26, z: 27.5, w: 14, h: 11.5, d: 10, color: '#a3998b', style: 'stucco', awningColor: '#2d3f3a' },
      { x: -10, z: 27.5, w: 14, h: 13.0, d: 10, color: '#65707c', style: 'cladding', awningColor: '#2b3440' },
      { x: 7, z: 27.5, w: 15, h: 15.0, d: 10, color: '#946150', style: 'brick', awningColor: '#3b2d2c' },
      { x: 24, z: 27.5, w: 15, h: 12.0, d: 10, color: '#9c9286', style: 'stucco', awningColor: '#2d3f3a' },
      { x: 39.5, z: 27.5, w: 12, h: 12.8, d: 10, color: '#707b87', style: 'cladding', awningColor: '#2b3440' },
      // End-of-street buildings facing the left T-junction (x = -63.8, facing +X)
      { x: -63.8, z: -3.5, w: 13.5, h: 13.2, d: 10, color: '#8f5747', style: 'brick', awningColor: '#3b2d2c', rotY: Math.PI / 2 },
      { x: -63.8, z: 11.5, w: 14.5, h: 15.2, d: 10, color: '#6b7580', style: 'cladding', awningColor: '#2d3f3a', rotY: Math.PI / 2 },
      { x: -63.8, z: 26.5, w: 13.5, h: 12.4, d: 10, color: '#a3998b', style: 'stucco', awningColor: '#2b3440', rotY: Math.PI / 2 },
      // End-of-street buildings facing the right T-junction (x = +63.8, facing -X)
      { x: 63.8, z: -3.5, w: 13.5, h: 13.8, d: 10, color: '#65707c', style: 'cladding', awningColor: '#2b3440', rotY: -Math.PI / 2 },
      { x: 63.8, z: 11.5, w: 14.5, h: 16.0, d: 10, color: '#946150', style: 'brick', awningColor: '#3b2d2c', rotY: -Math.PI / 2 },
      { x: 63.8, z: 26.5, w: 13.5, h: 12.2, d: 10, color: '#9c9286', style: 'stucco', awningColor: '#2d3f3a', rotY: -Math.PI / 2 },
    ];

    const winTex = createCityWindowTexture(this.anisotropy);
    this.cityWindowNightMat = new THREE.MeshStandardMaterial({
      map: winTex.map,
      emissiveMap: winTex.emissiveMap,
      color: 0xffffff,
      emissive: '#e6a84c',
      emissiveIntensity: 0.12,
      roughness: 0.14,
      metalness: 0.48,
      envMapIntensity: 0.72,
    });
    const winFrameMat = new THREE.MeshStandardMaterial({ color: '#aba499', roughness: 0.76 });

    // Collect window panes into InstancedMeshes for low draw calls
    const windowMatrices: THREE.Matrix4[] = [];
    const sillMatrices: THREE.Matrix4[] = [];
    const dummy = new THREE.Object3D();

    const neighborShops: Array<[string, string, string, string]> = [
      ['ROASTERY CAFE', 'ESPRESSO & PASTRY', '#24201e', '#b88644'],
      ['CITY PHARMACY', 'HEALTH & WELLNESS', '#16202a', '#4e806b'],
      ['ARTISAN BAKERY', 'SOURDOUGH DAILY', '#331c10', '#b3764b'],
      ['URBAN BOOKS', 'PRINT & STATIONERY', '#1e2436', '#6d8aab'],
      ['FRESH FLORIST', 'BOUQUETS & PLANTS', '#1a3625', '#689970'],
      ['METRO EXPRESS', 'NEWS & COFFEE', '#1e2630', '#638aa6'],
      ['BISTRO 24', 'WARM KITCHEN', '#331d1d', '#a86565'],
      ['OPTIC STUDIO', 'EYEWEAR GALLERY', '#192438', '#688ead'],
    ];
    const beltMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.72 });

    bldgConfigs.forEach((cfg, bIdx) => {
      const rotY = cfg.rotY ?? 0;
      const bldgGroup = new THREE.Group();
      bldgGroup.position.set(cfg.x, 0, cfg.z);
      bldgGroup.rotation.y = rotY;

      const tex = createFacadeTexture(cfg.color, cfg.style, this.anisotropy, 3, 3);
      const mat = new THREE.MeshStandardMaterial({
        map: tex.map,
        bumpMap: tex.bumpMap,
        roughnessMap: tex.roughnessMap,
        bumpScale: 0.02,
        color: 0xffffff,
        roughness: 1.0,
      });
      const bldg = new THREE.Mesh(new THREE.BoxGeometry(cfg.w, cfg.h, cfg.d), mat);
      bldg.position.set(0, cfg.h / 2, 0);
      bldg.receiveShadow = true;
      bldgGroup.add(bldg);

      const rotatedQuarter = Math.abs(Math.abs(rotY) - Math.PI / 2) < 0.1;
      const halfSpanX = (rotatedQuarter ? cfg.d : cfg.w) / 2 + 0.12;
      const halfSpanZ = (rotatedQuarter ? cfg.w : cfg.d) / 2 + 0.12;
      this.exteriorStaticColliders.push({
        minX: cfg.x - halfSpanX,
        maxX: cfg.x + halfSpanX,
        minZ: cfg.z - halfSpanZ,
        maxZ: cfg.z + halfSpanZ,
      });

      const belt = new THREE.Mesh(new THREE.BoxGeometry(cfg.w + 0.18, 0.14, cfg.d + 0.18), beltMat);
      belt.position.set(0, 3.02, 0);
      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(cfg.w + 0.3, 0.34, cfg.d + 0.3),
        new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.7 }),
      );
      trim.position.set(0, cfg.h + 0.17, 0);
      const roofTank = createRooftopWaterTankGroup();
      roofTank.position.set(1.4, cfg.h + 0.34, -1.1);
      bldgGroup.add(belt, trim, roofTank);
      if (bIdx % 2 === 0) {
        const hvac = createRooftopHvacUnitGroup();
        hvac.position.set(-1.8, cfg.h + 0.34, 0.9);
        bldgGroup.add(hvac);
      }

      const faceDir = rotY !== 0 ? 1 : cfg.z < 12 ? 1 : -1;
      const localFaceZ = faceDir * (cfg.d / 2 + 0.03);
      const cols = Math.max(2, Math.floor(cfg.w / 2.6));
      const floors = Math.max(2, Math.floor((cfg.h - 2.6) / 2.5));
      bldgGroup.updateMatrixWorld(true);
      for (let f = 0; f < floors; f++) {
        const wy = 3.6 + f * 2.5;
        for (let c = 0; c < cols; c++) {
          const wx = -((cols - 1) * 2.2) / 2 + c * 2.2;
          const sillWorld = new THREE.Vector3(wx, wy - 0.68, localFaceZ).applyAxisAngle(
            new THREE.Vector3(0, 1, 0),
            rotY,
          );
          dummy.position.set(cfg.x + sillWorld.x, sillWorld.y, cfg.z + sillWorld.z);
          dummy.rotation.set(0, rotY, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          sillMatrices.push(dummy.matrix.clone());

          const winWorld = new THREE.Vector3(wx, wy, localFaceZ).applyAxisAngle(
            new THREE.Vector3(0, 1, 0),
            rotY,
          );
          dummy.position.set(cfg.x + winWorld.x, winWorld.y, cfg.z + winWorld.z);
          dummy.updateMatrix();
          windowMatrices.push(dummy.matrix.clone());

          // Architectural balconies and outdoor AC condenser units on selected upper-floor bays
          if (f === 1 && c === 1 && bIdx < 16) {
            const balcony = createBuildingBalconyGroup(1.85);
            balcony.position.set(wx, wy - 0.72, localFaceZ);
            if (faceDir < 0) balcony.rotation.y = Math.PI;
            bldgGroup.add(balcony);
          } else if (f === 0 && c === cols - 1) {
            const wallAc = createWallAcUnitGroup();
            wallAc.position.set(wx + 0.88, wy - 0.42, localFaceZ);
            if (faceDir < 0) wallAc.rotation.y = Math.PI;
            bldgGroup.add(wallAc);
          }
        }
      }

      // Ground-floor retail storefronts on front, across-street & end-of-street blocks
      if (cfg.z > -10 || rotY !== 0) {
        const [brand, sub, bgHex, accHex] = neighborShops[bIdx % neighborShops.length];
        const storefront = createNeighborStorefrontGroup(
          brand,
          sub,
          Math.min(cfg.w * 0.74, 7.6),
          bgHex,
          accHex,
          this.anisotropy,
        );
        storefront.position.set(0, 0.06, faceDir * (cfg.d / 2));
        if (faceDir < 0) storefront.rotation.y = Math.PI;
        bldgGroup.add(storefront);
      }

      const shopAwning = new THREE.Mesh(
        new THREE.BoxGeometry(cfg.w * 0.68, 0.12, 0.72),
        new THREE.MeshStandardMaterial({ color: cfg.awningColor, roughness: 0.65 }),
      );
      shopAwning.position.set(0, 2.2, faceDir * (cfg.d / 2 + 0.36));
      bldgGroup.add(shopAwning);
      this.scene.add(bldgGroup);
    });

    // Two-story neighborhood residential houses with pitched roofs, porches & stone walls at street ends
    const houseConfigs: Array<{
      x: number;
      z: number;
      rotY: number;
      wall: string;
      roof: string;
    }> = [
      { x: -62.5, z: -16.5, rotY: Math.PI / 2, wall: '#a89f93', roof: '#3b2d2c' },
      { x: -62.5, z: 37.5, rotY: Math.PI / 2, wall: '#9f9689', roof: '#2b3440' },
      { x: 62.5, z: -16.5, rotY: -Math.PI / 2, wall: '#78828d', roof: '#3d352e' },
      { x: 62.5, z: 37.5, rotY: -Math.PI / 2, wall: '#a3998b', roof: '#2b3440' },
      { x: -39.5, z: -26.5, rotY: 0, wall: '#966250', roof: '#3b2d2c' },
      { x: 48.0, z: -26.5, rotY: 0, wall: '#7d8690', roof: '#2d3f3a' },
    ];
    houseConfigs.forEach((hc) => {
      const house = createNeighborhoodHouseGroup(
        9.4,
        7.8,
        hc.wall,
        hc.roof,
        this.cityWindowNightMat!,
        this.anisotropy,
      );
      house.position.set(hc.x, 0.04, hc.z);
      house.rotation.y = hc.rotY;
      this.scene.add(house);
      const rotated = Math.abs(Math.abs(hc.rotY) - Math.PI / 2) < 0.1;
      const hx = (rotated ? 7.8 : 9.4) * 0.5 + 0.5;
      const hz = (rotated ? 9.4 : 7.8) * 0.5 + 0.5;
      this.exteriorStaticColliders.push({
        minX: hc.x - hx,
        maxX: hc.x + hx,
        minZ: hc.z - hz,
        maxZ: hc.z + hz,
      });
    });

    if (windowMatrices.length > 0) {
      const winInst = new THREE.InstancedMesh(
        new THREE.BoxGeometry(1.06, 1.28, 0.06),
        this.cityWindowNightMat,
        windowMatrices.length,
      );
      const sillInst = new THREE.InstancedMesh(
        new THREE.BoxGeometry(1.22, 0.11, 0.12),
        winFrameMat,
        sillMatrices.length,
      );
      windowMatrices.forEach((m, idx) => winInst.setMatrixAt(idx, m));
      sillMatrices.forEach((m, idx) => sillInst.setMatrixAt(idx, m));
      winInst.computeBoundingSphere();
      sillInst.computeBoundingSphere();
      this.scene.add(winInst, sillInst);
    }

    // Distant city skyline silhouettes for horizon enclosure on all 4 sides
    const skylineMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.88 });
    [-58, -42, -26, -10, 8, 24, 42, 58].forEach((sx, i) => {
      const sh = 18 + (i % 3) * 7;
      const tower = new THREE.Mesh(new THREE.BoxGeometry(12, sh, 10), skylineMat);
      tower.position.set(sx, sh / 2, 46 + (i % 2) * 5);
      const backTower = tower.clone();
      backTower.position.set(sx, sh / 2, -46 - (i % 2) * 5);
      this.scene.add(tower, backTower);
    });
    [-28, -8, 12, 32].forEach((sz, i) => {
      const sh = 19 + (i % 3) * 6;
      const westTower = new THREE.Mesh(new THREE.BoxGeometry(10, sh, 13), skylineMat);
      westTower.position.set(-79 - (i % 2) * 4, sh / 2, sz);
      const eastTower = westTower.clone();
      eastTower.position.set(79 + (i % 2) * 4, sh / 2, sz);
      this.scene.add(westTower, eastTower);
    });

    // Instanced organic street trees (planters, flared trunks + non-spherical alpha leaf crowns) + atmospheric particles
    const barkTex = createBarkTexture(this.anisotropy);
    const treeLeafTex = createLeafCardTexture(this.anisotropy, 'tree');
    const shrubLeafTex = createLeafCardTexture(this.anisotropy, 'shrub');

    const treePositions: Array<[number, number, number]> = [
      [-13.2, 7.6, 1.18],
      [13.2, 7.6, 1.24],
      [-21.5, 7.6, 1.14],
      [21.5, 7.6, 1.18],
      [-32.5, 7.6, 1.2],
      [32.5, 7.6, 1.15],
      [-43.5, 7.6, 1.18],
      [43.5, 7.6, 1.18],
      [-35.0, 19.8, 1.18],
      [-17.5, 19.8, 1.22],
      [-5.5, 19.8, 1.14],
      [6.5, 19.8, 1.2],
      [18.5, 19.8, 1.16],
      [35.0, 19.8, 1.18],
      [-56.5, 2.0, 1.22],
      [-56.5, 24.5, 1.18],
      [56.5, 2.0, 1.2],
      [56.5, 24.5, 1.22],
    ];
    const treeSpecs: TreeInstanceSpec[] = treePositions.map(([tx, tz, sc], idx) => {
      this.exteriorStaticColliders.push({
        minX: tx - 0.35 * sc,
        maxX: tx + 0.35 * sc,
        minZ: tz - 0.35 * sc,
        maxZ: tz + 0.35 * sc,
      });
      return {
        x: tx,
        y: this.sidewalkTopY,
        z: tz,
        scale: sc,
        rotY: idx * 1.37,
      };
    });
    try {
      this.foliageAndParticles = new FoliageAndParticlesSystem(
        this.scene,
        treeSpecs,
        barkTex.map,
        barkTex.bumpMap,
        treeLeafTex,
        this.sidewalkTopY,
        this.roadTopY,
      );
    } catch (err) {
      console.error('FoliageAndParticlesSystem init error:', err);
      this.foliageAndParticles = null;
    }

    // Sidewalk planter shrubs flanking the storefront & neighboring cafe bays
    [
      [-3.1, 4.7, 1.75],
      [3.1, 4.7, 1.75],
      [-8.4, 4.7, 2.2],
      [8.4, 4.7, 2.2],
      [-15.2, 4.75, 1.65],
      [15.2, 4.75, 1.65],
    ].forEach(([sx, sz, sw], idx) => {
      const shrub = createSidewalkShrubGroup(shrubLeafTex, sw, idx * 1.1);
      shrub.group.position.set(sx, this.sidewalkTopY, sz);
      this.scene.add(shrub.group);
      this.occlusionMeshes.push(shrub.group);
      this.windSwayTargets.push(...shrub.swayTargets);
      this.exteriorStaticColliders.push({
        minX: sx - sw * 0.52,
        maxX: sx + sw * 0.52,
        minZ: sz - 0.48,
        maxZ: sz + 0.48,
      });
    });

    // Outdoor Cafe Tables, Chairs & Umbrellas along neighborhood cafe & bistro promenade
    const cafeSpecs: Array<{ x: number; z: number; color: string; umbrella: boolean }> = [
      { x: -17.4, z: 6.35, color: '#2d3f3a', umbrella: true },
      { x: -20.6, z: 6.35, color: '#4d3b31', umbrella: true },
      { x: -28.6, z: 6.35, color: '#2b3440', umbrella: true },
      { x: 17.4, z: 6.35, color: '#2d3f3a', umbrella: true },
      { x: 20.6, z: 6.35, color: '#4d2c28', umbrella: true },
      { x: 28.6, z: 6.35, color: '#39414a', umbrella: true },
    ];
    cafeSpecs.forEach((cf) => {
      const cafeSet = createOutdoorCafeSetGroup(cf.color, cf.umbrella);
      cafeSet.position.set(cf.x, this.sidewalkTopY, cf.z);
      const bulbMats = cafeSet.userData.cafeBulbMats as THREE.MeshStandardMaterial[] | undefined;
      if (bulbMats) {
        this.cafeLightMats.push(...bulbMats);
      }
      this.scene.add(cafeSet);
      this.occlusionMeshes.push(cafeSet);
      this.exteriorStaticColliders.push({
        minX: cf.x - 0.92,
        maxX: cf.x + 0.92,
        minZ: cf.z - 0.52,
        maxZ: cf.z + 0.52,
      });
    });

    [-20.5, 20.5].forEach((cx) => {
      const cafeLight = new THREE.PointLight('#ffba66', 0, 12, 1.45);
      cafeLight.position.set(cx, 2.35, 6.45);
      this.scene.add(cafeLight);
      this.cafeTerraceLights.push(cafeLight);
    });

    // City streetlamps along sidewalk curb
    [-38.0, -27.5, -16.0, -7.2, 7.2, 16.0, 27.5, 38.0].forEach((lx) => {
      const lamp = createStreetLampGroup();
      lamp.group.position.set(lx, 0.06, 8.75);
      this.streetLampBulbs.push(lamp.bulbMat);
      this.scene.add(lamp.group);
      this.exteriorStaticColliders.push({ minX: lx - 0.18, maxX: lx + 0.18, minZ: 8.75 - 0.18, maxZ: 8.75 + 0.18 });
    });

    // City benches & sidewalk trash bins
    [-25.5, -9.5, 9.5, 25.5].forEach((bx) => {
      const bench = createCityBenchGroup();
      bench.position.set(bx, 0.06, 7.95);
      this.scene.add(bench);
      this.exteriorStaticColliders.push({ minX: bx - 0.85, maxX: bx + 0.85, minZ: 7.95 - 0.35, maxZ: 7.95 + 0.35 });
    });
    [-22.0, -5.8, 11.4, 28.5].forEach((tx) => {
      const bin = createCityTrashBinGroup();
      bin.position.set(tx, 0.06, 8.4);
      this.scene.add(bin);
      this.exteriorStaticColliders.push({ minX: tx - 0.25, maxX: tx + 0.25, minZ: 8.4 - 0.25, maxZ: 8.4 + 0.25 });
    });

    // Reflective sidewalk street signposts along curb
    const pSign = createStreetSignpostGroup('P', '#23426e', this.anisotropy);
    pSign.position.set(-11.8, 0.06, 8.95);
    const speedSign = createStreetSignpostGroup('20', '#8c2d2d', this.anisotropy);
    speedSign.position.set(11.8, 0.06, 8.95);
    this.scene.add(pSign, speedSign);
    this.exteriorStaticColliders.push(
      { minX: -11.8 - 0.14, maxX: -11.8 + 0.14, minZ: 8.95 - 0.14, maxZ: 8.95 + 0.14 },
      { minX: 11.8 - 0.14, maxX: 11.8 + 0.14, minZ: 8.95 - 0.14, maxZ: 8.95 + 0.14 },
    );

    // Animated passing urban traffic across realistic .glb / sculpted multi-type vehicles
    const trafficSpecs: Array<{
      x: number;
      laneZ: number;
      dir: 1 | -1;
      speed: number;
      color: string;
      variant: TrafficVehicleVariant;
    }> = [
      { x: -26, laneZ: 12.75, dir: 1, speed: 6.4, color: '#c4c9cf', variant: 'van' },
      { x: 10, laneZ: 12.75, dir: 1, speed: 7.4, color: '#243447', variant: 'sedan' },
      { x: 26, laneZ: 15.1, dir: -1, speed: 6.8, color: '#59282c', variant: 'suv' },
      { x: -12, laneZ: 15.1, dir: -1, speed: 5.9, color: '#78695a', variant: 'hatchback' },
      { x: -40, laneZ: 10.6, dir: 1, speed: 8.4, color: '#394a3f', variant: 'scooter' },
    ];
    trafficSpecs.forEach((spec) => {
      const car = createTrafficVehicleGroup(spec.color, spec.variant, this.anisotropy);
      car.group.position.set(spec.x, this.roadTopY, spec.laneZ);
      car.group.rotation.y = spec.dir === 1 ? 0 : Math.PI;
      this.scene.add(car.group);
      this.cityTraffic.push({
        group: car.group,
        headlightMats: car.headlightMats,
        wheels: car.wheels,
        wheelRadius: spec.variant === 'scooter' ? 0.24 : spec.variant === 'van' || spec.variant === 'suv' ? 0.35 : 0.31,
        laneZ: spec.laneZ,
        dir: spec.dir,
        speed: spec.speed,
      });
    });

    // Stationary parked vehicles in opposite-curb parking bays (clear of active driving lanes)
    const parkedLineMat = new THREE.MeshStandardMaterial({ color: '#cbc7be', roughness: 0.88 });
    const parkedSpecs: Array<{ x: number; z: number; color: string; variant: TrafficVehicleVariant }> = [
      { x: -20.5, z: 17.45, color: '#334155', variant: 'sedan' },
      { x: 2.0, z: 17.45, color: '#0f766e', variant: 'hatchback' },
      { x: 23.5, z: 17.45, color: '#475569', variant: 'suv' },
    ];
    parkedSpecs.forEach((p) => {
      const baySideL = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 1.9), parkedLineMat);
      baySideL.rotation.x = -Math.PI / 2;
      baySideL.position.set(p.x - 2.6, 0.025, 17.45);
      const baySideR = baySideL.clone();
      baySideR.position.x = p.x + 2.6;
      const bayFront = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 0.1), parkedLineMat);
      bayFront.rotation.x = -Math.PI / 2;
      bayFront.position.set(p.x, 0.025, 16.5);
      this.scene.add(baySideL, baySideR, bayFront);

      const parked = createTrafficVehicleGroup(p.color, p.variant, this.anisotropy);
      parked.group.position.set(p.x, this.roadTopY, p.z);
      parked.group.rotation.y = Math.PI;
      parked.headlightMats.forEach((m) => {
        m.emissiveIntensity = 0.06;
      });
      this.scene.add(parked.group);
      this.occlusionMeshes.push(parked.group);
      this.exteriorStaticColliders.push({
        minX: p.x - 2.3,
        maxX: p.x + 2.3,
        minZ: p.z - 1.0,
        maxZ: p.z + 1.0,
      });
    });
  }

  private applyHallAndStorageGeometry(hallTier: number, storageTier = 1, upperFloorTier = 1): void {
    const bounds = getHallBounds(hallTier);
    const sb = getStorageRoomBounds(hallTier, storageTier);
    const sx = bounds.width / 8.0;
    const sz = bounds.depth / 8.0;

    this.floorMesh.scale.set(sx, 1, sz);
    this.floorMesh.position.set(0, 0.02, bounds.centerZ);

    // When Floor 2 is unlocked, Floor 2's cutout slab acts as Floor 1's ceiling with the stairwell opening
    this.ceilingMesh.visible = upperFloorTier < 2;
    this.ceilingMesh.scale.set((bounds.width + 0.4) / 8.4, 1, (bounds.depth + 0.4) / 8.4);
    this.ceilingMesh.position.set(0, 5.06, bounds.centerZ);
    if (this.ceilingMat.map) {
      this.ceilingMat.map.repeat.set(Math.round(bounds.width * 0.75), Math.round(bounds.depth * 0.75));
    }

    // Back wall split around Staff Basement Stairway Archway (doorLeft .. doorRight)
    const doorLeft = sb.doorCenterX - sb.doorHalfWidth;
    const doorRight = sb.doorCenterX + sb.doorHalfWidth;
    const leftBackW = Math.max(0.4, doorLeft - (bounds.minX - 0.1));
    const rightBackW = Math.max(0.4, bounds.maxX + 0.1 - doorRight);
    const doorW = doorRight - doorLeft;

    this.backInnerLeftWall.scale.set(leftBackW, 1, 1);
    this.backInnerLeftWall.position.set(bounds.minX - 0.1 + leftBackW * 0.5, 2.53, bounds.minZ);
    this.backInnerRightWall.scale.set(rightBackW, 1, 1);
    this.backInnerRightWall.position.set(doorRight + rightBackW * 0.5, 2.53, bounds.minZ);
    this.backInnerLintel.scale.set(doorW + 0.04, 1, 1);
    this.backInnerLintel.position.set(sb.doorCenterX, 3.855, bounds.minZ);

    this.backOuterLeftWall.scale.set(leftBackW + 0.1, 1, 1);
    this.backOuterLeftWall.position.set(bounds.minX - 0.2 + (leftBackW + 0.1) * 0.5, 2.58, bounds.minZ - 0.1);
    this.backOuterRightWall.scale.set(rightBackW + 0.1, 1, 1);
    this.backOuterRightWall.position.set(doorRight + (rightBackW + 0.1) * 0.5, 2.58, bounds.minZ - 0.1);
    this.backOuterLintel.scale.set(doorW + 0.04, 1, 1);
    this.backOuterLintel.position.set(sb.doorCenterX, 3.9, bounds.minZ - 0.1);
    this.backDoorFrameGroup.position.set(sb.doorCenterX, 0.06, bounds.minZ);

    // Rebuild exterior concrete ground apron around basement stairwell opening so NO plane slices through the stairs
    while (this.groundGroup.children.length > 0) {
      this.groundGroup.remove(this.groundGroup.children[0]);
    }
    const cityConcreteMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.92,
      metalness: 0.04,
      envMapIntensity: 0.16,
    });
    const holeMinX = doorLeft - 0.08;
    const holeMaxX = doorRight + 0.08;
    const holeMinZ = sb.stairBottomZ - 0.08;
    const holeMaxZ = sb.stairTopZ + 0.04;
    const groundStrips: Array<{ minX: number; maxX: number; minZ: number; maxZ: number }> = [
      { minX: -125, maxX: 125, minZ: holeMaxZ, maxZ: 125 },
      { minX: -125, maxX: 125, minZ: -125, maxZ: holeMinZ },
      { minX: -125, maxX: holeMinX, minZ: holeMinZ, maxZ: holeMaxZ },
      { minX: holeMaxX, maxX: 125, minZ: holeMinZ, maxZ: holeMaxZ },
    ];
    for (const gs of groundStrips) {
      const gw = gs.maxX - gs.minX;
      const gd = gs.maxZ - gs.minZ;
      if (gw <= 0.05 || gd <= 0.05) continue;
      const slab = new THREE.Mesh(new THREE.BoxGeometry(gw, 0.18, gd), cityConcreteMat);
      slab.position.set((gs.minX + gs.maxX) * 0.5, -0.11, (gs.minZ + gs.maxZ) * 0.5);
      slab.receiveShadow = true;
      this.groundGroup.add(slab);
    }

    // Underground Basement Storage Vault (y = FLOOR_BASEMENT_Y = -3.14, walls strictly below ground -0.02)
    while (this.basementStairsGroup.children.length > 0) {
      this.basementStairsGroup.remove(this.basementStairsGroup.children[0]);
    }
    const stairLength = Math.max(2.4, sb.stairTopZ - sb.stairBottomZ);
    const dropHeight = FLOOR_1_Y - FLOOR_BASEMENT_Y;
    const headhouseMat = (this.exteriorWallMeshes[0]?.material as THREE.Material | undefined) ?? undefined;
    const basementStairs = createBasementStaircaseGroup(stairLength, dropHeight, sb.doorHalfWidth * 2, headhouseMat);
    basementStairs.position.set(sb.doorCenterX, FLOOR_1_Y, sb.stairTopZ);
    this.basementStairsGroup.add(basementStairs);

    const basementWallH = 3.05;
    const basementWallScaleY = basementWallH / 4.94;
    const basementWallCenterY = FLOOR_BASEMENT_Y + basementWallH * 0.5;
    this.storageFloorMesh.scale.set(sb.width, 1, sb.depth);
    this.storageFloorMesh.position.set(sb.centerX, FLOOR_BASEMENT_Y - 0.04, sb.centerZ);
    // Stop basement ceiling flush at sb.maxZ (= sb.stairBottomZ) so no slab overhangs the stairwell opening
    this.storageCeilingMesh.scale.set(sb.width + 0.16, 1, sb.depth);
    this.storageCeilingMesh.position.set(sb.centerX, -0.14, sb.centerZ);

    this.storageBackWall.scale.set(sb.width + 0.24, basementWallScaleY, 1);
    this.storageBackWall.position.set(sb.centerX, basementWallCenterY, sb.minZ);
    this.storageLeftWall.scale.set(1, basementWallScaleY, sb.depth + 0.24);
    this.storageLeftWall.position.set(sb.minX, basementWallCenterY, sb.centerZ);
    this.storageRightWall.scale.set(1, basementWallScaleY, sb.depth + 0.24);
    this.storageRightWall.position.set(sb.maxX, basementWallCenterY, sb.centerZ);

    const fLeftW = Math.max(0.2, doorLeft - sb.minX);
    const fRightW = Math.max(0.2, sb.maxX - doorRight);
    this.storageFrontLeftWall.scale.set(fLeftW, basementWallScaleY, 1);
    this.storageFrontLeftWall.position.set(sb.minX + fLeftW * 0.5, basementWallCenterY, sb.maxZ);
    this.storageFrontRightWall.scale.set(fRightW, basementWallScaleY, 1);
    this.storageFrontRightWall.position.set(doorRight + fRightW * 0.5, basementWallCenterY, sb.maxZ);

    this.storageLight.position.set(sb.centerX, FLOOR_BASEMENT_Y + 2.65, sb.centerZ);
    this.basementStairLight.position.set(sb.doorCenterX, -0.85, (sb.stairTopZ + sb.stairBottomZ) * 0.5);

    const basementLedMat = new THREE.MeshBasicMaterial({ color: '#f8fafc' });
    [-sb.width * 0.24, sb.width * 0.24].forEach((lx) => {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, sb.depth * 0.55), basementLedMat);
      strip.position.set(sb.centerX + lx, FLOOR_BASEMENT_Y + 2.86, sb.centerZ);
      this.basementStairsGroup.add(strip);
    });

    while (this.storageRacksGroup.children.length > 0) {
      this.storageRacksGroup.remove(this.storageRacksGroup.children[0]);
    }
    this.backroomRackColliders = [];
    const rackPositions: Array<{ x: number; z: number; rotY: number }> = [
      { x: sb.centerX + 0.95, z: sb.minZ + 0.52, rotY: 0 },
    ];
    if (sb.tier >= 2) {
      rackPositions.push({ x: sb.centerX - 1.45, z: sb.minZ + 0.52, rotY: 0 });
      rackPositions.push({ x: sb.maxX - 0.52, z: sb.centerZ + 0.1, rotY: Math.PI / 2 });
    }
    if (sb.tier >= 3) {
      rackPositions.push({ x: sb.centerX + 3.25, z: sb.minZ + 0.52, rotY: 0 });
      rackPositions.push({ x: sb.minX + 0.52, z: sb.centerZ + 0.1, rotY: Math.PI / 2 });
    }
    for (const rp of rackPositions) {
      const rack = createBackroomRackGroup(this.cardboardTex);
      rack.position.set(rp.x, FLOOR_BASEMENT_Y, rp.z);
      rack.rotation.y = rp.rotY;
      this.storageRacksGroup.add(rack);
      const rotated = Math.abs(Math.sin(rp.rotY)) > 0.5;
      const hw = rotated ? 0.38 : 0.96;
      const hd = rotated ? 0.96 : 0.38;
      this.backroomRackColliders.push({
        minX: rp.x - hw,
        maxX: rp.x + hw,
        minZ: rp.z - hd,
        maxZ: rp.z + hd,
      });
    }

    // Side walls (5.0u height)
    this.leftInnerWall.scale.set(1, 1, (bounds.depth + 0.2) / 8.2);
    this.leftInnerWall.position.set(bounds.minX, 2.53, bounds.centerZ);
    this.leftOuterWall.scale.set(1, 1, (bounds.depth + 0.4) / 8.4);
    this.leftOuterWall.position.set(bounds.minX - 0.1, 2.58, bounds.centerZ);

    this.rightInnerWall.scale.set(1, 1, (bounds.depth + 0.2) / 8.2);
    this.rightInnerWall.position.set(bounds.maxX, 2.53, bounds.centerZ);
    this.rightOuterWall.scale.set(1, 1, (bounds.depth + 0.4) / 8.4);
    this.rightOuterWall.position.set(bounds.maxX + 0.1, 2.58, bounds.centerZ);

    // Trim baseboards & crown moldings
    const baseLeftSpan = Math.max(0.5, doorLeft - (bounds.minX + 0.05));
    this.baseBackLeft.scale.set(baseLeftSpan / 7.9, 1, 1);
    this.baseBackLeft.position.set(bounds.minX + 0.05 + baseLeftSpan * 0.5, 0.13, bounds.minZ + 0.1);
    const baseRightSpan = Math.max(0.5, bounds.maxX - 0.05 - doorRight);
    this.baseBack.scale.set(baseRightSpan / 7.9, 1, 1);
    this.baseBack.position.set(doorRight + baseRightSpan * 0.5, 0.13, bounds.minZ + 0.1);
    this.crownBack.scale.set((bounds.width - 0.1) / 7.9, 1, 1);
    this.crownBack.position.set(0, 4.92, bounds.minZ + 0.1);

    this.baseLeft.scale.set(1, 1, (bounds.depth - 0.1) / 7.9);
    this.baseLeft.position.set(bounds.minX + 0.1, 0.13, bounds.centerZ);
    this.crownLeft.scale.set(1, 1, (bounds.depth - 0.1) / 7.9);
    this.crownLeft.position.set(bounds.minX + 0.1, 4.92, bounds.centerZ);

    this.baseRight.scale.set(1, 1, (bounds.depth - 0.1) / 7.9);
    this.baseRight.position.set(bounds.maxX - 0.1, 0.13, bounds.centerZ);
    this.crownRight.scale.set(1, 1, (bounds.depth - 0.1) / 7.9);
    this.crownRight.position.set(bounds.maxX - 0.1, 4.92, bounds.centerZ);

    // Front storefront glass wings
    const wingSpan = bounds.maxX - 1.05;
    const leftWingX = -(1.05 + wingSpan * 0.5);
    const rightWingX = 1.05 + wingSpan * 0.5;

    this.leftKnee.scale.set(wingSpan, 1, 1);
    this.leftKnee.position.set(leftWingX, 0.34, 4.02);
    this.leftSill.scale.set(wingSpan + 0.06, 1, 1);
    this.leftSill.position.set(leftWingX, 0.7, 4.02);
    this.leftHeader.scale.set(wingSpan + 0.06, 1, 1);
    this.leftHeader.position.set(leftWingX, 3.79, 4.02);
    this.leftTransom.scale.set(wingSpan - 0.1, 1, 1);
    this.leftTransom.position.set(leftWingX, 3.05, 4.02);
    this.leftGlass.scale.set(wingSpan - 0.14, 1, 1);
    this.leftGlass.position.set(leftWingX, 2.25, 4.02);
    this.leftInnerStile.position.set(-1.14, 2.25, 4.02);
    this.leftMullionA.position.set(-1.1 - wingSpan / 3, 2.25, 4.02);
    this.leftMullionB.position.set(-1.1 - (wingSpan * 2) / 3, 2.25, 4.02);
    this.leftCornerCol.position.set(bounds.minX - 0.05, 2.5, 4.02);

    this.rightKnee.scale.set(wingSpan, 1, 1);
    this.rightKnee.position.set(rightWingX, 0.34, 4.02);
    this.rightSill.scale.set(wingSpan + 0.06, 1, 1);
    this.rightSill.position.set(rightWingX, 0.7, 4.02);
    this.rightHeader.scale.set(wingSpan + 0.06, 1, 1);
    this.rightHeader.position.set(rightWingX, 3.79, 4.02);
    this.rightTransom.scale.set(wingSpan - 0.1, 1, 1);
    this.rightTransom.position.set(rightWingX, 3.05, 4.02);
    this.rightGlass.scale.set(wingSpan - 0.14, 1, 1);
    this.rightGlass.position.set(rightWingX, 2.25, 4.02);
    this.rightInnerStile.position.set(1.14, 2.25, 4.02);
    this.rightMullionA.position.set(1.1 + wingSpan / 3, 2.25, 4.02);
    this.rightMullionB.position.set(1.1 + (wingSpan * 2) / 3, 2.25, 4.02);
    this.rightCornerCol.position.set(bounds.maxX + 0.05, 2.5, 4.02);

    this.lintelMesh.scale.set((bounds.width + 0.4) / 8.4, 1, 1);
    this.canopyMesh.scale.set((bounds.width + 0.2) / 8.15, 1, 1);
    this.canopyValanceMesh.scale.set((bounds.width + 0.2) / 8.16, 1, 1);

    // Exterior props on right wall & sidewalk clearance zone
    this.acBody.position.set(bounds.maxX + 0.36, 0.56, bounds.centerZ - 1.2);
    this.acFan.position.set(bounds.maxX + 0.59, 0.58, bounds.centerZ - 1.2);
    this.binBody.position.set(4.85, 0.42, 4.52);
    this.binTop.position.set(4.85, 0.8, 4.52);

    // Interior lighting spread across expanded 5.0u hall
    if (this.interiorLights.length >= 3) {
      this.interiorLights[0].position.set(-bounds.width * 0.24, 4.35, bounds.centerZ + 1.4);
      this.interiorLights[1].position.set(bounds.width * 0.24, 4.35, bounds.centerZ + 1.4);
      this.rearInteriorLight.position.set(0, 4.35, bounds.minZ + 2.4);
      this.rearInteriorLight.intensity = hallTier >= 2 ? 1.55 : 1.05;
    }

    this.floorGridHelper.position.set(0, getFloorBaseY(Math.max(1, this.currentPlayerFloor)) + 0.004, bounds.centerZ);
    if (this.lightSwitchHandle) {
      this.lightSwitchHandle.group.position.set(-3.35, 1.35, bounds.minZ + 0.11);
    }
    if (this.broomStandHandle) {
      this.broomStandHandle.group.position.set(
        Math.max(bounds.minX + 0.45, doorLeft - 0.52),
        FLOOR_1_Y,
        bounds.minZ + 0.11,
      );
    }

    while (this.mallZonesGroup.children.length > 0) {
      this.mallZonesGroup.remove(this.mallZonesGroup.children[0]);
    }
    if (hallTier >= 4) {
      const mez = createMallGalleryMezzanineGroup(bounds.width, this.anisotropy);
      mez.position.set(0, 0.06, bounds.minZ + 1.8);
      this.mallZonesGroup.add(mez);
    }
    if (hallTier >= 5) {
      const foodCourt = createFoodCourtZoneGroup(this.anisotropy);
      foodCourt.position.set(bounds.maxX - 2.9, 0.06, bounds.minZ + 2.1);
      this.mallZonesGroup.add(foodCourt);
    }

    this.rebuildUpperBuildingAndFloors(bounds, upperFloorTier);
    this.applyStoreLightsState();
  }

  private rebuildUpperBuildingAndFloors(
    bounds: ReturnType<typeof getHallBounds>,
    upperFloorTier: number,
  ): void {
    while (this.upperBuildingGroup.children.length > 0) {
      this.upperBuildingGroup.remove(this.upperBuildingGroup.children[0]);
    }
    while (this.upperFloorsGroup.children.length > 0) {
      this.upperFloorsGroup.remove(this.upperFloorsGroup.children[0]);
    }
    for (const light of this.upperFloorLights) {
      this.scene.remove(light);
    }
    this.upperFloorLights = [];

    const bldgW = bounds.width + 0.4;
    const bldgD = bounds.depth + 0.4;
    const bldgZ = bounds.centerZ;
    const floorH = 5.08;
    const brickTex = createFacadeTexture('#8b5343', 'brick', this.anisotropy, Math.max(3, Math.round(bldgW * 0.4)), 2);
    const brickMat = new THREE.MeshStandardMaterial({
      map: brickTex.map,
      bumpMap: brickTex.bumpMap,
      roughnessMap: brickTex.roughnessMap,
      bumpScale: 0.024,
      color: 0xffffff,
      roughness: 0.94,
    });
    const stoneTrimMat = new THREE.MeshStandardMaterial({ color: '#aba499', roughness: 0.78 });
    const darkMetalMat = new THREE.MeshStandardMaterial({ color: '#1c222b', roughness: 0.38, metalness: 0.65 });
    const railMat = new THREE.MeshStandardMaterial({ color: '#c4cad2', roughness: 0.32, metalness: 0.75 });
    const upperGlassMat = new THREE.MeshStandardMaterial({
      color: '#9db7c9',
      roughness: 0.08,
      metalness: 0.16,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
      envMapIntensity: 0.55,
    });
    const winMat =
      this.cityWindowNightMat ??
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.35, metalness: 0.25 });

    // Helper: 4-piece rectangular floor slab leaving one rectangular stairwell cutout
    const buildSplitFloorSlab = (baseY: number, hole: { minX: number; maxX: number; topZ: number; bottomZ: number }) => {
      const slabMat = this.floorMat;
      const slabH = 0.18;
      const slabY = baseY - slabH * 0.5;
      const fullMinX = bounds.minX - 0.12;
      const fullMaxX = bounds.maxX + 0.12;
      const fullMinZ = bounds.minZ - 0.12;
      const fullMaxZ = bounds.maxZ + 0.12;

      const strips: Array<{ minX: number; maxX: number; minZ: number; maxZ: number }> = [
        // Back strip behind stairwell
        { minX: fullMinX, maxX: fullMaxX, minZ: fullMinZ, maxZ: hole.topZ },
        // Front strip ahead of stairwell
        { minX: fullMinX, maxX: fullMaxX, minZ: hole.bottomZ, maxZ: fullMaxZ },
        // Left strip alongside stairwell
        { minX: fullMinX, maxX: hole.minX, minZ: hole.topZ, maxZ: hole.bottomZ },
        // Right strip alongside stairwell
        { minX: hole.maxX, maxX: fullMaxX, minZ: hole.topZ, maxZ: hole.bottomZ },
      ];
      for (const s of strips) {
        const w = s.maxX - s.minX;
        const d = s.maxZ - s.minZ;
        if (w <= 0.05 || d <= 0.05) continue;
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, slabH, d), slabMat);
        mesh.position.set((s.minX + s.maxX) * 0.5, slabY, (s.minZ + s.maxZ) * 0.5);
        mesh.receiveShadow = true;
        this.upperFloorsGroup.add(mesh);
      }

      // Guardrails around the 3 closed edges of the stairwell opening (leaving topZ open for Floor 2/3 exit landing)
      const railH = 0.94;
      const railSpanZ = hole.bottomZ - hole.topZ;
      const railL = new THREE.Mesh(new THREE.BoxGeometry(0.06, railH, railSpanZ), railMat);
      railL.position.set(hole.minX - 0.03, baseY + railH * 0.5, (hole.topZ + hole.bottomZ) * 0.5);
      const railR = new THREE.Mesh(new THREE.BoxGeometry(0.06, railH, railSpanZ), railMat);
      railR.position.set(hole.maxX + 0.03, baseY + railH * 0.5, (hole.topZ + hole.bottomZ) * 0.5);
      const railFront = new THREE.Mesh(new THREE.BoxGeometry(hole.maxX - hole.minX + 0.12, railH, 0.06), railMat);
      railFront.position.set((hole.minX + hole.maxX) * 0.5, baseY + railH * 0.5, hole.bottomZ + 0.03);
      this.upperFloorsGroup.add(railL, railR, railFront);
    };

    const buildOpenInteriorFloor = (floorNum: 2 | 3, baseY: number) => {
      const hole = floorNum === 2 ? getUpperStairwellBounds(bounds.tier, 1) : getUpperStairwellBounds(bounds.tier, 2);
      buildSplitFloorSlab(baseY, hole);

      // Perimeter interior/exterior walls for Floor 2 or 3
      const backW = new THREE.Mesh(new THREE.BoxGeometry(bldgW, floorH, 0.22), this.wallMat);
      backW.position.set(0, baseY + floorH * 0.5, bounds.minZ - 0.05);
      backW.receiveShadow = true;
      const leftW = new THREE.Mesh(new THREE.BoxGeometry(0.22, floorH, bldgD), this.wallMat);
      leftW.position.set(bounds.minX - 0.05, baseY + floorH * 0.5, bldgZ);
      leftW.receiveShadow = true;
      const rightW = new THREE.Mesh(new THREE.BoxGeometry(0.22, floorH, bldgD), this.wallMat);
      rightW.position.set(bounds.maxX + 0.05, baseY + floorH * 0.5, bldgZ);
      rightW.receiveShadow = true;

      // Exterior brick cladding on back & side walls
      const extBack = new THREE.Mesh(new THREE.BoxGeometry(bldgW + 0.08, floorH, 0.08), brickMat);
      extBack.position.set(0, baseY + floorH * 0.5, bounds.minZ - 0.17);
      const extLeft = new THREE.Mesh(new THREE.BoxGeometry(0.08, floorH, bldgD + 0.08), brickMat);
      extLeft.position.set(bounds.minX - 0.17, baseY + floorH * 0.5, bldgZ);
      const extRight = new THREE.Mesh(new THREE.BoxGeometry(0.08, floorH, bldgD + 0.08), brickMat);
      extRight.position.set(bounds.maxX + 0.17, baseY + floorH * 0.5, bldgZ);

      // Front street-facing panoramic glass storefront bay with brick knee wall & mullions
      const frontKnee = new THREE.Mesh(new THREE.BoxGeometry(bldgW, 0.92, 0.2), brickMat);
      frontKnee.position.set(0, baseY + 0.46, 4.02);
      const frontHeader = new THREE.Mesh(new THREE.BoxGeometry(bldgW, 0.85, 0.24), brickMat);
      frontHeader.position.set(0, baseY + floorH - 0.425, 4.02);
      const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(bounds.width - 0.3, 3.3, 0.04), upperGlassMat);
      frontGlass.position.set(0, baseY + 2.57, 4.02);
      this.upperFloorsGroup.add(backW, leftW, rightW, extBack, extLeft, extRight, frontKnee, frontHeader, frontGlass);

      const bayCount = Math.max(3, Math.round(bounds.width / 2.6));
      for (let i = 0; i <= bayCount; i++) {
        const mx = bounds.minX + (bounds.width * i) / bayCount;
        const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.1, 3.4, 0.16), darkMetalMat);
        mullion.position.set(mx, baseY + 2.57, 4.02);
        this.upperFloorsGroup.add(mullion);
      }

      // Solid ceiling slab when this is the top unlocked retail floor (Floor 3 always gets ceiling below Floor 4 apartments)
      if (floorNum === 3 || upperFloorTier < 3) {
        const ceil = new THREE.Mesh(new THREE.BoxGeometry(bldgW, 0.18, bldgD), this.ceilingMat);
        ceil.position.set(0, baseY + floorH - 0.09, bldgZ);
        this.upperFloorsGroup.add(ceil);
      }

      // Interior lighting & ceiling LED battens
      const fLight = new THREE.PointLight('#fff4e0', 1.25, 22, 1.4);
      fLight.position.set(0, baseY + 4.35, bldgZ);
      this.scene.add(fLight);
      this.upperFloorLights.push(fLight);

      const panelMat = new THREE.MeshBasicMaterial({ color: '#f8fafc' });
      [-bounds.width * 0.25, bounds.width * 0.25].forEach((px) => {
        const panel = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, 1.6), panelMat);
        panel.position.set(px, baseY + floorH - 0.2, bldgZ);
        this.upperFloorsGroup.add(panel);
      });
    };

    // Floor 2 (y = 5.05..10.13) & Floor 3 (y = 10.13..15.21): unlocked interior OR solid brick apartment facade
    const buildClosedFloorShell = (baseY: number) => {
      const shell = new THREE.Mesh(new THREE.BoxGeometry(bldgW, floorH, bldgD), brickMat);
      shell.position.set(0, baseY + floorH * 0.5, bldgZ);
      shell.castShadow = true;
      shell.receiveShadow = true;
      this.upperBuildingGroup.add(shell);

      const cols = Math.max(3, Math.floor(bldgW / 2.5));
      for (let c = 0; c < cols; c++) {
        const wx = -((cols - 1) * 2.2) / 2 + c * 2.2;
        const win = new THREE.Mesh(new THREE.BoxGeometry(1.12, 1.65, 0.04), winMat);
        win.position.set(wx, baseY + 2.55, 4.22);
        const sill = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.12, 0.12), stoneTrimMat);
        sill.position.set(wx, baseY + 1.68, 4.25);
        this.upperBuildingGroup.add(win, sill);
      }
    };

    if (upperFloorTier >= 2) {
      buildOpenInteriorFloor(2, FLOOR_2_Y);
      const stair1 = getUpperStairwellBounds(bounds.tier, 1);
      const f1Len = stair1.bottomZ - stair1.topZ;
      const flight1 = createUpperFloorStaircaseGroup(f1Len, FLOOR_2_Y - FLOOR_1_Y, 'FLOOR 2 GALLERY', this.anisotropy);
      flight1.position.set(stair1.centerX, FLOOR_1_Y, stair1.bottomZ);
      this.upperFloorsGroup.add(flight1);
    } else {
      buildClosedFloorShell(FLOOR_1_Y + floorH);
    }

    if (upperFloorTier >= 3) {
      buildOpenInteriorFloor(3, FLOOR_3_Y);
      const stair2 = getUpperStairwellBounds(bounds.tier, 2);
      const f2Len = stair2.bottomZ - stair2.topZ;
      const flight2 = createUpperFloorStaircaseGroup(f2Len, FLOOR_3_Y - FLOOR_2_Y, 'FLOOR 3 FLAGSHIP', this.anisotropy);
      flight2.position.set(stair2.centerX, FLOOR_2_Y, stair2.bottomZ);
      this.upperFloorsGroup.add(flight2);
    } else {
      buildClosedFloorShell(FLOOR_1_Y + floorH * 2);
    }

    // Floors 4 & 5 Urban Brick Apartment Superstructure (y = 15.22..24.42) + Cornice + Rooftop Details
    const upperStartY = FLOOR_1_Y + floorH * 3;
    const upperAptH = 9.2;
    const aptBlock = new THREE.Mesh(new THREE.BoxGeometry(bldgW, upperAptH, bldgD), brickMat);
    aptBlock.position.set(0, upperStartY + upperAptH * 0.5, bldgZ);
    aptBlock.castShadow = true;
    aptBlock.receiveShadow = true;
    this.upperBuildingGroup.add(aptBlock);

    // Recessed apartment windows on Floors 4 & 5 (offset cleanly outside z = 4.20 to prevent Z-fighting)
    const aptCols = Math.max(3, Math.floor(bldgW / 2.5));
    [upperStartY + 2.2, upperStartY + 6.6].forEach((wy) => {
      for (let c = 0; c < aptCols; c++) {
        const wx = -((aptCols - 1) * 2.2) / 2 + c * 2.2;
        const win = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.55, 0.04), winMat);
        win.position.set(wx, wy, 4.22);
        const sill = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.12, 0.12), stoneTrimMat);
        sill.position.set(wx, wy - 0.82, 4.25);
        this.upperBuildingGroup.add(win, sill);
      }
    });

    // Limestone belt courses between every floor + rooftop cornice parapet
    [FLOOR_1_Y + floorH, FLOOR_1_Y + floorH * 2, upperStartY, upperStartY + 4.55].forEach((by) => {
      const belt = new THREE.Mesh(new THREE.BoxGeometry(bldgW + 0.24, 0.2, bldgD + 0.24), stoneTrimMat);
      belt.position.set(0, by, bldgZ);
      this.upperBuildingGroup.add(belt);
    });
    const roofY = upperStartY + upperAptH;
    const cornice = new THREE.Mesh(new THREE.BoxGeometry(bldgW + 0.45, 0.42, bldgD + 0.45), stoneTrimMat);
    cornice.position.set(0, roofY + 0.21, bldgZ);
    this.upperBuildingGroup.add(cornice);

    const roofTank = createRooftopWaterTankGroup();
    roofTank.position.set(bounds.maxX - 1.9, roofY + 0.42, bldgZ - 1.2);
    const roofHvac = createRooftopHvacUnitGroup();
    roofHvac.position.set(bounds.minX + 2.1, roofY + 0.42, bldgZ + 0.5);
    this.upperBuildingGroup.add(roofTank, roofHvac);

    // Exterior metal Fire Escape mounted on the right front wing (clear of center VEXARO signboard)
    const fireEscape = createFireEscapeGroup(3, floorH, 2.3);
    fireEscape.position.set(bounds.maxX - 1.35, 0.06, 4.08);
    this.upperBuildingGroup.add(fireEscape);
  }

  private rebuildStaticColliders(): void {
    const bounds = getHallBounds(this.shopState.hallTier);
    const sb = getStorageRoomBounds(this.shopState.hallTier, this.shopState.storageTier ?? 1);
    const upperTier = this.shopState.upperFloorTier ?? 1;
    const doorLeft = sb.doorCenterX - sb.doorHalfWidth;
    const doorRight = sb.doorCenterX + sb.doorHalfWidth;

    const commonRects: CollisionRect[] = [
      // Left & Right main hall walls
      { minX: bounds.minX - 0.4, maxX: bounds.minX + 0.2, minZ: bounds.minZ - 0.4, maxZ: bounds.maxZ + 0.4 },
      { minX: bounds.maxX - 0.2, maxX: bounds.maxX + 0.4, minZ: bounds.minZ - 0.4, maxZ: bounds.maxZ + 0.4 },
      // Front storefront window segments (NO collider on door opening x in [-1.05, 1.05])
      { minX: bounds.minX - 0.2, maxX: -1.05, minZ: 3.82, maxZ: 4.22 },
      { minX: 1.05, maxX: bounds.maxX + 0.2, minZ: 3.82, maxZ: 4.22 },
      // Basket stack
      { minX: -3.55, maxX: -2.85, minZ: 3.0, maxZ: 3.6 },
      // Storefront Promo Signboard
      { minX: 1.95 - 0.36, maxX: 1.95 + 0.36, minZ: 3.35 - 0.31, maxZ: 3.35 + 0.31 },
      // Outdoor dumpster
      { minX: this.dumpsterPos.x - 0.9, maxX: this.dumpsterPos.x + 0.9, minZ: this.dumpsterPos.z - 0.62, maxZ: this.dumpsterPos.z + 0.62 },
      // Exterior AC condenser & sidewalk bin
      { minX: bounds.maxX + 0.08, maxX: bounds.maxX + 0.65, minZ: bounds.centerZ - 1.65, maxZ: bounds.centerZ - 0.75 },
      { minX: 4.55, maxX: 5.15, minZ: 4.22, maxZ: 4.82 },
    ];

    // Floor 1 colliders (rear wall split around Basement Stairway Archway + exterior rear bulkhead)
    const rects: CollisionRect[] = [
      ...commonRects,
      { minX: bounds.minX - 0.4, maxX: doorLeft, minZ: bounds.minZ - 0.2, maxZ: bounds.minZ + 0.18 },
      { minX: doorRight, maxX: bounds.maxX + 0.4, minZ: bounds.minZ - 0.2, maxZ: bounds.minZ + 0.18 },
      // Stairwell chute sidewalls so player descends cleanly between handrails
      { minX: doorLeft - 0.25, maxX: doorLeft + 0.08, minZ: sb.stairBottomZ - 0.2, maxZ: sb.stairTopZ },
      { minX: doorRight - 0.08, maxX: doorRight + 0.25, minZ: sb.stairBottomZ - 0.2, maxZ: sb.stairTopZ },
      { minX: doorLeft - 0.2, maxX: doorRight + 0.2, minZ: sb.stairBottomZ - 0.28, maxZ: sb.stairBottomZ - 0.02 },
    ];

    // Underground basement vault walls + stairwell chute + storage racks (only active when feetY < -0.5)
    this.basementWallColliders = [
      { minX: sb.minX - 0.4, maxX: sb.maxX + 0.4, minZ: sb.minZ - 0.4, maxZ: sb.minZ + 0.2 },
      { minX: sb.minX - 0.4, maxX: sb.minX + 0.2, minZ: sb.minZ - 0.4, maxZ: sb.maxZ + 0.2 },
      { minX: sb.maxX - 0.2, maxX: sb.maxX + 0.4, minZ: sb.minZ - 0.4, maxZ: sb.maxZ + 0.2 },
      { minX: sb.minX - 0.4, maxX: doorLeft, minZ: sb.maxZ - 0.2, maxZ: sb.maxZ + 0.2 },
      { minX: doorRight, maxX: sb.maxX + 0.4, minZ: sb.maxZ - 0.2, maxZ: sb.maxZ + 0.2 },
      { minX: doorLeft - 0.25, maxX: doorLeft + 0.08, minZ: sb.stairBottomZ - 0.2, maxZ: sb.stairTopZ + 0.2 },
      { minX: doorRight - 0.08, maxX: doorRight + 0.25, minZ: sb.stairBottomZ - 0.2, maxZ: sb.stairTopZ + 0.2 },
      ...this.backroomRackColliders,
    ];

    const f2Rects: CollisionRect[] = [];
    const f3Rects: CollisionRect[] = [];
    if (upperTier >= 2) {
      const s1 = getUpperStairwellBounds(bounds.tier, 1);
      // Flight 1 side stringer rails + rear stop on Floor 1 (open at bottomZ for entry)
      rects.push(
        { minX: s1.minX - 0.12, maxX: s1.minX + 0.06, minZ: s1.topZ, maxZ: s1.bottomZ },
        { minX: s1.maxX - 0.06, maxX: s1.maxX + 0.12, minZ: s1.topZ, maxZ: s1.bottomZ },
        { minX: s1.minX, maxX: s1.maxX, minZ: s1.topZ - 0.18, maxZ: s1.topZ + 0.06 },
      );
      f2Rects.push(
        { minX: bounds.minX - 0.4, maxX: bounds.minX + 0.2, minZ: bounds.minZ - 0.4, maxZ: bounds.maxZ + 0.4 },
        { minX: bounds.maxX - 0.2, maxX: bounds.maxX + 0.4, minZ: bounds.minZ - 0.4, maxZ: bounds.maxZ + 0.4 },
        { minX: bounds.minX - 0.4, maxX: bounds.maxX + 0.4, minZ: bounds.minZ - 0.4, maxZ: bounds.minZ + 0.2 },
        { minX: bounds.minX - 0.4, maxX: bounds.maxX + 0.4, minZ: bounds.maxZ - 0.2, maxZ: bounds.maxZ + 0.4 },
        // Stairwell 1 guardrails on Floor 2 (leaving topZ open where Flight 1 arrives)
        { minX: s1.minX - 0.12, maxX: s1.minX + 0.06, minZ: s1.topZ, maxZ: s1.bottomZ + 0.1 },
        { minX: s1.maxX - 0.06, maxX: s1.maxX + 0.12, minZ: s1.topZ, maxZ: s1.bottomZ + 0.1 },
        { minX: s1.minX - 0.1, maxX: s1.maxX + 0.1, minZ: s1.bottomZ - 0.06, maxZ: s1.bottomZ + 0.12 },
      );
    }
    if (upperTier >= 3) {
      const s2 = getUpperStairwellBounds(bounds.tier, 2);
      f2Rects.push(
        { minX: s2.minX - 0.12, maxX: s2.minX + 0.06, minZ: s2.topZ, maxZ: s2.bottomZ },
        { minX: s2.maxX - 0.06, maxX: s2.maxX + 0.12, minZ: s2.topZ, maxZ: s2.bottomZ },
        { minX: s2.minX, maxX: s2.maxX, minZ: s2.topZ - 0.18, maxZ: s2.topZ + 0.06 },
      );
      f3Rects.push(
        { minX: bounds.minX - 0.4, maxX: bounds.minX + 0.2, minZ: bounds.minZ - 0.4, maxZ: bounds.maxZ + 0.4 },
        { minX: bounds.maxX - 0.2, maxX: bounds.maxX + 0.4, minZ: bounds.minZ - 0.4, maxZ: bounds.maxZ + 0.4 },
        { minX: bounds.minX - 0.4, maxX: bounds.maxX + 0.4, minZ: bounds.minZ - 0.4, maxZ: bounds.minZ + 0.2 },
        { minX: bounds.minX - 0.4, maxX: bounds.maxX + 0.4, minZ: bounds.maxZ - 0.2, maxZ: bounds.maxZ + 0.4 },
        // Stairwell 2 guardrails on Floor 3 (leaving topZ open where Flight 2 arrives)
        { minX: s2.minX - 0.12, maxX: s2.minX + 0.06, minZ: s2.topZ, maxZ: s2.bottomZ + 0.1 },
        { minX: s2.maxX - 0.06, maxX: s2.maxX + 0.12, minZ: s2.topZ, maxZ: s2.bottomZ + 0.1 },
        { minX: s2.minX - 0.1, maxX: s2.maxX + 0.1, minZ: s2.bottomZ - 0.06, maxZ: s2.bottomZ + 0.12 },
      );
    }

    // Shoppers remain strictly inside the ground customer sales floor
    const npcRects: CollisionRect[] = [
      ...commonRects,
      { minX: bounds.minX - 0.4, maxX: bounds.maxX + 0.4, minZ: bounds.minZ - 0.4, maxZ: bounds.minZ + 0.2 },
    ];

    const fixtures = collectAllFixtures(this.shopState.shelves, this.shopState.furniture);
    for (const f of fixtures) {
      if (this.movingFixtureId && f.id === this.movingFixtureId) continue;
      const aabb = computeFixtureAABB(f, 0.04);
      const lWing = f.kind === 'checkout' ? computeCheckoutLWingFootprint(f) : null;
      const lWingAabb = lWing ? computeFixtureAABB(lWing, 0.04) : null;
      if (f.floor === 2) {
        f2Rects.push(aabb);
        if (lWingAabb) f2Rects.push(lWingAabb);
      } else if (f.floor === 3) {
        f3Rects.push(aabb);
        if (lWingAabb) f3Rects.push(lWingAabb);
      } else {
        rects.push(aabb);
        npcRects.push(aabb);
        if (lWingAabb) {
          rects.push(lWingAabb);
          npcRects.push(lWingAabb);
        }
        if (f.kind === 'checkout') {
          // Prevent NPCs from walking inside or behind the cash register while player stays free
          npcRects.push(computeFixtureAABB(computeCheckoutNpcRearBlocker(f), 0.04));
        }
      }
    }

    this.staticColliders = rects;
    this.floor2Colliders = f2Rects;
    this.floor3Colliders = f3Rects;
    this.npcStaticColliders = npcRects;
    this.navGridDirty = true;
    this.customerNavCache.clear();
  }

  public syncState(nextState: ShopSaveState): void {
    const prevName = this.shopState.shopName;
    const prevOpen = this.shopState.isOpen;
    const prevCustom = JSON.stringify(this.shopState.customization);
    const prevShelfCount = this.shopState.shelves.length;
    const prevFurnitureCount = this.shopState.furniture.length;
    const prevHallTier = this.shopState.hallTier;
    const prevStorageTier = this.shopState.storageTier ?? 1;
    const prevUpperFloorTier = this.shopState.upperFloorTier ?? 1;
    const prevCctv = Boolean(this.shopState.upgrades?.cctvSecurity);
    const prevDigitalTags = Boolean(this.shopState.upgrades?.digitalTags);
    const prevCustomPrices = JSON.stringify(this.shopState.customPrices ?? {});
    const prevPromo = JSON.stringify(this.shopState.activePromo ?? null);
    const prevDayMinutes = this.shopState.dayMinutes;

    this.shopState = structuredClone(nextState);

    if (prevDayMinutes !== this.shopState.dayMinutes) {
      const mins = this.shopState.dayMinutes ?? 480;
      if (mins < 1320) this.endOfDayTriggered = false;
      this.updateDayNightLighting(mins);
    }

    if (
      prevHallTier !== this.shopState.hallTier ||
      prevStorageTier !== (this.shopState.storageTier ?? 1) ||
      prevUpperFloorTier !== (this.shopState.upperFloorTier ?? 1)
    ) {
      this.applyHallAndStorageGeometry(
        this.shopState.hallTier,
        this.shopState.storageTier ?? 1,
        this.shopState.upperFloorTier ?? 1,
      );
    }

    this.syncShelvesFromState();
    this.syncFurnitureFromState();
    this.syncBoxesFromState();
    this.syncStaffVisualsFromState();

    if (
      prevHallTier !== this.shopState.hallTier ||
      prevStorageTier !== (this.shopState.storageTier ?? 1) ||
      prevUpperFloorTier !== (this.shopState.upperFloorTier ?? 1) ||
      prevShelfCount !== this.shopState.shelves.length ||
      prevFurnitureCount !== this.shopState.furniture.length ||
      prevCustom !== JSON.stringify(this.shopState.customization) ||
      prevName !== this.shopState.shopName ||
      prevCctv !== Boolean(this.shopState.upgrades?.cctvSecurity)
    ) {
      this.applyCustomizationToWorld(this.previewCustomization ?? this.shopState.customization);
    }

    if (
      prevDigitalTags !== Boolean(this.shopState.upgrades?.digitalTags) ||
      prevCustomPrices !== JSON.stringify(this.shopState.customPrices ?? {}) ||
      prevPromo !== JSON.stringify(this.shopState.activePromo ?? null)
    ) {
      this.shelfMetaCache.clear();
      this.syncShelvesFromState();
    }

    if (
      prevName !== this.shopState.shopName ||
      prevCustomPrices !== JSON.stringify(this.shopState.customPrices ?? {}) ||
      prevPromo !== JSON.stringify(this.shopState.activePromo ?? null)
    ) {
      this.syncPromoBoardVisual();
    }

    if (prevOpen !== this.shopState.isOpen) {
      this.updateOpenSignVisual();
    }

    this.applyStoreLightsState();
    this.rebuildStaticColliders();
    this.updateCheckoutVisuals();
  }

  public setCustomizationPreview(preview: ShopCustomizationState | null): void {
    this.previewCustomization = preview;
    this.applyCustomizationToWorld(preview ?? this.shopState.customization);
  }

  private applyCustomizationToWorld(custom: ShopCustomizationState): void {
    const bounds = getHallBounds(this.shopState.hallTier);

    const wallDef = getCustomizationById(custom.wallPaintId);
    if (wallDef) {
      const { map, bumpMap } = createWallTexture(
        wallDef,
        this.anisotropy,
        Math.max(3, Math.round(bounds.width * 0.35)),
        1,
      );
      this.wallMat.map?.dispose();
      this.wallMat.bumpMap?.dispose();
      this.wallMat.map = map;
      this.wallMat.bumpMap = bumpMap;
      this.wallMat.bumpScale = 0.014;
      this.wallMat.needsUpdate = true;
    }

    const floorDef = getCustomizationById(custom.floorMaterialId);
    if (floorDef) {
      const repX = Math.round(bounds.width * 0.75);
      const repY = Math.round(bounds.depth * 0.75);
      this.floorMat.map?.dispose();
      this.floorMat.bumpMap?.dispose();
      this.floorMat.normalMap?.dispose();
      this.floorMat.roughnessMap?.dispose();

      if (floorDef.pattern === 'tile') {
        const pbr = createPorcelainTilePBRTextures(
          floorDef.colorHex,
          floorDef.secondaryHex ?? '#8a857c',
          this.anisotropy,
          repX,
          repY,
        );
        this.floorMat.map = pbr.map;
        this.floorMat.normalMap = pbr.normalMap;
        this.floorMat.bumpMap = null;
        this.floorMat.roughnessMap = pbr.roughnessMap;
        this.floorMat.normalScale.set(0.45, 0.45);
        this.floorMat.roughness = 1.0;
        this.floorMat.envMapIntensity = 0.42;
      } else {
        const { map, bumpMap, roughnessMap } = createFloorTexture(
          floorDef,
          this.anisotropy,
          repX,
          repY,
        );
        this.floorMat.map = map;
        this.floorMat.normalMap = null;
        this.floorMat.bumpMap = bumpMap;
        this.floorMat.roughnessMap = roughnessMap;
        this.floorMat.bumpScale = 0.018;
        this.floorMat.roughness = floorDef.pattern === 'terrazzo' ? 0.5 : 0.8;
        this.floorMat.envMapIntensity = floorDef.pattern === 'terrazzo' ? 0.28 : 0.2;
      }
      this.floorMat.needsUpdate = true;
    }

    const extDef = getCustomizationById(custom.exteriorPaintId);
    if (extDef) {
      const style: 'stucco' | 'brick' | 'cladding' = extDef.id.includes('brick') || extDef.id.includes('ochre')
        ? 'brick'
        : extDef.id.includes('charcoal')
          ? 'cladding'
          : 'stucco';
      this.exteriorMat.map?.dispose();
      this.exteriorMat.bumpMap?.dispose();
      this.exteriorMat.normalMap?.dispose();
      this.exteriorMat.roughnessMap?.dispose();
      if (style === 'brick') {
        const brickPbr = createBrickStonePBRTextures(extDef.colorHex, '#b3ada3', this.anisotropy, 4, 1.5);
        this.exteriorMat.map = brickPbr.map;
        this.exteriorMat.normalMap = brickPbr.normalMap;
        this.exteriorMat.bumpMap = null;
        this.exteriorMat.roughnessMap = brickPbr.roughnessMap;
        this.exteriorMat.normalScale.set(0.55, 0.55);
      } else {
        const { map, bumpMap, roughnessMap } = createFacadeTexture(extDef.colorHex, style, this.anisotropy, 4, 1.5);
        this.exteriorMat.map = map;
        this.exteriorMat.normalMap = null;
        this.exteriorMat.bumpMap = bumpMap;
        this.exteriorMat.roughnessMap = roughnessMap;
        this.exteriorMat.bumpScale = 0.022;
      }
      this.exteriorMat.color.set('#ffffff');
      this.exteriorMat.needsUpdate = true;
    }

    const signDef = getCustomizationById(custom.signboardId);
    if (signDef) {
      const signTex = createSignboardTexture(
        this.shopState.shopName,
        signDef.colorHex,
        signDef.secondaryHex ?? '#ffffff',
        this.anisotropy,
      );
      const mat = this.signboardMesh.material as THREE.MeshStandardMaterial;
      mat.map?.dispose();
      mat.map = signTex;
      mat.emissive.set(signDef.id === 'sign_classic_board' ? '#000000' : signDef.colorHex);
      mat.emissiveIntensity = signDef.id === 'sign_classic_board' ? 0 : 0.25;
      mat.needsUpdate = true;
    }

    const ambientDef = getCustomizationById(custom.ambientLightId);
    if (ambientDef) {
      this.interiorLights.forEach((l) => l.color.set(ambientDef.colorHex));
    }

    const shelfDef = getCustomizationById(custom.shelfStyleId);
    if (shelfDef) {
      for (const h of this.shelfHandles.values()) {
        h.deckMat.color.set(shelfDef.colorHex);
        h.frameMat.color.set(shelfDef.secondaryHex ?? '#475569');
      }
    }

    const checkoutDef = getCustomizationById(custom.checkoutStyleId);
    if (checkoutDef) {
      for (const ch of this.checkoutHandles.values()) {
        ch.bodyMat.color.set(checkoutDef.colorHex);
        ch.trimMat.color.set(checkoutDef.secondaryHex ?? '#334155');
      }
    }

    while (this.ceilingFixturesGroup.children.length > 0) {
      this.ceilingFixturesGroup.remove(this.ceilingFixturesGroup.children[0]);
    }
    this.ceilingEmissiveMats = [];
    const ceilDef = getCustomizationById(custom.ceilingLightId);
    const xCols =
      this.shopState.hallTier >= 5
        ? [-9.6, -4.8, 0, 4.8, 9.6]
        : this.shopState.hallTier >= 4
          ? [-7.5, -2.5, 2.5, 7.5]
          : this.shopState.hallTier >= 3
            ? [-5.2, 0, 5.2]
            : [-2.8, 2.8];
    const zRows =
      this.shopState.hallTier >= 5
        ? [-15.2, -11.2, -7.2, -3.2, 1.6]
        : this.shopState.hallTier >= 4
          ? [-13.5, -9.5, -5.5, -1.5, 2.0]
          : this.shopState.hallTier >= 3
            ? [-9.2, -5.2, -1.2, 2.0]
            : this.shopState.hallTier >= 2
              ? [-6.5, -2.5, 1.5]
              : [-3.2, 1.2];

    if (ceilDef?.decorType === 'hanging_light' || ceilDef?.decorType === 'spotlight') {
      const bulbMat = new THREE.MeshBasicMaterial({ color: '#fef08a' });
      if (ceilDef.decorType === 'hanging_light') {
        this.ceilingEmissiveMats.push(bulbMat);
      }
      for (const fx of xCols) {
        for (const fz of zRows) {
          if (ceilDef.decorType === 'hanging_light') {
            const cord = new THREE.Mesh(
              new THREE.CylinderGeometry(0.015, 0.015, 0.86, 6),
              new THREE.MeshBasicMaterial({ color: '#1e293b' }),
            );
            cord.position.set(fx, 4.53, fz);
            const shade = new THREE.Mesh(
              new THREE.ConeGeometry(0.24, 0.2, 12, 1, true),
              new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.4, side: THREE.DoubleSide }),
            );
            shade.position.set(fx, 4.10, fz);
            const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), bulbMat);
            bulb.position.set(fx, 4.04, fz);
            this.ceilingFixturesGroup.add(cord, shade, bulb);
          } else {
            const rail = new THREE.Mesh(
              new THREE.BoxGeometry(0.06, 0.04, 1.4),
              new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.4 }),
            );
            rail.position.set(fx, 4.92, fz);
            const head = new THREE.Mesh(
              new THREE.CylinderGeometry(0.055, 0.075, 0.16, 10),
              new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.35 }),
            );
            head.position.set(fx, 4.80, fz);
            head.rotation.x = 0.3;
            this.ceilingFixturesGroup.add(rail, head);
          }
        }
      }
    } else {
      const count = xCols.length * zRows.length;
      const housingInst = new THREE.InstancedMesh(
        new THREE.BoxGeometry(0.24, 0.04, 1.52),
        new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.45, metalness: 0.4 }),
        count,
      );
      const battenMat = new THREE.MeshBasicMaterial({ color: '#f8fafc' });
      this.ceilingEmissiveMats.push(battenMat);
      const battenInst = new THREE.InstancedMesh(
        new THREE.BoxGeometry(0.16, 0.045, 1.42),
        battenMat,
        count,
      );
      const dummy = new THREE.Object3D();
      let idx = 0;
      for (const fx of xCols) {
        for (const fz of zRows) {
          dummy.position.set(fx, 4.94, fz);
          dummy.updateMatrix();
          housingInst.setMatrixAt(idx, dummy.matrix);
          dummy.position.set(fx, 4.92, fz);
          dummy.updateMatrix();
          battenInst.setMatrixAt(idx, dummy.matrix);
          idx++;
        }
      }
      housingInst.computeBoundingSphere();
      battenInst.computeBoundingSphere();
      this.ceilingFixturesGroup.add(housingInst, battenInst);
    }
    this.applyStoreLightsState();

    // Recessed 4-way louvered HVAC ceiling diffusers for 5.0u ceiling
    [0, bounds.minZ + 3.0].forEach((vz) => {
      const vent = createCeilingAcDiffuserGroup();
      vent.position.set(0, 4.95, vz);
      this.ceilingFixturesGroup.add(vent);
    });

    // Hanging Department Aisle Signs raised for 5.0u ceiling
    while (this.departmentSignsGroup.children.length > 0) {
      this.departmentSignsGroup.remove(this.departmentSignsGroup.children[0]);
    }
    const deptSigns: Array<{ title: string; accent: string; x: number; z: number; minTier: number }> = [
      { title: 'Dairy & Chillers', accent: '#0284c7', x: -bounds.width * 0.25, z: -2.6, minTier: 1 },
      { title: 'Bakery & Snacks', accent: '#d97706', x: bounds.width * 0.22, z: -2.6, minTier: 2 },
      { title: 'Frozen & Drinks', accent: '#059669', x: 0, z: -7.8, minTier: 2 },
      { title: 'Hypermarket Bulk', accent: '#7c3aed', x: 0, z: -12.6, minTier: 4 },
    ];
    for (const ds of deptSigns) {
      if (this.shopState.hallTier >= ds.minTier) {
        const sign = createDepartmentSignGroup(ds.title, ds.accent, this.anisotropy);
        sign.position.set(ds.x, 4.18, ds.z);
        this.departmentSignsGroup.add(sign);
      }
    }

    // Physical 3D Corner Security CCTV Cameras ALWAYS mounted at upper 4 corners (+ extra aisle cams with upgrade)
    while (this.cctvGroup.children.length > 0) {
      this.cctvGroup.remove(this.cctvGroup.children[0]);
    }
    const camSpots: Array<[number, number]> = [
      [bounds.minX + 0.36, bounds.minZ + 0.36],
      [bounds.maxX - 0.36, bounds.minZ + 0.36],
      [bounds.minX + 0.36, 3.65],
      [bounds.maxX - 0.36, 3.65],
    ];
    if (this.shopState.upgrades?.cctvSecurity) {
      camSpots.push([-bounds.width * 0.24, bounds.centerZ], [bounds.width * 0.24, bounds.centerZ]);
    }
    for (const [cx, cz] of camSpots) {
      const cam = createCctvCameraGroup();
      cam.position.set(cx, 4.92, cz);
      cam.rotation.y = Math.atan2(-cx, bounds.centerZ - cz);
      this.cctvGroup.add(cam);
    }

    while (this.decorGroup.children.length > 0) {
      this.decorGroup.remove(this.decorGroup.children[0]);
    }
    this.clockHands = null;
    const backWallZ = bounds.minZ + 0.08;
    for (const decorId of custom.activeDecorIds) {
      if (decorId === 'decor_led_strips') {
        const ledMat = new THREE.MeshBasicMaterial({ color: '#38bdf8' });
        const stripL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, bounds.depth - 0.8), ledMat);
        stripL.position.set(bounds.minX + 0.12, 4.78, bounds.centerZ);
        const stripR = stripL.clone();
        stripR.position.x = bounds.maxX - 0.12;
        this.decorGroup.add(stripL, stripR);
        continue;
      }
      const built = createDecorObject(decorId, this.anisotropy, backWallZ);
      this.decorGroup.add(built.group);
      if (built.clockHands) {
        this.clockHands = built.clockHands;
      }
    }

    // Framed interior promotional wall posters (elevated at y=2.95 above shelves)
    const posterL = createInteriorWallPosterGroup('FARM PRODUCE', 'FRESH HARVEST DAILY', '#16a34a', this.anisotropy);
    posterL.position.set(bounds.minX + 0.105, 2.95, bounds.centerZ + 0.6);
    posterL.rotation.y = Math.PI / 2;

    const posterR = createInteriorWallPosterGroup('DAILY DAIRY', 'CHILLED AT 4°C', '#0284c7', this.anisotropy);
    posterR.position.set(bounds.maxX - 0.105, 2.95, bounds.centerZ + 0.6);
    posterR.rotation.y = -Math.PI / 2;

    const posterB = createInteriorWallPosterGroup('ARTISAN BAKERY', 'OVEN WARM EVERY MORNING', '#d97706', this.anisotropy);
    posterB.position.set(bounds.minX + 1.85, 2.95, bounds.minZ + 0.105);

    this.decorGroup.add(posterL, posterR, posterB);

    // Architectural interior wall pilasters for depth along side walls
    const pilasterMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.65 });
    const pilasterGeo = new THREE.BoxGeometry(0.08, 4.76, 0.24);
    [bounds.minZ + 2.2, bounds.centerZ - 1.4, bounds.centerZ + 2.2].forEach((pz) => {
      if (pz > bounds.minZ + 0.6 && pz < 3.4) {
        const pL = new THREE.Mesh(pilasterGeo, pilasterMat);
        pL.position.set(bounds.minX + 0.1, 2.52, pz);
        const pR = new THREE.Mesh(pilasterGeo, pilasterMat);
        pR.position.set(bounds.maxX - 0.1, 2.52, pz);
        this.decorGroup.add(pL, pR);
      }
    });
  }

  private updateOpenSignVisual(): void {
    const tex = createOpenSignTexture(this.shopState.isOpen, this.anisotropy);
    const mat = this.openSignMesh.material as THREE.MeshStandardMaterial;
    mat.map?.dispose();
    mat.map = tex;
    mat.emissive.set(this.shopState.isOpen ? '#15803d' : '#7f1d1d');
    mat.emissiveIntensity = 0.35;
    mat.needsUpdate = true;
  }

  private removeInteractable(obj: THREE.Object3D): void {
    const idx = this.interactables.indexOf(obj);
    if (idx >= 0) this.interactables.splice(idx, 1);
  }

  private syncShelvesFromState(): void {
    const activeIds = new Set(this.shopState.shelves.map((s) => s.id));
    for (const [id, handle] of this.shelfHandles.entries()) {
      const shelf = this.shopState.shelves.find((s) => s.id === id);
      const desiredCatalog = shelf ? getShelfCatalogId(shelf) : '';
      if (!activeIds.has(id) || this.shelfCatalogCache.get(id) !== desiredCatalog) {
        this.scene.remove(handle.group);
        this.removeInteractable(handle.hitboxMesh);
        handle.priceTex.dispose();
        this.shelfHandles.delete(id);
        this.shelfMetaCache.delete(id);
        this.shelfCatalogCache.delete(id);
      }
    }

    for (const shelf of this.shopState.shelves) {
      const cid = getShelfCatalogId(shelf);
      let handle = this.shelfHandles.get(shelf.id);
      if (!handle) {
        handle = createShelfGroup(shelf.id, this.anisotropy, cid);
        this.scene.add(handle.group);
        this.interactables.push(handle.hitboxMesh);
        this.shelfHandles.set(shelf.id, handle);
        this.shelfCatalogCache.set(shelf.id, cid);
      }

      handle.group.visible = this.movingFixtureId !== shelf.id;
      handle.group.position.set(shelf.x, getFloorBaseY(shelf.floor ?? 1), shelf.z);
      handle.group.rotation.y = shelf.rotationY;

      const prod = getProductById(shelf.productId);
      const effectivePrice = prod
        ? getEffectiveSellPricePaise(prod.sellPricePaise, prod.category, this.shopState, prod.id)
        : 0;
      const metaKey = `${cid}:${shelf.productId ?? ''}:${shelf.quantity}:${shelf.capacity}:${shelf.styleId}:${effectivePrice}`;
      if (this.shelfMetaCache.get(shelf.id) !== metaKey) {
        this.shelfMetaCache.set(shelf.id, metaKey);
        this.refreshShelfVisual(shelf, handle);
      }
    }
  }

  private refreshShelfVisual(shelf: ShelfState, handle: ShelfVisualHandle): void {
    const prod = getProductById(shelf.productId);
    const effectivePrice = prod
      ? getEffectiveSellPricePaise(prod.sellPricePaise, prod.category, this.shopState, prod.id)
      : undefined;
    updateShelfHeaderCanvas(handle, prod, shelf.quantity, shelf.capacity, effectivePrice);

    while (handle.productSlotsGroup.children.length > 0) {
      handle.productSlotsGroup.remove(handle.productSlotsGroup.children[0]);
    }
    if (!prod || shelf.quantity <= 0) return;

    const slots = handle.slotPositions;
    const count = Math.min(shelf.quantity, shelf.capacity, slots.length);
    for (let i = 0; i < count; i++) {
      const mesh = createProductMesh(prod, this.productTextures, this.anisotropy, handle.slotScale);
      mesh.position.copy(slots[i]);
      handle.productSlotsGroup.add(mesh);
    }
  }

  private syncFurnitureFromState(): void {
    const activeCheckouts = new Set<string>();
    const activePcs = new Set<string>();
    const activeDecors = new Set<string>();

    let checkoutLaneIdx = 0;
    for (const item of this.shopState.furniture) {
      if (item.kind === 'checkout') {
        checkoutLaneIdx += 1;
        activeCheckouts.add(item.id);
        let ch = this.checkoutHandles.get(item.id);
        if (!ch || this.checkoutCatalogCache.get(item.id) !== item.catalogId) {
          if (ch) {
            this.scene.remove(ch.group);
            this.removeInteractable(ch.registerHitbox);
            if (ch.lWingHitbox) this.removeInteractable(ch.lWingHitbox);
            this.removeInteractable(ch.cardTerminalHitbox);
            this.removeInteractable(ch.cashDrawerHitbox);
            for (const btn of ch.keypadButtons) this.removeInteractable(btn);
            for (const slot of ch.cashSlotMeshes) this.removeInteractable(slot);
            this.removeInteractable(ch.cashResetMesh);
            ch.monitorTex.dispose();
            ch.customerDisplayTex.dispose();
            ch.cardTerminalTex.dispose();
            ch.beltTex?.dispose();
            ch.beltBumpTex?.dispose();
          }
          const def = getFurnitureById(item.catalogId);
          const variant =
            def?.variant === 'self_checkout'
              ? 'self_checkout'
              : def?.variant === 'express'
                ? 'express'
                : 'classic';
          ch = createCheckoutGroup(this.anisotropy, item.id, variant, checkoutLaneIdx);
          this.scene.add(ch.group);
          this.interactables.push(
            ch.registerHitbox,
            ch.cardTerminalHitbox,
            ch.cashDrawerHitbox,
            ch.cashResetMesh,
            ...ch.keypadButtons,
            ...ch.cashSlotMeshes,
          );
          if (ch.lWingHitbox) this.interactables.push(ch.lWingHitbox);
          this.checkoutHandles.set(item.id, ch);
          this.checkoutCatalogCache.set(item.id, item.catalogId);
        }
        ch.group.visible = this.movingFixtureId !== item.id;
        ch.group.position.set(item.x, getFloorBaseY(item.floor ?? 1), item.z);
        ch.group.rotation.y = item.rotationY;
      } else if (item.kind === 'computer') {
        activePcs.add(item.id);
        let pc = this.pcHandles.get(item.id);
        if (!pc || pc.catalogId !== item.catalogId) {
          if (pc) {
            this.scene.remove(pc.group);
            pc.group.traverse((c) => this.removeInteractable(c));
          }
          const def = getFurnitureById(item.catalogId);
          const grp =
            def?.variant === 'office'
              ? createManagementDeskGroup(this.anisotropy, item.id)
              : createStoreHubDeskGroup(this.anisotropy, item.id);
          this.scene.add(grp);
          grp.traverse((c) => {
            if (c.userData?.interactType === 'management_pc') {
              this.interactables.push(c);
            }
          });
          pc = { group: grp, catalogId: item.catalogId };
          this.pcHandles.set(item.id, pc);
        }
        pc.group.visible = this.movingFixtureId !== item.id;
        pc.group.position.set(item.x, getFloorBaseY(item.floor ?? 1), item.z);
        pc.group.rotation.y = item.rotationY;
      } else if (item.kind === 'decor') {
        activeDecors.add(item.id);
        let dec = this.decorHandles.get(item.id);
        if (!dec || dec.catalogId !== item.catalogId) {
          if (dec) {
            this.scene.remove(dec.group);
            dec.group.traverse((c) => this.removeInteractable(c));
          }
          const grp = createPlaceableDecorGroup(
            item.id,
            item.catalogId,
            this.shopState.shopName,
            this.anisotropy,
          );
          this.scene.add(grp);
          grp.traverse((c) => {
            if (c.userData?.interactType === 'decor') {
              this.interactables.push(c);
            }
          });
          dec = { group: grp, catalogId: item.catalogId };
          this.decorHandles.set(item.id, dec);
        }
        dec.group.visible = this.movingFixtureId !== item.id;
        dec.group.position.set(item.x, getFloorBaseY(item.floor ?? 1), item.z);
        dec.group.rotation.y = item.rotationY;
      }
    }

    for (const [id, ch] of this.checkoutHandles.entries()) {
      if (!activeCheckouts.has(id)) {
        this.scene.remove(ch.group);
        this.removeInteractable(ch.registerHitbox);
        if (ch.lWingHitbox) this.removeInteractable(ch.lWingHitbox);
        this.removeInteractable(ch.cardTerminalHitbox);
        this.removeInteractable(ch.cashDrawerHitbox);
        for (const btn of ch.keypadButtons) this.removeInteractable(btn);
        for (const slot of ch.cashSlotMeshes) this.removeInteractable(slot);
        this.removeInteractable(ch.cashResetMesh);
        ch.monitorTex.dispose();
        ch.customerDisplayTex.dispose();
        ch.cardTerminalTex.dispose();
        ch.beltTex?.dispose();
        ch.beltBumpTex?.dispose();
        this.checkoutHandles.delete(id);
        this.checkoutCatalogCache.delete(id);
      }
    }
    for (const [id, pc] of this.pcHandles.entries()) {
      if (!activePcs.has(id)) {
        this.scene.remove(pc.group);
        pc.group.traverse((c) => this.removeInteractable(c));
        this.pcHandles.delete(id);
      }
    }
    for (const [id, dec] of this.decorHandles.entries()) {
      if (!activeDecors.has(id)) {
        this.scene.remove(dec.group);
        dec.group.traverse((c) => this.removeInteractable(c));
        this.decorHandles.delete(id);
      }
    }
  }

  private getFloorSurfaceY(z: number): number {
    if (z >= 9.4 && z <= 18.5) return this.roadTopY + 0.01;
    return z > 4.1 ? this.sidewalkTopY + 0.02 : FLOOR_1_Y;
  }

  private getBoxSurfaceY(box: Pick<BoxState, 'z' | 'floor'>): number {
    const f = box.floor ?? 1;
    if (f <= 0) return FLOOR_BASEMENT_Y;
    if (f >= 2) return getFloorBaseY(f);
    return this.getFloorSurfaceY(box.z);
  }

  private syncPromoBoardVisual(): void {
    if (!this.promoBoardHandle) return;
    const promo = this.shopState.activePromo ?? null;
    const prod = promo ? getProductById(promo.productId) : null;
    const effective = prod
      ? getEffectiveSellPricePaise(prod.sellPricePaise, prod.category, this.shopState, prod.id)
      : undefined;
    const market = prod
      ? getEffectiveSellPricePaise(
          prod.sellPricePaise,
          prod.category,
          { ...this.shopState, activePromo: null },
          prod.id,
        )
      : undefined;
    updatePromoBoardCanvas(this.promoBoardHandle, this.shopState.shopName, promo, effective, market);
  }

  private syncBoxesFromState(): void {
    const activeIds = new Set(this.shopState.boxes.map((b) => b.id));
    for (const [id, vis] of this.boxVisuals.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(vis.group);
        this.removeInteractable(vis.hitbox);
        this.boxVisuals.delete(id);
      }
    }

    for (const box of this.shopState.boxes) {
      if (box.id === this.heldBoxId) {
        const vis = this.boxVisuals.get(box.id);
        if (vis) vis.group.visible = false;
        continue;
      }

      let vis = this.boxVisuals.get(box.id);
      if (!vis) {
        vis = createCardboardBoxGroup(box.id, this.cardboardTex);
        this.scene.add(vis.group);
        this.interactables.push(vis.hitbox);
        this.boxVisuals.set(box.id, vis);
      }
      vis.group.visible = true;
      vis.group.scale.set(1, 1, 1);
      const body = this.physicsWorld.getBoxBody(box.id);
      const dropY = body ? body.y : box.y;
      vis.group.position.set(box.x, this.getBoxSurfaceY(box) + dropY, box.z);
      vis.group.rotation.set(body ? body.rotX : 0, box.rotationY, body ? body.rotZ : 0);
      setCardboardBoxFlapProgress(vis, this.boxFlapProgress.get(box.id) ?? (box.isOpen ? 1 : 0));
      applyBoxProductLabel(vis, getProductById(box.productId), this.anisotropy);
    }

    this.refreshHeldBoxVisual();
  }

  private refreshHeldBoxVisual(): void {
    const heldBox = this.shopState.boxes.find((b) => b.id === this.heldBoxId) ?? null;
    this.callbacks.onHeldBoxChange(heldBox ? { ...heldBox } : null);

    if (!heldBox) {
      this.handsHandle.heldBoxVisual.group.visible = false;
      applyBoxProductLabel(this.handsHandle.heldBoxVisual, undefined, this.anisotropy);
      this.handsHandle.leftArm.position.set(-0.28, -0.44, -0.28);
      this.handsHandle.rightArm.position.set(0.28, -0.44, -0.28);
      return;
    }

    this.handsHandle.heldBoxVisual.group.visible = true;
    setCardboardBoxFlapProgress(this.handsHandle.heldBoxVisual, this.heldBoxFlapProgress);
    this.handsHandle.leftArm.position.set(-0.22, -0.24, -0.4);
    this.handsHandle.rightArm.position.set(0.22, -0.24, -0.4);

    while (this.handsHandle.heldItemsGroup.children.length > 0) {
      this.handsHandle.heldItemsGroup.remove(this.handsHandle.heldItemsGroup.children[0]);
    }
    const prod = getProductById(heldBox.productId);
    applyBoxProductLabel(this.handsHandle.heldBoxVisual, prod, this.anisotropy);
    if (prod && heldBox.quantity > 0) {
      const visibleCount = Math.min(heldBox.quantity, 12);
      for (let i = 0; i < visibleCount; i++) {
        const col = i % 4;
        const row = Math.floor(i / 4) % 3;
        const m = createProductMesh(prod, this.productTextures, this.anisotropy, 0.72);
        m.position.set(-0.13 + col * 0.088, 0.01, -0.09 + row * 0.09);
        this.handsHandle.heldItemsGroup.add(m);
      }
    }
  }

  private getCheckoutHandleForSession(): CheckoutVisualHandle | undefined {
    const cid = this.activeCheckoutSession?.checkoutId;
    if (cid && this.checkoutHandles.has(cid)) {
      return this.checkoutHandles.get(cid);
    }
    return this.checkoutHandles.values().next().value;
  }

  private updateCheckoutVisuals(): void {
    const sessionCheckoutId =
      this.activeCheckoutSession?.checkoutId ?? this.checkoutHandles.keys().next().value;
    this.conveyorAnimItems = [];

    for (const [cid, handle] of this.checkoutHandles.entries()) {
      const isTarget = this.activeCheckoutSession && cid === sessionCheckoutId;
      updateBillingMonitorCanvas(
        handle,
        isTarget ? this.activeCheckoutSession : null,
        this.shopState.shopName,
      );
      updateCardTerminalCanvas(handle, isTarget ? this.activeCheckoutSession : null);

      while (handle.conveyorItemsGroup.children.length > 0) {
        const child = handle.conveyorItemsGroup.children[0];
        this.removeInteractable(child);
        handle.conveyorItemsGroup.remove(child);
      }

      if (!isTarget || !this.activeCheckoutSession) continue;

      const catId = this.checkoutCatalogCache.get(cid) ?? '';
      const isSelf = catId.includes('self');
      const isExpress = catId.includes('express') || isSelf;
      const scanX = isSelf ? -0.18 : isExpress ? -0.32 : -0.55;

      this.activeCheckoutSession.items.forEach((item, idx) => {
        const prod = getProductById(item.productId);
        if (!prod) return;
        const mesh = createProductMesh(prod, this.productTextures, this.anisotropy, 0.92);
        const col = idx % (isExpress ? 3 : 5);
        const row = Math.floor(idx / (isExpress ? 3 : 5));
        const targetX = item.scanned
          ? (isSelf ? -0.45 : isExpress ? -0.6 : -0.94) - (idx % 3) * 0.07
          : (isSelf ? 0.04 : isExpress ? 0.24 : 0.42) - col * 0.19;
        const targetZ = item.scanned
          ? 0.05 + (idx % 2) * 0.14
          : row % 2 === 0
            ? -0.05
            : 0.13;
        mesh.position.set(item.scanned ? scanX : targetX, 0, targetZ);
        handle.conveyorItemsGroup.add(mesh);

        if (item.scanned) {
          this.conveyorAnimItems.push({ mesh, targetX, targetZ });
        } else {
          const hit = new THREE.Mesh(
            new THREE.BoxGeometry(0.24, 0.28, 0.24),
            new THREE.MeshBasicMaterial({ visible: false }),
          );
          hit.position.copy(mesh.position);
          hit.position.y += 0.14;
          hit.userData = { interactType: 'conveyor_item', itemUid: item.uid };
          hit.layers.set(1);
          handle.conveyorItemsGroup.add(hit);
          this.interactables.push(hit);
        }
      });
    }
  }

  // ============================================================================
  // Public Layout Editing Mode API
  // ============================================================================

  public setLayoutMode(enabled: boolean): void {
    if (this.layoutMode === enabled) return;
    this.layoutMode = enabled;
    this.handsHandle.group.visible = !enabled && this.isPlaying;
    if (!enabled) {
      this.placingNewCatalogId = null;
      this.restoreMovingVisibility();
      this.movingFixtureId = null;
      this.movingCatalogId = null;
      this.hoveredFixtureId = null;
      this.hoveredFixtureKind = null;
      this.placementGhost.group.visible = false;
      this.floorGridHelper.visible = false;
      this.rebuildStaticColliders();
      this.setPromptIfChanged(null);
    } else {
      if (this.heldBoxId) {
        this.dropHeldBoxOnFloor();
      }
      this.floorGridHelper.visible = this.gridSnap;
      this.updateLayoutModeTick(1.0);
    }
    this.emitLayoutPlacementInfo(true);
    this.renderFrame();
  }

  public isLayoutModeActive(): boolean {
    return this.layoutMode;
  }

  public toggleGridSnap(): void {
    this.gridSnap = !this.gridSnap;
    if (this.layoutMode) {
      this.floorGridHelper.visible = this.gridSnap;
      this.updateLayoutModeTick(1.0);
      this.renderFrame();
    }
    this.emitLayoutPlacementInfo(true);
  }

  public startPlacingNewFurniture(catalogId: string): void {
    const def = getFurnitureById(catalogId);
    if (!def) return;
    if (!this.shopState.furnitureInventory.includes(catalogId)) {
      this.callbacks.onToast(`${def.name} is not in furniture storage.`, 'warning');
      return;
    }
    this.layoutMode = true;
    this.handsHandle.group.visible = false;
    this.restoreMovingVisibility();
    this.movingFixtureId = null;
    this.movingCatalogId = null;
    this.placingNewCatalogId = catalogId;
    this.ghostTargetRotY = 0;
    this.placementGhost.setDimensions(def.width, def.height, def.depth);
    this.placementGhost.group.visible = true;
    this.floorGridHelper.visible = this.gridSnap;
    this.updateLayoutModeTick(1.0);
    this.emitLayoutPlacementInfo(true);
    this.renderFrame();
  }

  public clearActiveGhostOnly(): void {
    if (!this.placingNewCatalogId && !this.movingFixtureId) return;
    this.placingNewCatalogId = null;
    this.restoreMovingVisibility();
    this.movingFixtureId = null;
    this.movingCatalogId = null;
    this.placementGhost.group.visible = false;
    this.rebuildStaticColliders();
    this.emitLayoutPlacementInfo(true);
  }

  public cancelActivePlacement(): void {
    if (!this.layoutMode) return;
    if (this.placingNewCatalogId || this.movingFixtureId) {
      this.clearActiveGhostOnly();
      this.updateLayoutModeTick(1.0);
      this.renderFrame();
    } else {
      this.setLayoutMode(false);
    }
  }

  public rotateActiveGhost(direction: 1 | -1 = 1, snap90 = true): void {
    if (!this.layoutMode) return;
    if (!this.placingNewCatalogId && !this.movingCatalogId) return;
    this.ghostTargetRotY = stepRotation(this.ghostTargetRotY, direction, snap90);
    this.updateGhostTargetAndValidation(1.0);
    this.emitLayoutPlacementInfo(true);
    this.renderFrame();
  }

  public packSelectedOrHoveredFixture(): void {
    if (!this.layoutMode) return;
    const targetId = this.movingFixtureId ?? this.hoveredFixtureId;
    if (!targetId) {
      this.callbacks.onToast('Aim at a fixture to pack it into storage.', 'info');
      return;
    }
    const prevSnap = captureLayoutSnapshot(this.shopState);
    const res = packFixtureToInventory(this.shopState, targetId);
    if (!res.ok) {
      this.callbacks.onToast(res.error, 'warning');
      return;
    }
    this.callbacks.onPushLayoutHistory?.(prevSnap);
    this.movingFixtureId = null;
    this.movingCatalogId = null;
    this.hoveredFixtureId = null;
    this.placementGhost.group.visible = false;
    this.sound.playBoxHandle(true);
    this.syncState(res.state);
    this.callbacks.onStateSync(structuredClone(res.state));
    this.callbacks.onToast('Fixture packed into store furniture storage.', 'success');
    this.emitLayoutPlacementInfo(true);
  }

  private restoreMovingVisibility(): void {
    if (!this.movingFixtureId) return;
    const sh = this.shelfHandles.get(this.movingFixtureId);
    if (sh) sh.group.visible = true;
    const ch = this.checkoutHandles.get(this.movingFixtureId);
    if (ch) ch.group.visible = true;
    const pc = this.pcHandles.get(this.movingFixtureId);
    if (pc) pc.group.visible = true;
    const dec = this.decorHandles.get(this.movingFixtureId);
    if (dec) dec.group.visible = true;
  }

  private getTargetLayoutFloor(): number {
    return Math.max(
      1,
      Math.min(this.shopState.upperFloorTier ?? 1, getFloorIndexFromY(this.playerPos.y - 1.7)),
    );
  }

  private pickUpFixtureForMove(fixtureId: string): void {
    const shelf = this.shopState.shelves.find((s) => s.id === fixtureId);
    const furn = this.shopState.furniture.find((f) => f.id === fixtureId);
    if (!shelf && !furn) return;

    this.placingNewCatalogId = null;
    this.restoreMovingVisibility();

    const cid = shelf ? getShelfCatalogId(shelf) : furn!.catalogId;
    const def = getFurnitureById(cid);
    const dim = getFixtureDimensions(cid);
    const fFloor = shelf ? (shelf.floor ?? 1) : (furn!.floor ?? 1);
    this.movingFixtureId = fixtureId;
    this.movingCatalogId = cid;
    this.ghostTargetX = shelf ? shelf.x : furn!.x;
    this.ghostTargetZ = shelf ? shelf.z : furn!.z;
    this.ghostTargetRotY = shelf ? shelf.rotationY : furn!.rotationY;

    this.restoreMovingVisibility();
    const sh = this.shelfHandles.get(fixtureId);
    if (sh) sh.group.visible = false;
    const ch = this.checkoutHandles.get(fixtureId);
    if (ch) ch.group.visible = false;
    const pc = this.pcHandles.get(fixtureId);
    if (pc) pc.group.visible = false;
    const dec = this.decorHandles.get(fixtureId);
    if (dec) dec.group.visible = false;

    this.placementGhost.setDimensions(dim.width, dim.height, dim.depth);
    this.placementGhost.group.position.set(this.ghostTargetX, getFloorBaseY(fFloor), this.ghostTargetZ);
    this.placementGhost.group.rotation.y = this.ghostTargetRotY;
    this.placementGhost.group.visible = true;
    this.rebuildStaticColliders();
    this.sound.playBoxHandle(true);
    this.callbacks.onToast(`Moving ${def?.name ?? 'fixture'} — [R] Rotate · [Click/E] Place`, 'info');
    this.emitLayoutPlacementInfo(true);
  }

  private confirmGhostPlacement(): void {
    const cid = this.placingNewCatalogId ?? this.movingCatalogId;
    if (!cid) return;
    if (!this.ghostValid) {
      this.callbacks.onToast(this.ghostReason ?? 'Cannot place fixture here.', 'warning');
      return;
    }

    const targetFloor = this.getTargetLayoutFloor();
    const prevSnap = captureLayoutSnapshot(this.shopState);
    if (this.placingNewCatalogId) {
      const newId = `furn-${Date.now().toString(36)}-${Math.floor(Math.random() * 1000)}`;
      const res = placeNewFurnitureFromInventory(
        this.shopState,
        this.placingNewCatalogId,
        this.ghostTargetX,
        this.ghostTargetZ,
        this.ghostTargetRotY,
        newId,
        targetFloor,
      );
      if (!res.ok) {
        this.callbacks.onToast(res.error, 'warning');
        return;
      }
      this.callbacks.onPushLayoutHistory?.(prevSnap);
      const placedCid = this.placingNewCatalogId;
      // Keep placing another if player owns duplicates in storage, else return to browse
      if (!res.state.furnitureInventory.includes(placedCid)) {
        this.placingNewCatalogId = null;
        this.placementGhost.group.visible = false;
      }
      this.sound.playBoxHandle(false);
      this.syncState(res.state);
      this.callbacks.onStateSync(structuredClone(res.state));
      const def = getFurnitureById(placedCid);
      this.callbacks.onToast(`Placed ${def?.name ?? 'fixture'}!`, 'success');
    } else if (this.movingFixtureId) {
      const res = moveExistingFixture(
        this.shopState,
        this.movingFixtureId,
        this.ghostTargetX,
        this.ghostTargetZ,
        this.ghostTargetRotY,
        targetFloor,
      );
      if (!res.ok) {
        this.callbacks.onToast(res.error, 'warning');
        return;
      }
      this.callbacks.onPushLayoutHistory?.(prevSnap);
      this.movingFixtureId = null;
      this.movingCatalogId = null;
      this.placementGhost.group.visible = false;
      this.sound.playBoxHandle(false);
      this.syncState(res.state);
      this.callbacks.onStateSync(structuredClone(res.state));
    }
    this.emitLayoutPlacementInfo(true);
  }

  private updateGhostTargetAndValidation(dt: number): void {
    const cid = this.placingNewCatalogId ?? this.movingCatalogId;
    if (!this.layoutMode || !cid) return;

    const targetFloor = this.getTargetLayoutFloor();
    const floorY = getFloorBaseY(targetFloor);
    _floorPlane.constant = -floorY;
    this.floorGridHelper.position.y = floorY + 0.004;

    this.raycaster.setFromCamera(_rayOrigin, this.camera);
    let rawX = this.playerPos.x;
    let rawZ = this.playerPos.z - 2.2;
    const hitFloor = this.raycaster.ray.intersectPlane(_floorPlane, _floorHit);
    if (hitFloor && hitFloor.distanceTo(this.camera.position) < 8.5) {
      rawX = hitFloor.x;
      rawZ = hitFloor.z;
    } else {
      _vec3C.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
      rawX = this.camera.position.x + _vec3C.x * 3.0;
      rawZ = this.camera.position.z + _vec3C.z * 3.0;
    }

    const dim = getFixtureDimensions(cid);
    const snapped = snapPosition(rawX, rawZ, this.gridSnap, 0.5);
    const clamped = clampPositionInsideHall(
      snapped.x,
      snapped.z,
      dim.width,
      dim.depth,
      this.ghostTargetRotY,
      this.shopState.hallTier,
    );
    this.ghostTargetX = clamped.x;
    this.ghostTargetZ = clamped.z;

    const existing = collectAllFixtures(this.shopState.shelves, this.shopState.furniture);
    const check = validateFurniturePlacement(
      {
        id: this.movingFixtureId ?? undefined,
        catalogId: cid,
        x: this.ghostTargetX,
        z: this.ghostTargetZ,
        rotationY: this.ghostTargetRotY,
        floor: targetFloor,
      },
      existing,
      this.shopState.hallTier,
      this.shopState.upperFloorTier ?? 1,
    );
    this.ghostValid = check.valid;
    this.ghostReason = check.reason;

    const dampFactor = Math.min(1, dt >= 1 ? 1 : 1 - Math.exp(-26 * dt));
    this.placementGhost.group.position.x = THREE.MathUtils.lerp(
      this.placementGhost.group.position.x,
      this.ghostTargetX,
      dampFactor,
    );
    this.placementGhost.group.position.z = THREE.MathUtils.lerp(
      this.placementGhost.group.position.z,
      this.ghostTargetZ,
      dampFactor,
    );
    this.placementGhost.group.position.y = floorY;
    const angleDiff = shortestAngleDiff(this.placementGhost.group.rotation.y, this.ghostTargetRotY);
    this.placementGhost.group.rotation.y += angleDiff * dampFactor;
    this.placementGhost.setValid(this.ghostValid);
  }

  private emitLayoutPlacementInfo(force = false): void {
    const cid = this.placingNewCatalogId ?? this.movingCatalogId;
    const def = getFurnitureById(cid);
    const mode: LayoutPlacementInfo['mode'] = this.placingNewCatalogId
      ? 'placing_new'
      : this.movingFixtureId
        ? 'moving'
        : 'browse';
    const deg = Math.round(((this.ghostTargetRotY * 180) / Math.PI + 360) % 360);
    const info: LayoutPlacementInfo = {
      active: this.layoutMode,
      mode,
      catalogId: cid,
      fixtureId: this.movingFixtureId ?? this.hoveredFixtureId,
      fixtureName: def?.name ?? null,
      valid: this.ghostValid,
      reason: this.ghostReason,
      rotationDeg: deg,
      gridSnap: this.gridSnap,
      canPackHovered: Boolean(this.movingFixtureId || this.hoveredFixtureId),
    };
    const key = JSON.stringify(info);
    if (!force && key === this.lastLayoutInfoKey) return;
    this.lastLayoutInfoKey = key;
    this.callbacks.onLayoutPlacementChange?.(info);
  }

  // ============================================================================
  // Settings, Pointer Lock & Checkout Public Methods
  // ============================================================================

  public isCctvModeActive(): boolean {
    return this.cctvModeActive;
  }

  public setCctvMode(active: boolean): void {
    if (this.cctvModeActive === active) return;
    this.cctvModeActive = active;
    if (active) {
      if (this.layoutMode) {
        this.setLayoutMode(false);
      }
      this.keysPressed.clear();
      this.exitPointerLock();
      this.handsHandle.group.visible = false;
      this.setPromptIfChanged(null);
      this.emitInspectorIfChanged(null);
    } else {
      this.handsHandle.group.visible = this.isPlaying && !this.layoutMode;
    }
    this.callbacks.onCctvChange?.(active);
  }

  public setPlaying(playing: boolean): void {
    this.isPlaying = playing;
    if (playing) {
      this.keysPressed.clear();
    } else {
      if (this.cctvModeActive) this.setCctvMode(false);
      this.sound.stopAmbient();
      this.exitPointerLock();
      this.emitInspectorIfChanged(null);
    }
  }

  public setPlayerPose(x: number, z: number, yaw: number, feetY?: number, pitch?: number): void {
    const eyeY = typeof feetY === 'number' ? feetY + 1.7 : 1.7;
    const nextPitch = typeof pitch === 'number' && Number.isFinite(pitch) ? THREE.MathUtils.clamp(pitch, -1.45, 1.45) : -0.04;
    this.playerPos.set(x, eyeY, z);
    this.yaw = yaw;
    this.targetYaw = yaw;
    this.pitch = nextPitch;
    this.targetPitch = nextPitch;
    this.camera.position.set(x, eyeY, z);
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    const newFloor = getFloorIndexFromY(eyeY - 1.7);
    if (newFloor !== this.currentPlayerFloor) {
      this.currentPlayerFloor = newFloor;
      this.callbacks.onPlayerFloorChange?.(newFloor);
    }
  }

  public setOverlayOpen(open: boolean): void {
    this.isOverlayOpen = open;
    if (open) {
      this.keysPressed.clear();
      this.exitPointerLock();
      this.emitInspectorIfChanged(null);
    } else if (this.isPlaying && !this.cctvModeActive) {
      this.keysPressed.clear();
      this.requestPointerLock();
    }
  }

  public requestPointerLock(): void {
    if (!this.isPlaying || this.isOverlayOpen) return;
    try {
      const res = this.renderer.domElement.requestPointerLock?.() as unknown;
      if (res && typeof (res as Promise<void>).catch === 'function') {
        (res as Promise<void>).catch(() => {});
      }
    } catch {
      // Headless or iframe fallback uses drag look
    }
  }

  public exitPointerLock(): void {
    try {
      if (document.pointerLockElement) {
        document.exitPointerLock?.();
      }
    } catch {
      // ignore
    }
  }

  public updateGraphicsSettings(next: GraphicsSettings): void {
    this.graphics = { ...next };
    this.applyGraphicsToRenderer();
    this.sound.setVolumes(next.masterVolume, next.sfxVolume, next.ambientVolume);
  }

  public updateKeyBindings(next: KeyBindings): void {
    this.keyBindings = { ...next };
  }

  private applyGraphicsToRenderer(): void {
    this.gfxPipeline?.applySettings(this.graphics, this.sunLight);
  }

  private renderFrame(): void {
    this.gfxPipeline?.render();
  }

  public scanItemByUid(itemUid: string): CheckoutSession | null {
    if (!this.activeCheckoutSession) return null;
    const item = this.activeCheckoutSession.items.find((i) => i.uid === itemUid);
    if (!item || item.scanned) return this.activeCheckoutSession;

    item.scanned = true;
    this.activeCheckoutSession.scannedTotalPaise = this.activeCheckoutSession.items.reduce(
      (sum, it) => sum + (it.scanned ? it.pricePaise : 0),
      0,
    );
    this.activeCheckoutSession.allScanned = this.activeCheckoutSession.items.every((it) => it.scanned);

    if (this.activeCheckoutSession.allScanned && !this.activeCheckoutSession.paymentMethod) {
      const cust = this.customers.find((c) => c.id === this.activeCheckoutSession?.customerId);
      const method = cust?.paymentMethod ?? 'cash';
      this.activeCheckoutSession.paymentMethod = method;
      this.activeCheckoutSession.cardTapped = false;
      this.activeCheckoutSession.cardInputText = '';
      this.activeCheckoutSession.changeGivenPaise = 0;
      if (method === 'cash') {
        this.activeCheckoutSession.cashTenderedPaise = chooseCustomerCashTenderedPaise(
          this.activeCheckoutSession.scannedTotalPaise,
        );
        this.activeCheckoutSession.cashDrawerOpened = true;
      }
    }

    this.sound.playScannerBeep();
    if (this.activeCheckoutSession.checkoutId) {
      this.checkoutFx.set(this.activeCheckoutSession.checkoutId, {
        scanFlash: 0.35,
        beltScroll: 0.48,
      });
    }
    this.updateCheckoutVisuals();

    if (this.activeCheckoutSession.allScanned) {
      if (this.activeCheckoutSession.paymentMethod === 'cash') {
        this.setCashDrawerOpen(true);
        const tendered = this.activeCheckoutSession.cashTenderedPaise ?? this.activeCheckoutSession.scannedTotalPaise;
        const changeDue = Math.max(0, tendered - this.activeCheckoutSession.scannedTotalPaise);
        this.callbacks.onToast(
          changeDue === 0
            ? `Exact Cash Received (${formatINR(tendered)}). Click Drawer to complete!`
            : `Cash Received ${formatINR(tendered)} · Select ${formatINR(changeDue)} in Drawer!`,
          'info',
        );
      } else {
        this.callbacks.onToast('All items scanned! Click Customer Card or POS Terminal to tap.', 'info');
      }
    }

    const copy = structuredClone(this.activeCheckoutSession);
    this.callbacks.onCheckoutSessionUpdate(copy);
    return copy;
  }

  private tapActiveCustomerCard(): void {
    const sess = this.activeCheckoutSession;
    if (!sess) return;
    if (!sess.allScanned) {
      this.callbacks.onToast('Scan all items on the belt first.', 'info');
      return;
    }
    if (sess.paymentMethod !== 'card') {
      this.callbacks.onToast('Customer is paying with Cash — use the Cash Drawer.', 'info');
      return;
    }
    if (!sess.cardTapped) {
      sess.cardTapped = true;
      sess.errorMessage = null;
      this.sound.playKeypadBeep(true);
      this.updateCheckoutVisuals();
      this.callbacks.onCheckoutSessionUpdate(structuredClone(sess));
      this.callbacks.onToast(
        `Card tapped! Enter ${formatINR(sess.scannedTotalPaise)} on POS keypad & press OK.`,
        'info',
      );
      return;
    }
    if (sess.cardInputText && sess.cardInputText.trim().length > 0) {
      this.handlePosKeypadPress('OK');
    } else {
      this.callbacks.onToast(
        `Enter exact total ${formatINR(sess.scannedTotalPaise)} on the POS keypad & press OK.`,
        'info',
      );
    }
  }

  private handlePosKeypadPress(keyVal: string): void {
    const sess = this.activeCheckoutSession;
    if (!sess || !sess.allScanned) {
      this.callbacks.onToast('Scan all items on the belt before using POS keypad.', 'info');
      return;
    }
    if (sess.paymentMethod !== 'card') {
      this.callbacks.onToast('Customer is paying with Cash — assemble change in Cash Drawer.', 'info');
      return;
    }
    if (!sess.cardTapped) {
      sess.cardTapped = true;
    }

    if (keyVal === 'OK') {
      const check = validateCardPayment(sess, sess.cardInputText ?? '');
      if (check.ok) {
        this.completeActiveCheckoutSaleInWorld('card');
      } else {
        sess.errorMessage = check.error;
        this.sound.playErrorTone();
        this.updateCheckoutVisuals();
        this.callbacks.onCheckoutSessionUpdate(structuredClone(sess));
        this.callbacks.onToast(check.error, 'warning');
      }
      return;
    }

    const updated = applyCardKeypadInput(sess, keyVal);
    updated.errorMessage = null;
    this.activeCheckoutSession = updated;
    this.sound.playKeypadBeep(false);
    this.updateCheckoutVisuals();
    this.callbacks.onCheckoutSessionUpdate(structuredClone(updated));
  }

  private handleCashDenomClick(denomPaise: number, isNote: boolean, label: string): void {
    const sess = this.activeCheckoutSession;
    if (!sess || !sess.allScanned) {
      this.callbacks.onToast('Scan all items on the belt first.', 'info');
      return;
    }
    if (sess.paymentMethod !== 'cash') {
      this.callbacks.onToast('Customer is paying by Card — tap card on the POS terminal.', 'info');
      return;
    }
    if (!sess.cashDrawerOpened) {
      this.setCashDrawerOpen(true);
    }

    const updated = addCashChangeDenomination(sess, denomPaise);
    this.activeCheckoutSession = updated;
    this.sound.playCoinClink(isNote);

    const expected = getExpectedCashChangePaise(updated);
    const given = updated.changeGivenPaise ?? 0;

    if (given === expected) {
      this.completeActiveCheckoutSaleInWorld('cash');
      return;
    }

    if (given > expected) {
      this.sound.playErrorTone();
      this.callbacks.onToast(
        `Giving ${formatINR(given)} exceeds Change ${formatINR(expected)}! Click RST in drawer.`,
        'warning',
      );
    } else if (label) {
      this.callbacks.onToast(`Added ${label} (${formatINR(given)} / ${formatINR(expected)})`, 'info');
    }

    this.updateCheckoutVisuals();
    this.callbacks.onCheckoutSessionUpdate(structuredClone(updated));
  }

  private handleCashResetClick(): void {
    const sess = this.activeCheckoutSession;
    if (!sess || !sess.allScanned || sess.paymentMethod !== 'cash') return;
    this.activeCheckoutSession = resetCashChangeGiven(sess);
    this.sound.playKeypadBeep(false);
    this.updateCheckoutVisuals();
    this.callbacks.onCheckoutSessionUpdate(structuredClone(this.activeCheckoutSession));
    this.callbacks.onToast('Reset change tray counter to ₹0.', 'info');
  }

  private completeActiveCheckoutSaleInWorld(preferredMethod?: 'cash' | 'card'): boolean {
    const sess = this.activeCheckoutSession;
    if (!sess) return false;
    if (!sess.allScanned) {
      this.callbacks.onToast('Scan all items on the belt first before taking payment.', 'warning');
      return false;
    }
    const method = sess.paymentMethod ?? preferredMethod ?? 'cash';
    if (preferredMethod && sess.paymentMethod && sess.paymentMethod !== preferredMethod) {
      this.callbacks.onToast(
        sess.paymentMethod === 'cash'
          ? 'Customer is paying with Cash — click the open Cash Drawer or Cash in hand.'
          : 'Customer is paying by Card — click the Card Payment Machine or Card in hand.',
        'info',
      );
      return false;
    }
    const res = completeCheckoutTransaction(this.shopState, sess, Date.now());
    if (!res.ok) {
      this.callbacks.onToast(res.error, 'warning');
      return false;
    }
    this.shopState = res.state;
    if (method === 'card') {
      this.sound.playCardConfirm(true);
    } else {
      this.sound.playCashRegister();
    }
    const changeMsg =
      method === 'cash' && sess.cashTenderedPaise !== undefined
        ? ` (Change returned ${formatINR(Math.max(0, sess.cashTenderedPaise - sess.scannedTotalPaise))})`
        : '';
    this.finishActiveCheckout();
    this.callbacks.onToast(
      `Sale complete! +${formatINR(res.revenuePaise)}${changeMsg} · +${res.xpEarned} XP`,
      'success',
    );
    if (res.leveledUpTo) {
      this.callbacks.onToast(`Shop Leveled Up to Level ${res.leveledUpTo}! New items & shelf unlocked.`, 'success');
    }
    for (const done of res.completedObjectives) {
      const parts: string[] = [];
      if (done.rewardMoneyPaise > 0) parts.push(`+${formatINR(done.rewardMoneyPaise)}`);
      if (done.rewardXp > 0) parts.push(`+${done.rewardXp} XP`);
      this.callbacks.onToast(`Objective Complete: ${done.title} (${parts.join(' · ')})`, 'success');
    }
    this.callbacks.onStateSync(structuredClone(this.shopState));
    return true;
  }

  public finishActiveCheckout(): void {
    const customerId = this.activeCheckoutSession?.customerId;
    if (customerId) {
      this.customerQueueSeq.delete(customerId);
      const cust = this.customers.find((c) => c.id === customerId);
      if (cust) {
        cust.state = 'leaving';
        cust.hasBasket = false;
        cust.waitTimer = 0;
        const vis = this.customerVisuals.get(cust.id);
        if (vis) {
          vis.basketGroup.visible = false;
          vis.basketItemsGroup.visible = true;
          vis.trolleyGroup.visible = false;
          vis.paymentHandGroup.visible = false;
          this.removeInteractable(vis.paymentHitbox);
        }
      }
    }
    const handle = this.getCheckoutHandleForSession();
    if (handle) {
      handle.cashDrawerMesh.position.z = -0.22;
    }
    this.activeCheckoutSession = null;
    this.updateCheckoutVisuals();
    this.callbacks.onCheckoutSessionUpdate(null);
  }

  public setCashDrawerOpen(open: boolean): void {
    const handle = this.getCheckoutHandleForSession();
    if (handle) {
      handle.cashDrawerMesh.position.z = open ? -0.58 : -0.22;
    }
    if (this.activeCheckoutSession) {
      this.activeCheckoutSession.cashDrawerOpened = open;
    }
  }

  public syncRemotePlayers(players: RemotePlayerState[], localPlayerId: string): void {
    const activeIds = new Set(players.filter((p) => p.id !== localPlayerId).map((p) => p.id));
    for (const [id, av] of this.remoteAvatars.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(av.group);
        this.remoteAvatars.delete(id);
      }
    }

    for (const p of players) {
      if (p.id === localPlayerId) continue;
      let av = this.remoteAvatars.get(p.id);
      if (!av) {
        const builtAvatar = createRealisticRemotePlayerGroup(p.color || '#0ea5e9', this.cardboardTex);
        const group = builtAvatar.group;
        group.position.set(p.x, 0.06, p.z);
        this.scene.add(group);
        av = {
          group,
          targetPos: new THREE.Vector3(p.x, 0.06, p.z),
          targetYaw: p.yaw,
          heldBox: builtAvatar.heldBox,
        };
        this.remoteAvatars.set(p.id, av);
      }
      av.targetPos.set(p.x, 0.06, p.z);
      av.targetYaw = p.yaw;
      av.heldBox.visible = Boolean(p.heldProductId);
    }
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('blur', this.onWindowBlurBound);
    document.addEventListener('pointerlockchange', this.onPointerLockChangeBound);
    this.renderer.domElement.addEventListener('mousemove', this.onMouseMoveBound);
    this.renderer.domElement.addEventListener('mousedown', this.onMouseDownBound);
    this.renderer.domElement.addEventListener('wheel', this.onWheelBound, { passive: true });
    this.renderer.domElement.addEventListener('contextmenu', this.onContextMenuBound);
    window.addEventListener('mouseup', this.onMouseUpBound);

    this.resizeObserver = new ResizeObserver(() => {
      if (this.disposed) return;
      const w = Math.max(320, this.container.clientWidth);
      const h = Math.max(240, this.container.clientHeight);
      this.gfxPipeline?.resize(w, h);
      this.renderFrame();
    });
    this.resizeObserver.observe(this.container);
  }

  public setDayMinutes(mins: number): void {
    const clamped = THREE.MathUtils.clamp(mins, 480, 1320);
    this.shopState.dayMinutes = clamped;
    this.endOfDayTriggered = clamped >= 1320;
    this.lastClockSyncMinute = Math.floor(clamped);
    this.updateDayNightLighting(clamped);
    this.callbacks.onDayMinutesUpdate?.(clamped);
    this.callbacks.onStateSync(structuredClone(this.shopState));
  }

  public setWeather(weather: WeatherType): void {
    this.weather = normalizeWeather(weather);
    this.shopState.weather = this.weather;
    const profile = getWeatherProfile(this.weather);
    this.weatherOvercastBlend = profile.overcastFactor;
    this.weatherRainBlend = profile.rainIntensity;
    this.updateDayNightLighting(this.shopState.dayMinutes ?? 480);
    this.initStreetPedestrians();
    this.callbacks.onStateSync(structuredClone(this.shopState));
    this.callbacks.onWeatherChange?.(this.weather);
  }

  private toggleBoxFlaps(): void {
    if (this.heldBoxId) {
      this.heldBoxFlapOpen = !this.heldBoxFlapOpen;
      const box = this.shopState.boxes.find((b) => b.id === this.heldBoxId);
      if (box) box.isOpen = this.heldBoxFlapOpen;
      this.sound.playBoxHandle(this.heldBoxFlapOpen);
      return;
    }
    const hit = this.getCurrentRaycastHit();
    if (hit?.object.userData?.interactType === 'box' && hit.object.userData?.boxId) {
      const box = this.shopState.boxes.find((b) => b.id === hit.object.userData.boxId);
      if (box) {
        box.isOpen = !box.isOpen;
        this.sound.playBoxHandle(box.isOpen);
      }
    }
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (!this.isPlaying) return;
    if (document.activeElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) {
      return;
    }

    if (e.code === this.keyBindings.pause || e.code === 'KeyP') {
      if (!this.isOverlayOpen) {
        if (this.cctvModeActive) {
          this.setCctvMode(false);
        } else if (this.layoutMode && e.code === 'Escape') {
          this.cancelActivePlacement();
        } else {
          this.callbacks.onPauseRequest();
        }
      }
      return;
    }

    if (this.isOverlayOpen) return;
    this.sound.startAmbient();

    if (e.code === 'Tab') {
      e.preventDefault();
      return;
    }

    if (e.code === 'KeyC' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      this.setCctvMode(!this.cctvModeActive);
      return;
    }

    if (this.cctvModeActive) return;

    if (e.code === 'KeyJ') {
      e.preventDefault();
      this.callbacks.onToggleObjectives?.();
      return;
    }

    // Ctrl+Z / Ctrl+Y Undo/Redo in Layout Mode
    if ((e.ctrlKey || e.metaKey) && !e.altKey) {
      if (e.code === 'KeyZ') {
        e.preventDefault();
        if (e.shiftKey) {
          this.callbacks.onRedoLayoutRequest?.();
        } else {
          this.callbacks.onUndoLayoutRequest?.();
        }
        return;
      }
      if (e.code === 'KeyY') {
        e.preventDefault();
        this.callbacks.onRedoLayoutRequest?.();
        return;
      }
    }

    // Keyboard numeric input directly into POS Card Terminal during card checkout
    if (
      !this.layoutMode &&
      this.activeCheckoutSession?.allScanned &&
      this.activeCheckoutSession.paymentMethod === 'card' &&
      this.activeCheckoutSession.cardTapped
    ) {
      let keyVal: string | null = null;
      if (/^Digit[0-9]$/.test(e.code)) keyVal = e.code.slice(5);
      else if (/^Numpad[0-9]$/.test(e.code)) keyVal = e.code.slice(6);
      else if (e.code === 'Period' || e.code === 'NumpadDecimal') keyVal = '.';
      else if (e.code === 'Backspace' || e.code === 'Delete') keyVal = 'DEL';
      else if (e.code === 'Enter' || e.code === 'NumpadEnter') keyVal = 'OK';
      if (keyVal) {
        e.preventDefault();
        this.handlePosKeypadPress(keyVal);
        return;
      }
    }

    const wasDown = this.keysPressed.has(e.code);
    this.keysPressed.add(e.code);

    if (!wasDown) {
      if (e.code === this.keyBindings.layoutMode) {
        this.setLayoutMode(!this.layoutMode);
        this.callbacks.onToast(
          this.layoutMode
            ? 'Layout Editing Mode ON — Click/[E] to move fixtures, [R] rotate, [Z] grid snap'
            : 'Layout Editing Mode OFF',
          'info',
        );
      } else if (this.layoutMode && e.code === this.keyBindings.rotate) {
        this.rotateActiveGhost(1, !e.shiftKey);
      } else if (this.layoutMode && e.code === this.keyBindings.gridSnap) {
        this.toggleGridSnap();
      } else if (this.layoutMode && (e.code === 'Delete' || e.code === 'Backspace')) {
        e.preventDefault();
        this.packSelectedOrHoveredFixture();
      } else if (e.code === this.keyBindings.interact) {
        this.performPrimaryInteract();
      } else if (e.code === 'KeyF' && !this.layoutMode) {
        this.toggleBoxFlaps();
      } else if (e.code === this.keyBindings.drop && !this.layoutMode) {
        this.dropHeldBoxOnFloor();
      } else if (e.code === this.keyBindings.jump && this.isGrounded) {
        this.playerVelY = 4.2;
        this.isGrounded = false;
      }
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keysPressed.delete(e.code);
  }

  private handleWheel(e: WheelEvent): void {
    if (!this.isPlaying || this.isOverlayOpen || !this.layoutMode || this.cctvModeActive) return;
    if (!this.placingNewCatalogId && !this.movingCatalogId) return;
    const dir = e.deltaY > 0 ? 1 : -1;
    this.rotateActiveGhost(dir, false);
  }

  private handleMouseMove(e: MouseEvent): void {
    if (!this.isPlaying || this.isOverlayOpen || this.cctvModeActive) return;
    const sens = 0.0022 * this.graphics.mouseSensitivity;
    if (this.pointerLocked) {
      let mx = e.movementX;
      let my = e.movementY;
      if (mx === 0 && my === 0 && this.isDraggingLook) {
        mx = e.clientX - this.lastPointerX;
        my = e.clientY - this.lastPointerY;
      }
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      if (Math.abs(mx) > 180 || Math.abs(my) > 180) return;
      this.targetYaw -= mx * sens;
      this.targetPitch = THREE.MathUtils.clamp(this.targetPitch - my * sens, -1.38, 1.38);
    } else if (this.isDraggingLook) {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      if (Math.abs(dx) > 180 || Math.abs(dy) > 180) return;
      this.targetYaw -= dx * sens * 1.4;
      this.targetPitch = THREE.MathUtils.clamp(this.targetPitch - dy * sens * 1.4, -1.38, 1.38);
    }
  }

  private handleMouseDown(e: MouseEvent): void {
    if (!this.isPlaying || this.isOverlayOpen || this.cctvModeActive) return;
    this.sound.startAmbient();
    if (e.button === 0) {
      if (this.layoutMode) {
        if (this.pointerLocked) {
          this.performLayoutClick();
        } else {
          this.isDraggingLook = true;
          this.pointerDownInLayout = true;
          this.dragDownX = e.clientX;
          this.dragDownY = e.clientY;
          this.lastPointerX = e.clientX;
          this.lastPointerY = e.clientY;
        }
        return;
      }
      if (!this.pointerLocked) {
        this.isDraggingLook = true;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
        this.requestPointerLock();
      }
      this.performLeftClickAction();
    } else if (e.button === 2 && this.layoutMode) {
      this.cancelActivePlacement();
    }
  }

  private getTopLevelEntity(obj: THREE.Object3D): THREE.Object3D {
    let cur: THREE.Object3D = obj;
    while (cur.parent && cur.parent !== this.scene) {
      cur = cur.parent;
    }
    return cur;
  }

  private getCurrentRaycastHit(): THREE.Intersection | null {
    this.raycaster.setFromCamera(_rayOrigin, this.camera);
    const hits = this.raycaster.intersectObjects(this.interactables, false);
    if (hits.length === 0) return null;

    const occluders = this.raycastOccluders;
    occluders.length = 0;
    for (let i = 0; i < this.occlusionMeshes.length; i++) {
      occluders.push(this.occlusionMeshes[i]);
    }
    for (const h of this.shelfHandles.values()) {
      if (h.group.visible) occluders.push(h.group);
    }
    for (const c of this.checkoutHandles.values()) {
      if (c.group.visible) occluders.push(c.group);
    }
    for (const p of this.pcHandles.values()) {
      if (p.group.visible) occluders.push(p.group);
    }
    for (const d of this.decorHandles.values()) {
      if (d.group.visible) occluders.push(d.group);
    }

    this.occlusionRaycaster.setFromCamera(_rayOrigin, this.camera);
    const occHits = this.occlusionRaycaster.intersectObjects(occluders, true);

    for (const hit of hits) {
      if (!this.layoutMode && hit.distance > INTERACT_MAX_REACH_M) continue;
      const hitEntity = this.getTopLevelEntity(hit.object);
      let occluded = false;
      for (const occ of occHits) {
        if (occ.distance >= hit.distance - 0.06) break;
        const occEntity = this.getTopLevelEntity(occ.object);
        if (occEntity === hitEntity) continue;
        const mat = (occ.object as THREE.Mesh).material as THREE.Material | undefined;
        if (mat && mat.transparent && mat.opacity < 0.45) continue;
        occluded = true;
        break;
      }
      if (!occluded) return hit;
    }
    return null;
  }

  private performLayoutClick(): void {
    if (this.placingNewCatalogId || this.movingFixtureId) {
      this.confirmGhostPlacement();
      return;
    }
    const hit = this.getCurrentRaycastHit();
    if (!hit) return;
    const d = hit.object.userData;
    if (d.fixtureId) {
      this.pickUpFixtureForMove(d.fixtureId);
    }
  }

  private recycleBoxAtDumpster(boxId: string): boolean {
    const idx = this.shopState.boxes.findIndex((b) => b.id === boxId);
    if (idx < 0) return false;
    const box = this.shopState.boxes[idx];
    const isEmpty = box.quantity <= 0;
    this.shopState.boxes.splice(idx, 1);
    if (this.heldBoxId === boxId) {
      this.heldBoxId = null;
    }
    this.physicsWorld.clearBoxBody(boxId);
    this.pendingDumpsterCheckIds.delete(boxId);
    this.boxFlapProgress.delete(boxId);
    this.physicsWorld.wakeUnsupportedStackedBoxes(this.shopState.boxes, this.heldBoxId);

    const rec = recordEmptyBoxRecycle(this.shopState, isEmpty);
    this.shopState = rec.state;
    if (rec.moneyPaise > 0) {
      this.sound.playCashRegister();
      this.callbacks.onToast(
        `Sold empty box at Scrap / Recycling Bin (+${formatINR(rec.moneyPaise)} + ${rec.xpEarned} XP)!`,
        'success',
      );
      if (rec.leveledUpTo) {
        this.callbacks.onToast(`Shop Leveled Up to Level ${rec.leveledUpTo}!`, 'success');
      }
    } else {
      this.sound.playBoxHandle(false);
      this.callbacks.onToast('Disposed carton in Scrap / Recycling Bin.', 'info');
    }
    this.syncBoxesFromState();
    this.callbacks.onStateSync(structuredClone(this.shopState));
    return true;
  }

  private applyStoreLightsState(): void {
    const isOn = this.shopState.lightsOn !== false;
    const t = THREE.MathUtils.clamp(((this.shopState.dayMinutes ?? 480) - 480) / (1320 - 480), 0, 1);
    const nightAmt = THREE.MathUtils.smoothstep(t, 0.68, 0.88);
    if (this.lightSwitchHandle) {
      this.lightSwitchHandle.rockerPivot.rotation.x = isOn ? -0.26 : 0.26;
      this.lightSwitchHandle.ledMat.color.set(isOn ? '#22c55e' : '#ef4444');
    }
    if (this.interiorLights.length >= 3) {
      const mainInt = isOn ? THREE.MathUtils.lerp(0.82, 1.42, nightAmt) : 0.05;
      this.interiorLights[0].intensity = mainInt;
      this.interiorLights[1].intensity = mainInt;
      this.rearInteriorLight.intensity = isOn
        ? (this.shopState.hallTier >= 2 ? 1.28 : 0.88) + nightAmt * 0.45
        : 0.05;
    }
    if (this.storageLight) {
      this.storageLight.intensity = isOn ? 2.85 : 0.12;
    }
    if (this.basementStairLight) {
      this.basementStairLight.intensity = isOn ? 2.1 : 0.1;
    }
    for (const fl of this.upperFloorLights) {
      fl.intensity = isOn ? THREE.MathUtils.lerp(1.05, 1.48, nightAmt) : 0.06;
    }
    const activeCustom = this.previewCustomization ?? this.shopState.customization;
    const ceilDef = getCustomizationById(activeCustom.ceilingLightId);
    const onHex = ceilDef?.decorType === 'hanging_light' ? '#f7dc94' : '#f0ede6';
    for (const mat of this.ceilingEmissiveMats) {
      mat.color.set(isOn ? onHex : '#2b333d');
    }
  }

  public toggleStoreLights(): void {
    const nextOn = !(this.shopState.lightsOn !== false);
    this.shopState.lightsOn = nextOn;
    this.sound.playLightSwitchClick(nextOn);
    this.applyStoreLightsState();
    this.callbacks.onToast(
      nextOn ? 'Store ceiling lights turned ON.' : 'Store ceiling lights turned OFF (Saving electricity!).',
      nextOn ? 'info' : 'success',
    );
    this.callbacks.onStateSync(structuredClone(this.shopState));
  }

  private pickUpWorldBox(boxId: string): void {
    if (this.heldBoxId) {
      this.callbacks.onToast('Drop or throw your current box [G] before picking up another.', 'warning');
      return;
    }
    const targetBox = this.shopState.boxes.find((b) => b.id === boxId);
    if (!targetBox) return;
    this.heldBoxId = targetBox.id;
    targetBox.isOpen = true;
    this.heldBoxFlapOpen = true;
    this.heldBoxFlapProgress = this.boxFlapProgress.get(targetBox.id) ?? 0;
    targetBox.y = 0;
    targetBox.carriedByPlayerId = 'local';
    this.physicsWorld.clearBoxBody(targetBox.id);
    this.pendingDumpsterCheckIds.delete(targetBox.id);
    this.physicsWorld.wakeUnsupportedStackedBoxes(this.shopState.boxes, this.heldBoxId);
    this.sound.playBoxHandle(true);
    this.syncBoxesFromState();
    this.callbacks.onStateSync(structuredClone(this.shopState));
  }

  private toggleBroomEquip(): void {
    if (!this.holdingBroom && this.heldBoxId) {
      this.callbacks.onToast('Drop your box [G] before picking up the cleaning broom.', 'warning');
      return;
    }
    this.holdingBroom = !this.holdingBroom;
    if (this.broomStandHandle) {
      this.broomStandHandle.broomMesh.visible = !this.holdingBroom;
    }
    if (this.heldBroomMesh) {
      this.heldBroomMesh.visible = this.holdingBroom && this.isPlaying && !this.layoutMode && !this.cctvModeActive;
    }
    this.sound.playBoxHandle(this.holdingBroom);
    this.callbacks.onToast(
      this.holdingBroom ? 'Equipped Cleaning Broom — click spills to sweep!' : 'Returned Cleaning Broom to rack.',
      'info',
    );
  }

  private performLeftClickAction(): void {
    if (this.cctvModeActive) return;
    const hit = this.getCurrentRaycastHit();
    if (!hit) {
      if (this.holdingBroom) {
        this.broomSwingTimer = 0.36;
      }
      return;
    }
    const data = hit.object.userData;
    if (data.interactType === 'light_switch') {
      this.toggleStoreLights();
      return;
    }
    if (data.interactType === 'storage_door') {
      this.storageDoorLatchTimer = 3.5;
      this.sound.playDoorChime(true);
      return;
    }
    if (data.interactType === 'broom_stand') {
      this.toggleBroomEquip();
      return;
    }
    if (data.interactType === 'pos_keypad') {
      this.handlePosKeypadPress(String(data.keyVal ?? ''));
      return;
    }
    if (data.interactType === 'cash_denom') {
      this.handleCashDenomClick(Number(data.denomPaise ?? 0), Boolean(data.isNote), String(data.label ?? ''));
      return;
    }
    if (data.interactType === 'cash_reset') {
      this.handleCashResetClick();
      return;
    }
    if (data.interactType === 'cash_drawer') {
      if (this.activeCheckoutSession?.allScanned && this.activeCheckoutSession.paymentMethod === 'cash') {
        const expected = getExpectedCashChangePaise(this.activeCheckoutSession);
        if (expected === 0 || (this.activeCheckoutSession.changeGivenPaise ?? 0) === expected) {
          this.completeActiveCheckoutSaleInWorld('cash');
        } else {
          this.setCashDrawerOpen(true);
          this.callbacks.onToast(
            `Click Rupee notes & coins inside drawer to give ${formatINR(expected)} change.`,
            'info',
          );
        }
      } else {
        const handle = this.getCheckoutHandleForSession();
        const isOpenNow = handle ? handle.cashDrawerMesh.position.z < -0.35 : false;
        this.setCashDrawerOpen(!isOpenNow);
        this.sound.playCashRegister();
      }
      return;
    }
    if (data.interactType === 'card_terminal') {
      this.tapActiveCustomerCard();
      return;
    }
    if (data.interactType === 'customer_payment') {
      const cust = this.customers.find((c) => c.id === data.customerId);
      if (this.activeCheckoutSession?.allScanned) {
        if (this.activeCheckoutSession.paymentMethod === 'card') {
          this.tapActiveCustomerCard();
        } else {
          const expected = getExpectedCashChangePaise(this.activeCheckoutSession);
          if (expected === 0 || (this.activeCheckoutSession.changeGivenPaise ?? 0) === expected) {
            this.completeActiveCheckoutSaleInWorld('cash');
          } else {
            this.setCashDrawerOpen(true);
            this.callbacks.onToast(
              `Cash received! Assemble ${formatINR(expected)} change in the open drawer.`,
              'info',
            );
          }
        }
      } else {
        this.tryOpenCheckout(cust?.targetCheckoutId ?? undefined);
      }
      return;
    }
    if (data.interactType === 'conveyor_item' && data.itemUid) {
      this.scanItemByUid(data.itemUid);
      return;
    }
    if (data.interactType === 'checkout') {
      this.tryOpenCheckout(data.checkoutId);
      return;
    }
    if (data.interactType === 'open_sign') {
      this.toggleShopOpen();
      return;
    }
    if (data.interactType === 'management_pc') {
      this.callbacks.onOpenManagementPc();
      return;
    }
    if (data.interactType === 'promo_board') {
      this.callbacks.onOpenPromoBoard?.();
      return;
    }
    if (data.interactType === 'spill' && data.spillId) {
      if (this.holdingBroom) this.broomSwingTimer = 0.42;
      this.cleanFloorSpill(String(data.spillId), false);
      return;
    }
    if (data.interactType === 'box' && data.boxId) {
      if (this.holdingBroom) this.toggleBroomEquip();
      this.pickUpWorldBox(String(data.boxId));
      return;
    }
    if (data.interactType === 'shelf' && data.shelfId && this.heldBoxId) {
      this.restockShelfWithHeldBox(data.shelfId);
      return;
    }
    if (data.interactType === 'dumpster' && this.heldBoxId) {
      this.recycleBoxAtDumpster(this.heldBoxId);
    }
  }

  public performPrimaryInteract(): void {
    if (this.cctvModeActive) return;
    if (this.layoutMode) {
      this.performLayoutClick();
      return;
    }

    const hit = this.getCurrentRaycastHit();
    if (!hit) {
      if (this.heldBoxId) {
        this.dropHeldBoxOnFloor();
      } else if (this.holdingBroom) {
        this.broomSwingTimer = 0.36;
      }
      return;
    }
    const data = hit.object.userData;

    if (data.interactType === 'light_switch') {
      this.toggleStoreLights();
    } else if (data.interactType === 'storage_door') {
      this.storageDoorLatchTimer = 3.5;
      this.sound.playDoorChime(true);
    } else if (data.interactType === 'broom_stand') {
      this.toggleBroomEquip();
    } else if (data.interactType === 'pos_keypad') {
      this.handlePosKeypadPress(String(data.keyVal ?? ''));
    } else if (data.interactType === 'cash_denom') {
      this.handleCashDenomClick(Number(data.denomPaise ?? 0), Boolean(data.isNote), String(data.label ?? ''));
    } else if (data.interactType === 'cash_reset') {
      this.handleCashResetClick();
    } else if (data.interactType === 'cash_drawer') {
      if (this.activeCheckoutSession?.allScanned && this.activeCheckoutSession.paymentMethod === 'cash') {
        const expected = getExpectedCashChangePaise(this.activeCheckoutSession);
        if (expected === 0 || (this.activeCheckoutSession.changeGivenPaise ?? 0) === expected) {
          this.completeActiveCheckoutSaleInWorld('cash');
        } else {
          this.setCashDrawerOpen(true);
          this.callbacks.onToast(
            `Click Rupee notes & coins inside drawer to give ${formatINR(expected)} change.`,
            'info',
          );
        }
      } else {
        const handle = this.getCheckoutHandleForSession();
        const isOpenNow = handle ? handle.cashDrawerMesh.position.z < -0.35 : false;
        this.setCashDrawerOpen(!isOpenNow);
        this.sound.playCashRegister();
      }
    } else if (data.interactType === 'card_terminal') {
      this.tapActiveCustomerCard();
    } else if (data.interactType === 'customer_payment') {
      const cust = this.customers.find((c) => c.id === data.customerId);
      if (this.activeCheckoutSession?.allScanned) {
        if (this.activeCheckoutSession.paymentMethod === 'card') {
          this.tapActiveCustomerCard();
        } else {
          const expected = getExpectedCashChangePaise(this.activeCheckoutSession);
          if (expected === 0 || (this.activeCheckoutSession.changeGivenPaise ?? 0) === expected) {
            this.completeActiveCheckoutSaleInWorld('cash');
          } else {
            this.setCashDrawerOpen(true);
            this.callbacks.onToast(
              `Cash received! Assemble ${formatINR(expected)} change in the open drawer.`,
              'info',
            );
          }
        }
      } else {
        this.tryOpenCheckout(cust?.targetCheckoutId ?? undefined);
      }
    } else if (data.interactType === 'open_sign') {
      this.toggleShopOpen();
    } else if (data.interactType === 'management_pc') {
      this.callbacks.onOpenManagementPc();
    } else if (data.interactType === 'promo_board') {
      this.callbacks.onOpenPromoBoard?.();
    } else if (data.interactType === 'spill' && data.spillId) {
      if (this.holdingBroom) this.broomSwingTimer = 0.42;
      this.cleanFloorSpill(String(data.spillId), false);
    } else if (data.interactType === 'checkout') {
      this.tryOpenCheckout(data.checkoutId);
    } else if (data.interactType === 'conveyor_item' && data.itemUid) {
      this.scanItemByUid(data.itemUid);
    } else if (data.interactType === 'dumpster') {
      if (this.heldBoxId) {
        this.recycleBoxAtDumpster(this.heldBoxId);
      } else {
        this.callbacks.onToast('Bring an empty cardboard box here to recycle (+₹15 + 15 XP).', 'info');
      }
    } else if (data.interactType === 'box' && data.boxId) {
      if (this.holdingBroom) this.toggleBroomEquip();
      this.pickUpWorldBox(String(data.boxId));
    } else if (data.interactType === 'shelf' && data.shelfId) {
      if (!this.heldBoxId) {
        this.callbacks.onToast('Pick up a product box to restock this display (or press [B] to move it).', 'info');
        return;
      }
      this.restockShelfWithHeldBox(data.shelfId);
    }
  }

  private restockShelfWithHeldBox(shelfId: string): void {
    const shelfIdx = this.shopState.shelves.findIndex((s) => s.id === shelfId);
    const boxIdx = this.shopState.boxes.findIndex((b) => b.id === this.heldBoxId);
    if (shelfIdx < 0 || boxIdx < 0) return;

    const heldBox = this.shopState.boxes[boxIdx];
    if (heldBox.quantity <= 0) {
      this.callbacks.onToast('Box is empty! Toss [G] or recycle it in the outdoor green dumpster (+₹15).', 'info');
      return;
    }

    const targetShelf = this.shopState.shelves[shelfIdx];
    const perClick = this.shopState.ownedToolIds?.includes('tool_trolley_pro')
      ? getMaxRestockPerAction(this.shopState)
      : 1;
    const result = restockShelfFromBox(targetShelf, heldBox, perClick);
    if (!result.ok) {
      this.sound.playErrorTone();
      this.callbacks.onToast(result.error, 'warning');
      return;
    }

    this.shopState.shelves[shelfIdx] = result.shelf;
    this.shopState.boxes[boxIdx] = result.box;
    if (result.box.quantity <= 0) {
      this.heldBoxFlapOpen = true;
    }

    const prod = getProductById(result.shelf.productId);
    if (prod) {
      const flyCount = Math.min(5, result.placedCount);
      _vec3C.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
      const startOrigin = new THREE.Vector3(
        this.camera.position.x + _vec3C.x * 0.42,
        this.camera.position.y - 0.22,
        this.camera.position.z + _vec3C.z * 0.42,
      );
      for (let i = 0; i < flyCount; i++) {
        const flyMesh = createProductMesh(prod, this.productTextures, this.anisotropy, 0.82);
        flyMesh.position.copy(startOrigin);
        flyMesh.visible = false;
        this.scene.add(flyMesh);
        this.activeFlyItems.push({
          mesh: flyMesh,
          start: startOrigin.clone(),
          end: new THREE.Vector3(
            targetShelf.x + (i - 2) * 0.14,
            getFloorBaseY(targetShelf.floor ?? 1) + 0.9 + (i % 2) * 0.3,
            targetShelf.z,
          ),
          elapsed: -i * 0.045,
          duration: 0.28,
        });
      }
    }

    for (let i = 0; i < Math.min(4, result.placedCount); i++) {
      setTimeout(() => this.sound.playRestockPop(i), i * 45);
    }

    if (result.box.quantity <= 0) {
      this.callbacks.onToast(
        `Placed ${result.placedCount} × ${prod?.name ?? 'items'}. Box is empty — recycle at dumpster (+₹15) or toss [G].`,
        'success',
      );
    } else {
      this.callbacks.onToast(
        `Placed ${result.placedCount} × ${prod?.name ?? 'items'} (${result.shelf.quantity}/${result.shelf.capacity}).`,
        'success',
      );
    }

    const objRes = recordShopObjectiveEvents(this.shopState, [{ type: 'restock_shelves', amount: 1 }]);
    this.shopState = objRes.state;
    for (const done of objRes.newlyCompleted) {
      this.sound.playCashRegister();
      const parts: string[] = [];
      if (done.rewardMoneyPaise > 0) parts.push(`+${formatINR(done.rewardMoneyPaise)}`);
      if (done.rewardXp > 0) parts.push(`+${done.rewardXp} XP`);
      this.callbacks.onToast(`Objective Complete: ${done.title} (${parts.join(' · ')})`, 'success');
    }
    if (objRes.leveledUpTo) {
      this.callbacks.onToast(`Shop Leveled Up to Level ${objRes.leveledUpTo}!`, 'success');
    }

    this.syncShelvesFromState();
    this.syncBoxesFromState();
    this.callbacks.onStateSync(structuredClone(this.shopState));
  }

  public dropHeldBoxOnFloor(): void {
    if (!this.heldBoxId) return;
    const box = this.shopState.boxes.find((b) => b.id === this.heldBoxId);
    if (!box) {
      this.heldBoxId = null;
      this.refreshHeldBoxVisual();
      return;
    }

    _vec3A.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    const startX = this.playerPos.x + _vec3A.x * 0.55;
    const startZ = this.playerPos.z + _vec3A.z * 0.55;
    const feetY = this.playerPos.y - 1.7;
    const boxFloor = feetY < -0.5 ? -1 : getFloorIndexFromY(feetY);
    const floorFeetY = boxFloor <= 0 ? FLOOR_BASEMENT_Y : getFloorBaseY(boxFloor);
    const safeStart = !this.collidesWithStatic(startX, startZ, 0.22, floorFeetY);

    box.x = safeStart ? startX : this.playerPos.x;
    box.y = 0;
    box.z = safeStart ? startZ : this.playerPos.z;
    box.floor = boxFloor;
    box.rotationY = this.yaw;
    box.isOpen = false;
    box.carriedByPlayerId = null;
    this.boxFlapProgress.set(box.id, this.heldBoxFlapProgress);
    this.heldBoxId = null;

    const throwSpeed = 4.6;
    this.physicsWorld.spawnThrownBox(
      box,
      Math.max(0.45, 0.92 + _vec3A.y * 0.35),
      _vec3A.x * throwSpeed,
      1.55 + Math.max(-0.5, _vec3A.y * 2.4),
      _vec3A.z * throwSpeed,
      (Math.random() - 0.5) * 4.5,
    );
    this.pendingDumpsterCheckIds.add(box.id);

    this.sound.playBoxHandle(false);
    this.syncBoxesFromState();
    this.callbacks.onStateSync(structuredClone(this.shopState));
  }

  public toggleShopOpen(): void {
    this.shopState.isOpen = !this.shopState.isOpen;
    if (this.shopState.isOpen) {
      this.customerSpawnTimer = Math.min(this.customerSpawnTimer, 0.35);
    }
    this.updateOpenSignVisual();
    this.sound.playDoorChime(this.shopState.isOpen);
    this.callbacks.onToast(
      this.shopState.isOpen ? 'Shop is now OPEN — customers are arriving!' : 'Shop is CLOSED — no new customers will enter.',
      this.shopState.isOpen ? 'success' : 'info',
    );
    this.callbacks.onStateSync(structuredClone(this.shopState));
  }

  private collidesWithStatic(
    x: number,
    z: number,
    radius: number,
    feetY = this.playerPos.y - 1.7,
  ): boolean {
    if (x < -55.5 || x > 55.5 || z < -25.5 || z > 22.4) return true;

    if (feetY < -0.5) {
      for (const r of this.basementWallColliders) {
        if (x + radius > r.minX && x - radius < r.maxX && z + radius > r.minZ && z - radius < r.maxZ) {
          return true;
        }
      }
      return false;
    }

    if (feetY >= FLOOR_3_Y - 1.0) {
      for (const r of this.floor3Colliders) {
        if (x + radius > r.minX && x - radius < r.maxX && z + radius > r.minZ && z - radius < r.maxZ) {
          return true;
        }
      }
      return false;
    }

    if (feetY >= FLOOR_2_Y - 1.0) {
      for (const r of this.floor2Colliders) {
        if (x + radius > r.minX && x - radius < r.maxX && z + radius > r.minZ && z - radius < r.maxZ) {
          return true;
        }
      }
      return false;
    }

    for (const r of this.staticColliders) {
      if (x + radius > r.minX && x - radius < r.maxX && z + radius > r.minZ && z - radius < r.maxZ) {
        return true;
      }
    }
    for (const r of this.exteriorStaticColliders) {
      if (x + radius > r.minX && x - radius < r.maxX && z + radius > r.minZ && z - radius < r.maxZ) {
        return true;
      }
    }
    return false;
  }

  private getActiveFloorColliders(feetY = this.playerPos.y - 1.7): PhysicsRect[] {
    if (feetY < -0.5) return this.basementWallColliders;
    if (feetY >= FLOOR_3_Y - 1.0) return this.floor3Colliders;
    if (feetY >= FLOOR_2_Y - 1.0) return this.floor2Colliders;
    return [...this.staticColliders, ...this.exteriorStaticColliders];
  }

  private tick(): void {
    if (this.disposed) return;
    try {
      const now = performance.now();
      const rawDt = Math.max(0.001, (now - this.lastTickMs) / 1000);
      const dt = Math.min(0.05, rawDt);
      const inputDt = Math.min(0.2, rawDt);
      this.lastTickMs = now;

      const simTickDt = this.isSoftwareGl ? Math.min(0.24, rawDt) : dt;
      this.carHornCooldown = Math.max(0, this.carHornCooldown - simTickDt);
      this.checkoutFullToastCooldown = Math.max(0, this.checkoutFullToastCooldown - simTickDt);
      this.updateCityTraffic(simTickDt);
      this.updateStreetPedestrians(simTickDt);
      this.updateWeatherSystem(simTickDt);
      this.updateWindSway(simTickDt);
      if (this.skyCloudsGroup && this.skyCloudsGroup.visible) {
        for (const cloud of this.skyCloudsGroup.children) {
          cloud.position.x += simTickDt * 0.42;
          if (cloud.position.x > 105) cloud.position.x = -105;
        }
      }

      if (!this.isPlaying) {
        const t = now * 0.00018;
        this.camera.position.set(
          4.4 + Math.sin(t) * 1.6,
          2.55 + Math.sin(t * 1.3) * 0.25,
          11.2 + Math.cos(t) * 0.9,
        );
        this.camera.lookAt(-2.1, 1.55, 2.2);
        if (this.handsHandle?.group) this.handsHandle.group.visible = false;
      } else {
        if (this.handsHandle?.group) {
          this.handsHandle.group.visible = !this.layoutMode && !this.cctvModeActive;
        }
        const simDt = simTickDt;
        if (!this.isOverlayOpen) {
          const prevMins = this.shopState.dayMinutes ?? 480;
          const rate = this.shopState.isOpen ? 2.2 : 0.45;
          const nextMins = Math.min(1320, prevMins + simDt * rate);
          this.shopState.dayMinutes = nextMins;
          if (this.shopState.lightsOn === false) {
            this.lightsOffTickAccum += simDt * rate;
            if (this.lightsOffTickAccum >= 1) {
              const addMins = Math.floor(this.lightsOffTickAccum);
              this.lightsOffTickAccum -= addMins;
              this.shopState.lightsOffMinutes = (this.shopState.lightsOffMinutes ?? 0) + addMins;
            }
          }
          const wholeMin = Math.floor(nextMins);
          if (wholeMin !== this.lastClockSyncMinute) {
            this.lastClockSyncMinute = wholeMin;
            this.updateDayNightLighting(nextMins);
            this.callbacks.onDayMinutesUpdate?.(nextMins);
          }
          if (nextMins >= 1320 && !this.endOfDayTriggered) {
            this.endOfDayTriggered = true;
            this.shopState.isOpen = false;
            this.updateOpenSignVisual();
            this.callbacks.onEndOfDayReached?.();
          }
        }
        this.updatePlayerMovement(dt, inputDt);
        this.updateDoorAnimation(simDt);
        this.updateChillerDoorsAnimation(simDt);
        this.updateClockHands();
        this.updateFlyingRestockItems(simDt);
        this.updateBoxDropPhysics();
        this.updateBoxFlapAnimations(simDt);
        this.updateCheckoutFx(simDt);
        this.updateDeliveryTruck(simDt, Date.now());
        const npcSubSteps = simDt > 0.05 ? Math.ceil(simDt / 0.045) : 1;
        const npcDt = simDt / npcSubSteps;
        for (let s = 0; s < npcSubSteps; s++) {
          this.updateCustomersAI(npcDt);
        }
        this.updateStaffAndBusinessSimulation(simDt);
        this.updateRemoteAvatars(simDt);
        if (this.cctvModeActive || this.isOverlayOpen) {
          this.emitInspectorIfChanged(null);
        } else if (this.layoutMode) {
          this.emitInspectorIfChanged(null);
          this.updateLayoutModeTick(dt);
        } else {
          this.updateRaycastHoverAndHighlights();
        }
      }

      this.renderFrame();
    } catch (err) {
      console.error('SupermarketEngine tick exception:', err);
    }

    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private updateWeatherSystem(dt: number): void {
    const profile = getWeatherProfile(this.weather);
    const targetOvercast = profile.overcastFactor;
    const targetRain = profile.rainIntensity;
    this.weatherOvercastBlend = THREE.MathUtils.damp(this.weatherOvercastBlend, targetOvercast, 4.0, dt);
    this.weatherRainBlend = THREE.MathUtils.damp(this.weatherRainBlend, targetRain, 4.0, dt);

    if (this.shopState.weatherAutoCycle !== false && !this.weatherAutoShiftDone) {
      const dayMins = this.shopState.dayMinutes ?? 480;
      if (dayMins >= this.weatherAutoShiftMin && this.weather === 'clear' && this.shopState.isOpen) {
        this.weatherAutoShiftDone = true;
        this.setWeather('rainy');
        this.callbacks.onToast('Weather shifted to Rainy Day! Pedestrians carrying umbrellas and sheltering under canopies.', 'info');
      }
    }

    const bounds = getHallBounds(this.shopState.hallTier);
    const feetY = this.playerPos.y - 1.7;
    const indoors =
      feetY < -0.5 ||
      feetY >= FLOOR_2_Y - 0.8 ||
      (this.playerPos.x >= bounds.minX &&
        this.playerPos.x <= bounds.maxX &&
        this.playerPos.z >= bounds.minZ &&
        this.playerPos.z <= bounds.maxZ);
    this.sound.setRainAudioLevel(this.weatherRainBlend, indoors);

    if (this.roadMat) {
      this.roadMat.roughness = THREE.MathUtils.lerp(0.84, 0.24, this.weatherRainBlend);
      this.roadMat.envMapIntensity = THREE.MathUtils.lerp(0.28, 0.88, this.weatherRainBlend);
    }
    if (this.sidewalkMat) {
      this.sidewalkMat.roughness = THREE.MathUtils.lerp(0.88, 0.34, this.weatherRainBlend);
      this.sidewalkMat.envMapIntensity = THREE.MathUtils.lerp(0.22, 0.72, this.weatherRainBlend);
    }

    for (const p of this.rainPuddles) {
      p.mesh.visible = this.weatherRainBlend > 0.05;
      p.mat.opacity = this.weatherRainBlend * 0.85;
    }

    try {
      this.foliageAndParticles?.update(
        dt,
        performance.now() * 0.001,
        this.weather,
        this.weatherRainBlend,
        this.playerPos,
        this.shopState.hallTier,
        this.shopState.storageTier ?? 1,
        this.sidewalkTopY,
        this.roadTopY,
      );
    } catch {
      // Never allow particle/foliage hiccup to halt frame
    }

    if (this.skyCloudsGroup) {
      const cloudMat = this.skyCloudsGroup.userData.cloudMat as THREE.MeshStandardMaterial;
      if (cloudMat) {
        cloudMat.opacity = THREE.MathUtils.lerp(0.68, 0.88, this.weatherOvercastBlend);
        cloudMat.color.set(
          this.weatherRainBlend > 0.3 ? '#475569' : this.weatherOvercastBlend > 0.3 ? '#7c8ea3' : '#d4e0ed',
        );
        cloudMat.emissive.set(this.weatherRainBlend > 0.3 ? '#1e293b' : '#7b93ad');
        cloudMat.emissiveIntensity = this.weatherRainBlend > 0.3 ? 0.02 : 0.03;
      }
    }
  }

  private updateDayNightLighting(dayMinutes: number): void {
    const info = getDayClockInfo(dayMinutes);
    const t = THREE.MathUtils.clamp((dayMinutes - 480) / (1320 - 480), 0, 1);
    const sunElevDeg =
      t < 0.42
        ? THREE.MathUtils.lerp(20, 64, t / 0.42)
        : t < 0.78
          ? THREE.MathUtils.lerp(64, -2, (t - 0.42) / 0.36)
          : THREE.MathUtils.lerp(-2, -16, (t - 0.78) / 0.22);
    const azimuthDeg = THREE.MathUtils.lerp(128, 232, t);
    const phi = THREE.MathUtils.degToRad(90 - sunElevDeg);
    const theta = THREE.MathUtils.degToRad(azimuthDeg);

    const nightAmt = THREE.MathUtils.smoothstep(t, 0.68, 0.88);
    const goldenAmt = Math.sin(THREE.MathUtils.clamp((t - 0.52) / 0.32, 0, 1) * Math.PI);
    const overcastAmt = this.weatherOvercastBlend;

    if (this.sky?.material?.uniforms?.sunPosition) {
      const sunVec = new THREE.Vector3().setFromSphericalCoords(1, phi, theta);
      this.sky.material.uniforms['sunPosition'].value.copy(sunVec);
      this.sky.material.uniforms['turbidity'].value = (t > 0.58 ? 5.8 : 2.6) + overcastAmt * 4.2;
      this.sky.material.uniforms['rayleigh'].value = (t > 0.62 ? 2.0 : 1.35) * (1 - overcastAmt * 0.65);
      this.sky.material.uniforms['mieCoefficient'].value = 0.0012 + overcastAmt * 0.0018;
      this.sky.material.uniforms['mieDirectionalG'].value = 0.45;
      this.sky.visible = nightAmt < 0.75 && sunElevDeg > -4.5 && overcastAmt < 0.65;
    }
    if (this.skyCloudsGroup) {
      this.skyCloudsGroup.visible = nightAmt < 0.85;
    }

    const dayFog = new THREE.Color('#8cb5d9')
      .lerp(new THREE.Color('#6e8094'), overcastAmt * 0.78)
      .lerp(new THREE.Color('#455568'), this.weatherRainBlend * 0.68);
    const sunsetFog = new THREE.Color('#ba7f58');
    const nightFog = new THREE.Color('#0a1120');
    const skyColor = dayFog.clone().lerp(sunsetFog, goldenAmt * 0.62 * (1 - overcastAmt * 0.5)).lerp(nightFog, nightAmt);
    this.scene.background = skyColor;
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color.copy(skyColor);
    }

    const sunDir = new THREE.Vector3().setFromSphericalCoords(26, phi, theta);
    this.sunLight.position.set(sunDir.x, Math.max(4.5, sunDir.y), Math.max(15, sunDir.z));
    const sunDayCol = new THREE.Color('#fff3e0');
    const sunGoldCol = new THREE.Color('#e88a48');
    const sunNightCol = new THREE.Color('#5a6b82');
    this.sunLight.color.copy(sunDayCol).lerp(sunGoldCol, goldenAmt * 0.72).lerp(sunNightCol, nightAmt);
    this.sunLight.intensity = THREE.MathUtils.lerp(1.18, 0.14, nightAmt) * (1 - overcastAmt * 0.56);

    this.hemiLight.intensity = THREE.MathUtils.lerp(0.44, 0.14, nightAmt) * (1 - overcastAmt * 0.22);
    this.scene.environmentIntensity = THREE.MathUtils.lerp(0.34, 0.14, nightAmt) * (1 - overcastAmt * 0.24);
    this.renderer.toneMappingExposure = THREE.MathUtils.lerp(0.95, 0.9, nightAmt) - overcastAmt * 0.1;
    this.gfxPipeline?.updateEnvironment(skyColor, sunDir, nightAmt, overcastAmt, this.weather);
    this.applyStoreLightsState();

    const lampOn = nightAmt > 0.25 || info.phase === 'sunset' || info.phase === 'night' || this.weatherRainBlend > 0.35;
    const lampEmissive = lampOn ? THREE.MathUtils.lerp(0.95, 2.25, Math.max(nightAmt, this.weatherRainBlend * 0.45)) : 0.08;
    this.streetLampBulbs.forEach((m) => {
      m.emissiveIntensity = lampEmissive;
    });
    const cafeEmissive = lampOn ? THREE.MathUtils.lerp(1.35, 2.6, Math.max(nightAmt, this.weatherRainBlend * 0.45)) : 0.12;
    this.cafeLightMats.forEach((m) => {
      m.emissiveIntensity = cafeEmissive;
    });
    const cafePointInt = lampOn ? THREE.MathUtils.lerp(1.1, 2.1, Math.max(nightAmt, this.weatherRainBlend * 0.45)) : 0;
    this.cafeTerraceLights.forEach((lt) => {
      lt.intensity = cafePointInt;
    });
    if (this.cityWindowNightMat) {
      this.cityWindowNightMat.emissiveIntensity = THREE.MathUtils.lerp(0.06, 1.18, nightAmt);
    }
    this.cityTraffic.forEach((car) => {
      car.headlightMats.forEach((m) => {
        m.emissiveIntensity = lampOn ? 1.85 : 0.45;
      });
    });
  }

  private updateCityTraffic(dt: number): void {
    this.trafficSignalTimer += dt;
    if (this.trafficSignalTimer >= 22.0) this.trafficSignalTimer -= 22.0;
    const nextPhase: 'green' | 'amber' | 'red' =
      this.trafficSignalTimer < 11.5 ? 'green' : this.trafficSignalTimer < 14.0 ? 'amber' : 'red';
    if (nextPhase !== this.trafficSignalPhase) {
      this.trafficSignalPhase = nextPhase;
      for (const sig of this.trafficSignals) {
        sig.greenMat.color.set(nextPhase === 'green' ? '#22c55e' : '#052e16');
        sig.yellowMat.color.set(nextPhase === 'amber' ? '#facc15' : '#451a03');
        sig.redMat.color.set(nextPhase === 'red' ? '#ef4444' : '#450a0a');
        sig.pedWalkMat.color.set(nextPhase === 'red' ? '#22c55e' : '#064e3b');
        sig.pedStopMat.color.set(nextPhase === 'red' ? '#450a0a' : '#ef4444');
      }
    }

    const roadSpan = 104;
    for (const car of this.cityTraffic) {
      let blocked = false;
      if (this.trafficSignalPhase === 'red' || this.trafficSignalPhase === 'amber') {
        if (car.dir === 1 && car.group.position.x > -49.5 && car.group.position.x < -43.2) {
          blocked = true;
        } else if (car.dir === -1 && car.group.position.x < 49.5 && car.group.position.x > 43.2) {
          blocked = true;
        }
      }
      if (
        !blocked &&
        this.truckGroup.visible &&
        car.dir === 1 &&
        Math.abs(this.truckGroup.position.z - car.group.position.z) < 2.0
      ) {
        const truckGap = this.truckGroup.position.x - car.group.position.x;
        if (truckGap > 0 && truckGap < 6.8) {
          blocked = true;
        }
      }
      if (!blocked) {
        for (const other of this.cityTraffic) {
          if (other === car || other.dir !== car.dir) continue;
          if (Math.abs(other.group.position.z - car.group.position.z) < 1.85) {
            const gap = (((other.group.position.x - car.group.position.x) * car.dir) % roadSpan + roadSpan) % roadSpan;
            if (gap > 0 && gap < 6.4) {
              blocked = true;
              break;
            }
          }
        }
      }
      const distMoved = blocked ? 0 : car.speed * dt;
      car.group.position.x += car.dir * distMoved;
      if (distMoved > 0) {
        const wheelSpin = distMoved / car.wheelRadius;
        for (const w of car.wheels) {
          // spinPivot sits inside mount.rotation.y = -PI/2, so negative X rotation rolls top toward car +X (forward)
          w.rotation.x -= wheelSpin;
        }
      }
      if (car.dir === 1 && car.group.position.x > 52) {
        car.group.position.x = -52;
      } else if (car.dir === -1 && car.group.position.x < -52) {
        car.group.position.x = 52;
      }
      if (this.isPlaying && !this.isOverlayOpen) {
        const dx = this.playerPos.x - car.group.position.x;
        const dz = this.playerPos.z - car.group.position.z;
        if (Math.abs(dx) < 2.2 && Math.abs(dz) < 1.25) {
          const pushDir = dz >= 0 ? 1 : -1;
          const candZ = this.playerPos.z + pushDir * 0.72;
          if (!this.collidesWithStatic(this.playerPos.x, candZ, 0.34)) {
            this.playerPos.z = candZ;
          }
          if (this.carHornCooldown <= 0) {
            this.carHornCooldown = 2.0;
            this.sound.playCarHorn();
            this.callbacks.onToast('Watch out! Look both ways before crossing the street.', 'warning');
          }
        }
      }
    }
  }

  private getTargetStreetPedestrianCount(): number {
    const base = this.graphics.npcDensity === 'low' ? 12 : this.graphics.npcDensity === 'high' ? 18 : 15;
    return computeWeatherPedestrianCount(base, this.weather);
  }

  private spawnOneStreetPedestrian(index: number, spreadAlongRoad = false): void {
    const cust = generateCustomer(`ped-${this.nextPedestrianSeq++}`, [], 1, Math.random);
    const handle = createNPCHumanoidRig(cust.appearance);
    const isCrosswalk = index % 6 === 5;
    const isOpposite = !isCrosswalk && index % 3 === 2;
    const dir: 1 | -1 = index % 2 === 0 ? 1 : -1;
    const sidewalkZ = isOpposite ? 19.6 + (index % 3) * 0.55 : 5.5 + (index % 4) * 0.48;
    const x = isCrosswalk
      ? (index % 12 === 5 ? -5.2 : 5.2) + (Math.random() - 0.5) * 0.65
      : spreadAlongRoad
        ? -40 + ((index * 6.3) % 80)
        : dir === 1
          ? -44 - Math.random() * 4
          : 44 + Math.random() * 4;
    const z = isCrosswalk ? 6.8 + ((index * 2.7) % 12.2) : sidewalkZ;
    const rotY = isCrosswalk ? (dir === 1 ? 0 : Math.PI) : dir === 1 ? Math.PI / 2 : -Math.PI / 2;
    const hasUmbrella = this.weather === 'rainy' ? index % 5 !== 0 : false;
    handle.umbrellaGroup.visible = hasUmbrella;
    handle.group.position.set(x, this.sidewalkTopY, z);
    handle.group.rotation.y = rotY;
    this.scene.add(handle.group);
    this.streetPedestrians.push({
      id: cust.id,
      handle,
      x,
      z,
      rotY,
      dir,
      speed: 1.05 + (index % 4) * 0.14,
      sidewalkZ,
      mode: isCrosswalk ? 'crossing' : 'sidewalk',
      crossDir: dir,
      crossTimer: 0,
      waitTimer: 0,
      phaseOffset: index * 1.17,
      reactedClosed: false,
      hasUmbrella,
      shelterChecked: false,
    });
  }

  private initStreetPedestrians(): void {
    for (const p of this.streetPedestrians) {
      this.scene.remove(p.handle.group);
    }
    this.streetPedestrians = [];
    const target = this.getTargetStreetPedestrianCount();
    for (let i = 0; i < target; i++) {
      this.spawnOneStreetPedestrian(i, true);
    }
  }

  private updateStreetPedestrians(dt: number): void {
    const targetCount = this.getTargetStreetPedestrianCount();
    while (this.streetPedestrians.length < targetCount) {
      this.spawnOneStreetPedestrian(this.streetPedestrians.length, false);
    }
    while (this.streetPedestrians.length > targetCount) {
      const removed = this.streetPedestrians.pop();
      if (removed) this.scene.remove(removed.handle.group);
    }

    const profile = getWeatherProfile(this.weather);
    const isRaining = this.weather === 'rainy' || this.weatherRainBlend > 0.35;
    const speedMul = profile.pedestrianWalkSpeedMultiplier;
    const nowSec = performance.now() * 0.001;
    for (let idx = 0; idx < this.streetPedestrians.length; idx++) {
      const p = this.streetPedestrians[idx];
      const wantsUmbrella = isRaining && (idx % 5 !== 0);
      p.hasUmbrella = wantsUmbrella;
      p.handle.umbrellaGroup.visible =
        wantsUmbrella &&
        p.mode !== 'shelter_wait' &&
        !isPointUnderStoreCanopyOrRoof(p.x, p.z, this.shopState.hallTier, this.shopState.storageTier ?? 1);

      let moving = false;
      let desiredYaw = p.rotY;
      const moveSpeed = p.speed * speedMul;
      const prevPedX = p.x;
      const prevPedZ = p.z;

      if (p.mode === 'crossing') {
        const nextZ = p.z + p.crossDir * moveSpeed * 0.92 * dt;
        const onRoad = nextZ > 9.1 && nextZ < 18.8;
        const carNearCrosswalk =
          onRoad &&
          this.cityTraffic.some(
            (car) => Math.abs(car.group.position.x - p.x) < 6.8 && Math.abs(car.group.position.z - nextZ) < 1.85,
          );
        const truckNear =
          onRoad &&
          this.truckGroup.visible &&
          Math.abs(this.truckGroup.position.x - p.x) < 7.2 &&
          Math.abs(this.truckGroup.position.z - nextZ) < 2.0;

        if (!carNearCrosswalk && !truckNear) {
          p.z = nextZ;
          moving = true;
          desiredYaw = p.crossDir === 1 ? 0 : Math.PI;
          if (p.z >= 19.9) {
            p.crossDir = -1;
          } else if (p.z <= 6.6) {
            p.crossDir = 1;
          }
        } else {
          desiredYaw = p.crossDir === 1 ? 0 : Math.PI;
        }
      } else if (p.mode === 'sidewalk') {
        p.x += p.dir * moveSpeed * dt;
        moving = true;
        desiredYaw = p.dir === 1 ? Math.PI / 2 : -Math.PI / 2;

        if (p.x > 46) {
          p.x = -46;
          p.reactedClosed = false;
          p.shelterChecked = false;
        } else if (p.x < -46) {
          p.x = 46;
          p.reactedClosed = false;
          p.shelterChecked = false;
        }

        // In rain, some pedestrians without umbrellas duck under the VEXARO storefront awning
        if (
          isRaining &&
          !wantsUmbrella &&
          !p.shelterChecked &&
          p.sidewalkZ < 8.0 &&
          Math.abs(p.x) < 3.4
        ) {
          p.shelterChecked = true;
          p.mode = 'shelter_approach';
        } else if (
          !this.shopState.isOpen &&
          !p.reactedClosed &&
          p.sidewalkZ < 8.0 &&
          Math.abs(p.x) < 2.2 &&
          Math.abs(p.x) > 0.45 &&
          Math.floor((p.phaseOffset * 10 + p.x) % 3) === 0
        ) {
          // When shop is CLOSED, passing north-sidewalk pedestrians notice the closed storefront
          p.mode = 'window_approach';
        }
      } else if (p.mode === 'shelter_approach') {
        const tx = p.dir === 1 ? -1.8 : 1.8;
        const tz = 4.68;
        const dx = tx - p.x;
        const dz = tz - p.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.18) {
          p.mode = 'shelter_wait';
          p.waitTimer = 3.2 + (idx % 3) * 1.1;
        } else {
          const step = Math.min(d, moveSpeed * dt);
          p.x += (dx / d) * step;
          p.z += (dz / d) * step;
          desiredYaw = Math.atan2(dx, dz);
          moving = true;
        }
      } else if (p.mode === 'shelter_wait') {
        desiredYaw = 0;
        p.waitTimer -= dt;
        if (!isRaining || p.waitTimer <= 0) {
          p.mode = 'shelter_depart';
        }
      } else if (p.mode === 'shelter_depart') {
        const dx = p.dir * 0.85;
        const dz = p.sidewalkZ - p.z;
        const d = Math.hypot(dx, dz);
        if (Math.abs(dz) < 0.16) {
          p.z = p.sidewalkZ;
          p.mode = 'sidewalk';
        } else {
          const step = Math.min(d, moveSpeed * dt);
          p.x += (dx / d) * step;
          p.z += (dz / d) * step;
          desiredYaw = Math.atan2(dx, dz);
          moving = true;
        }
      } else if (p.mode === 'window_approach') {
        const tx = p.dir === 1 ? -0.55 : 0.55;
        const tz = 4.78;
        const dx = tx - p.x;
        const dz = tz - p.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.16) {
          p.mode = 'window_wait';
          p.waitTimer = 1.65;
          p.handle.emoteSprite.material = getSharedEmoteMaterials().thought;
          p.handle.emoteSprite.visible = true;
        } else {
          const step = Math.min(d, moveSpeed * dt);
          p.x += (dx / d) * step;
          p.z += (dz / d) * step;
          desiredYaw = Math.atan2(dx, dz);
          moving = true;
        }
      } else if (p.mode === 'window_wait') {
        desiredYaw = Math.PI;
        p.waitTimer -= dt;
        p.handle.emoteSprite.position.y = 1.98 + Math.sin(nowSec * 5.0) * 0.04;
        if (p.waitTimer <= 0 || this.shopState.isOpen) {
          p.handle.emoteSprite.visible = false;
          p.handle.head.rotation.y = 0;
          p.reactedClosed = true;
          p.mode = 'window_depart';
        }
      } else if (p.mode === 'window_depart') {
        const dx = p.dir * 0.9;
        const dz = p.sidewalkZ - p.z;
        const d = Math.hypot(dx, dz);
        if (Math.abs(dz) < 0.16) {
          p.z = p.sidewalkZ;
          p.mode = 'sidewalk';
        } else {
          const step = Math.min(d, moveSpeed * dt);
          p.x += (dx / d) * step;
          p.z += (dz / d) * step;
          desiredYaw = Math.atan2(dx, dz);
          moving = true;
        }
      }

      p.rotY += shortestAngleDiff(p.rotY, desiredYaw) * Math.min(1, 10 * dt);
      const surfaceY = p.z > 9.35 && p.z < 18.55 ? this.roadTopY : this.sidewalkTopY;
      p.handle.group.position.set(p.x, surfaceY, p.z);
      p.handle.group.rotation.y = p.rotY;

      const moveDist = Math.hypot(p.x - prevPedX, p.z - prevPedZ);
      updateNPCHumanoidPose(
        p.handle,
        {
          moving,
          moveDist,
          walkSpeed: moveSpeed,
          timeSec: nowSec,
          hasBasket: false,
          hasTrolley: false,
          atCounter: false,
          headLookYaw: p.mode === 'window_wait' ? Math.sin(nowSec * 5.2 + p.phaseOffset) * 0.34 : undefined,
          phaseOffset: p.phaseOffset,
        },
        dt,
      );
    }
  }

  private updateWindSway(dt: number): void {
    const t = performance.now() * 0.0014;
    for (const w of this.windSwayTargets) {
      const s = Math.sin(t + w.phase) * w.amplitude;
      const c = Math.cos(t * 0.78 + w.phase) * w.amplitude * 0.6;
      w.pivot.rotation.z = THREE.MathUtils.damp(w.pivot.rotation.z, s, 6, dt);
      w.pivot.rotation.x = THREE.MathUtils.damp(w.pivot.rotation.x, c, 6, dt);
    }
  }

  private updateBoxFlapAnimations(dt: number): void {
    if (this.heldBoxId) {
      const target = this.heldBoxFlapOpen ? 1 : 0;
      this.heldBoxFlapProgress = THREE.MathUtils.damp(this.heldBoxFlapProgress, target, 12, dt);
      setCardboardBoxFlapProgress(this.handsHandle.heldBoxVisual, this.heldBoxFlapProgress);
    }
    for (const box of this.shopState.boxes) {
      if (box.id === this.heldBoxId) continue;
      const vis = this.boxVisuals.get(box.id);
      if (!vis) continue;
      const cur = this.boxFlapProgress.get(box.id) ?? 0;
      const target = box.isOpen ? 1 : 0;
      if (Math.abs(cur - target) > 0.004) {
        const next = THREE.MathUtils.damp(cur, target, 12, dt);
        this.boxFlapProgress.set(box.id, next);
        setCardboardBoxFlapProgress(vis, next);
      }
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (gl && typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 4);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 24);
        }
      };
      this.frameId = window.setTimeout(poll, 4);
    } else {
      this.frameId = window.setTimeout(cb, 24);
    }
  }

  private updateFlyingRestockItems(dt: number): void {
    for (let i = this.activeFlyItems.length - 1; i >= 0; i--) {
      const item = this.activeFlyItems[i];
      item.elapsed += dt;
      if (item.elapsed < 0) continue;
      item.mesh.visible = true;
      const t = Math.min(1, item.elapsed / item.duration);
      item.mesh.position.lerpVectors(item.start, item.end, t);
      item.mesh.position.y += Math.sin(t * Math.PI) * 0.34;
      item.mesh.rotation.y += dt * 7;
      if (t >= 1) {
        this.scene.remove(item.mesh);
        this.activeFlyItems.splice(i, 1);
      }
    }
  }

  private updateBoxDropPhysics(): void {
    if (!this.physicsWorld.hasActiveBoxBodies() && this.pendingDumpsterCheckIds.size === 0) {
      return;
    }
    let recycledAny = false;
    for (const box of this.shopState.boxes) {
      if (box.id === this.heldBoxId) continue;
      const body = this.physicsWorld.getBoxBody(box.id);
      const vis = this.boxVisuals.get(box.id);
      if (body && vis) {
        vis.group.position.set(box.x, this.getBoxSurfaceY(box) + body.y, box.z);
        vis.group.rotation.set(body.rotX, box.rotationY, body.rotZ);
      } else if (!body && this.pendingDumpsterCheckIds.has(box.id) && vis) {
        vis.group.position.set(box.x, this.getBoxSurfaceY(box) + box.y, box.z);
        vis.group.rotation.set(0, box.rotationY, 0);
      }

      if (this.pendingDumpsterCheckIds.has(box.id)) {
        if (box.quantity <= 0 && Math.hypot(box.x - this.dumpsterPos.x, box.z - this.dumpsterPos.z) < 1.35) {
          this.recycleBoxAtDumpster(box.id);
          recycledAny = true;
          break;
        }
        if (!body) {
          this.pendingDumpsterCheckIds.delete(box.id);
        }
      }
    }
    if (recycledAny) {
      this.syncBoxesFromState();
    }
  }

  private updateCheckoutFx(dt: number): void {
    for (const [cid, handle] of this.checkoutHandles.entries()) {
      const fx = this.checkoutFx.get(cid);
      if (fx) {
        fx.scanFlash = Math.max(0, fx.scanFlash - dt);
        fx.beltScroll = Math.max(0, fx.beltScroll - dt);
        if (fx.scanFlash > 0) {
          handle.scannerLaserMat.color.set('#22c55e');
          handle.scannerLaser.scale.set(1.25, 1.8, 1);
        } else {
          handle.scannerLaserMat.color.set('#ef4444');
          handle.scannerLaser.scale.set(1, 1, 1);
        }
        if (fx.beltScroll > 0 && handle.beltTex) {
          handle.beltTex.offset.x += dt * 0.65;
          if (handle.beltBumpTex) {
            handle.beltBumpTex.offset.x = handle.beltTex.offset.x;
          }
        }
        if (fx.scanFlash <= 0 && fx.beltScroll <= 0) {
          this.checkoutFx.delete(cid);
        }
      }
    }
    for (const item of this.conveyorAnimItems) {
      item.mesh.position.x = THREE.MathUtils.damp(item.mesh.position.x, item.targetX, 11, dt);
      item.mesh.position.z = THREE.MathUtils.damp(item.mesh.position.z, item.targetZ, 11, dt);
    }
  }

  private updateLayoutModeTick(dt: number): void {
    // Turn off product shelf restock highlights while editing layout
    for (const h of this.shelfHandles.values()) {
      h.highlightMesh.visible = false;
    }

    if (this.placingNewCatalogId || this.movingFixtureId) {
      this.updateGhostTargetAndValidation(dt);
      const cid = this.placingNewCatalogId ?? this.movingCatalogId;
      const def = getFurnitureById(cid);
      const actionText = this.placingNewCatalogId ? `Place ${def?.name ?? 'Fixture'}` : `Place ${def?.name ?? 'Fixture'}`;
      const prompt: InteractionPromptInfo = {
        text: this.ghostValid ? `[Click / E] ${actionText}` : `Blocked: ${this.ghostReason ?? 'Invalid spot'}`,
        subtext: '[R] Rotate 90° · [Shift+R / Wheel] Rotate 15° · [Z] Snap · [Right-Click / Esc] Cancel',
        interactType: 'layout_place',
      };
      this.setPromptIfChanged(prompt);
      this.emitLayoutPlacementInfo();
      return;
    }

    // Browsing mode: highlight hovered fixture with emerald ghost outline
    const hit = this.getCurrentRaycastHit();
    let prompt: InteractionPromptInfo | null = null;
    this.hoveredFixtureId = null;
    this.hoveredFixtureKind = null;

    if (hit && hit.object.userData?.fixtureId) {
      const fid = String(hit.object.userData.fixtureId);
      const shelf = this.shopState.shelves.find((s) => s.id === fid);
      const furn = this.shopState.furniture.find((f) => f.id === fid);
      const cid = shelf ? getShelfCatalogId(shelf) : furn?.catalogId;
      const def = getFurnitureById(cid);
      if (def) {
        this.hoveredFixtureId = fid;
        this.hoveredFixtureKind = def.kind;
        const fx = shelf ? shelf.x : furn!.x;
        const fz = shelf ? shelf.z : furn!.z;
        const frot = shelf ? shelf.rotationY : furn!.rotationY;
        const fFloor = shelf ? (shelf.floor ?? 1) : (furn!.floor ?? 1);
        this.placementGhost.setDimensions(def.width, def.height, def.depth);
        this.placementGhost.group.position.set(fx, getFloorBaseY(fFloor), fz);
        this.placementGhost.group.rotation.y = frot;
        this.placementGhost.setValid(true);
        this.placementGhost.group.visible = true;

        prompt = {
          text: `[Click / E] Pick Up & Move ${def.name}`,
          subtext: '[Del / Backspace] Pack to Furniture Storage',
          interactType: 'layout_hover',
          targetId: fid,
        };
      }
    } else {
      this.placementGhost.group.visible = false;
      prompt = {
        text: 'Layout Mode: Aim at any shelf, chiller, checkout, PC, or decor',
        subtext: '[B] Exit Layout Mode · [Ctrl+Z] Undo · [Ctrl+Y] Redo',
        interactType: 'layout_idle',
      };
    }

    this.setPromptIfChanged(prompt);
    this.emitLayoutPlacementInfo();
  }

  private setPromptIfChanged(prompt: InteractionPromptInfo | null): void {
    const key = prompt ? `${prompt.interactType}:${prompt.targetId ?? ''}:${prompt.text}` : '';
    if (key !== this.lastPromptKey) {
      this.lastPromptKey = key;
      this.callbacks.onPromptChange(prompt);
    }
  }

  private updatePlayerMovement(dt: number, inputDt = dt): void {
    const f = !this.isOverlayOpen && !this.cctvModeActive
      ? (this.keysPressed.has(this.keyBindings.forward) ? 1 : 0) -
        (this.keysPressed.has(this.keyBindings.backward) ? 1 : 0)
      : 0;
    const r = !this.isOverlayOpen && !this.cctvModeActive
      ? (this.keysPressed.has(this.keyBindings.right) ? 1 : 0) -
        (this.keysPressed.has(this.keyBindings.left) ? 1 : 0)
      : 0;

    if (!this.isOverlayOpen && !this.cctvModeActive) {
      const lookTurn = (this.keysPressed.has('ArrowLeft') ? 1 : 0) - (this.keysPressed.has('ArrowRight') ? 1 : 0);
      const lookPitch = (this.keysPressed.has('ArrowUp') ? 1 : 0) - (this.keysPressed.has('ArrowDown') ? 1 : 0);
      if (lookTurn !== 0) {
        this.targetYaw += lookTurn * 1.9 * inputDt;
      }
      if (lookPitch !== 0) {
        this.targetPitch = THREE.MathUtils.clamp(this.targetPitch + lookPitch * 1.4 * inputDt, -1.38, 1.38);
      }
    }

    const lookLerp = 1 - Math.exp(-26 * Math.min(0.1, inputDt));
    this.yaw += (this.targetYaw - this.yaw) * lookLerp;
    this.pitch += (this.targetPitch - this.pitch) * lookLerp;

    const ps: PlayerPhysicsState = {
      x: this.playerPos.x,
      y: this.playerPos.y,
      z: this.playerPos.z,
      vx: this.cctvModeActive ? 0 : this.playerVelX,
      vy: this.playerVelY,
      vz: this.cctvModeActive ? 0 : this.playerVelZ,
      isGrounded: this.isGrounded,
      walkBobPhase: this.walkBobPhase,
      bobWeight: this.bobWeight,
      stepDistAccum: this.stepDistAccum,
    };

    const sprintingKey = this.keysPressed.has(this.keyBindings.sprint);
    const stepRes = this.physicsWorld.stepAll(
      inputDt,
      ps,
      {
        forward: f,
        right: r,
        yaw: this.yaw,
        sprint: sprintingKey,
        holdingBox: Boolean(this.heldBoxId),
        overlayOpen: this.isOverlayOpen || this.cctvModeActive,
        colliders: this.getActiveFloorColliders(this.playerPos.y - 1.7),
        hallTier: this.shopState.hallTier,
        storageTier: this.shopState.storageTier ?? 1,
        upperFloorTier: this.shopState.upperFloorTier ?? 1,
      },
      this.shopState.boxes,
      this.heldBoxId,
      (x, z, radius, feetY) => this.collidesWithStatic(x, z, radius, feetY),
      (outdoor) => this.sound.playFootstep(outdoor),
      () => this.sound.playBoxHandle(false),
    );

    this.playerPos.set(ps.x, ps.y, ps.z);
    this.playerVelX = ps.vx;
    this.playerVelY = ps.vy;
    this.playerVelZ = ps.vz;
    this.isGrounded = ps.isGrounded;
    this.walkBobPhase = ps.walkBobPhase;
    this.bobWeight = ps.bobWeight;
    this.stepDistAccum = ps.stepDistAccum;

    if (this.cctvModeActive) {
      const bounds = getHallBounds(this.shopState.hallTier);
      this.camera.position.set(bounds.maxX - 0.75, 4.45, 3.25);
      this.camera.lookAt(-0.4, 1.05, bounds.centerZ - 0.6);
      this.handsHandle.group.visible = false;
      return;
    }

    const isMoving = stepRes.isMoving;
    const sprinting = isMoving && sprintingKey && !this.isOverlayOpen;
    const desiredFov = this.graphics.fov + (sprinting ? 6 : 0);
    if (Math.abs(this.currentFov - desiredFov) > 0.04) {
      this.currentFov = THREE.MathUtils.damp(this.currentFov, desiredFov, 10, dt);
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    const newFloor = getFloorIndexFromY(this.playerPos.y - 1.7);
    if (newFloor !== this.currentPlayerFloor) {
      this.currentPlayerFloor = newFloor;
      this.floorGridHelper.position.y = getFloorBaseY(Math.max(1, newFloor)) + 0.004;
      this.callbacks.onPlayerFloorChange?.(newFloor);
    }

    const bobY = Math.sin(this.walkBobPhase) * 0.022 * this.bobWeight;
    this.camera.position.set(this.playerPos.x, this.playerPos.y + bobY, this.playerPos.z);
    this.camera.rotation.set(this.pitch, this.yaw, 0);

    const dYaw = shortestAngleDiff(this.prevSwayYaw, this.yaw);
    const dPitch = this.pitch - this.prevSwayPitch;
    this.prevSwayYaw = this.yaw;
    this.prevSwayPitch = this.pitch;
    const swayStrength = this.heldBoxId ? 1.0 : 0.42;
    this.boxCarrySwayX = THREE.MathUtils.clamp(
      THREE.MathUtils.damp(this.boxCarrySwayX, 0, 10, dt) - dYaw * 0.42 * swayStrength,
      -0.065,
      0.065,
    );
    this.boxCarrySwayY = THREE.MathUtils.clamp(
      THREE.MathUtils.damp(this.boxCarrySwayY, 0, 10, dt) - dPitch * 0.35 * swayStrength,
      -0.055,
      0.055,
    );
    const bobMul = this.heldBoxId ? 1.85 : 1.0;
    this.handsHandle.group.position.y =
      Math.sin(this.walkBobPhase * 0.5) * 0.007 * bobMul * this.bobWeight + this.boxCarrySwayY;
    this.handsHandle.group.position.x =
      Math.cos(this.walkBobPhase * 0.25) * 0.005 * bobMul * this.bobWeight + this.boxCarrySwayX;
    this.handsHandle.group.rotation.z = -this.boxCarrySwayX * 0.85;
    this.handsHandle.group.rotation.x = this.boxCarrySwayY * 0.7;

    if (this.heldBroomMesh) {
      this.heldBroomMesh.visible = this.holdingBroom && this.isPlaying && !this.layoutMode && !this.cctvModeActive;
      if (this.broomSwingTimer > 0) {
        this.broomSwingTimer = Math.max(0, this.broomSwingTimer - dt);
        const sp = Math.sin((this.broomSwingTimer / 0.42) * Math.PI * 2);
        this.heldBroomMesh.rotation.z = 0.28 + sp * 0.52;
        this.heldBroomMesh.rotation.y = sp * 0.35;
      } else {
        this.heldBroomMesh.rotation.z = 0.28;
        this.heldBroomMesh.rotation.y = 0;
      }
    }

    if (this.callbacks.onLocalTransform) {
      this.netBroadcastAccum += dt;
      if (this.netBroadcastAccum >= 0.066) {
        this.netBroadcastAccum = 0;
        const heldBox = this.shopState.boxes.find((b) => b.id === this.heldBoxId);
        this.callbacks.onLocalTransform(
          this.playerPos.x,
          this.playerPos.y - 1.7,
          this.playerPos.z,
          this.yaw,
          heldBox ? heldBox.productId : null,
        );
      }
    }
  }

  private updateDoorAnimation(dt: number): void {
    const playerNearDoor = Math.abs(this.playerPos.x) < 1.35 && Math.abs(this.playerPos.z - 4.0) < 1.35 && this.playerPos.y < 3.6;
    const npcNearDoor = this.customers.some((c) => Math.abs(c.x) < 1.6 && Math.abs(c.z - 4.0) < 1.6);
    const shouldOpen = playerNearDoor || (this.shopState.isOpen && npcNearDoor) || npcNearDoor;
    const target = shouldOpen ? 1 : 0;
    this.doorOpenAmount = THREE.MathUtils.damp(this.doorOpenAmount, target, 8, dt);
    // Sliding glass entrance doors
    this.doorLeftPivot.position.x = -0.52 - this.doorOpenAmount * 0.94;
    this.doorRightPivot.position.x = 0.52 + this.doorOpenAmount * 0.94;

    if (this.storageDoorLatchTimer > 0) {
      this.storageDoorLatchTimer = Math.max(0, this.storageDoorLatchTimer - dt);
    }
    if (this.storageDoorHandle) {
      const bounds = getHallBounds(this.shopState.hallTier);
      const sb = getStorageRoomBounds(this.shopState.hallTier, this.shopState.storageTier ?? 1);
      const distToStorageDoor = Math.hypot(this.playerPos.x - sb.doorCenterX, this.playerPos.z - bounds.minZ);
      const openStorage =
        (distToStorageDoor < 2.2 && this.playerPos.y < 3.6 && this.playerPos.y > -2.5) ||
        this.storageDoorLatchTimer > 0;
      this.storageDoorOpen = THREE.MathUtils.damp(this.storageDoorOpen, openStorage ? 1 : 0, 8, dt);
      this.storageDoorHandle.doorPivot.rotation.y = this.storageDoorOpen * -1.42;
    }
  }

  private updateChillerDoorsAnimation(dt: number): void {
    const feetY = this.playerPos.y - 1.7;
    for (const [shelfId, handle] of this.shelfHandles.entries()) {
      if (!handle.doorPivots || handle.doorPivots.length === 0) continue;
      const shelf = this.shopState.shelves.find((s) => s.id === shelfId);
      if (!shelf) continue;
      const shelfY = getFloorBaseY(shelf.floor ?? 1);
      const playerNear =
        Math.abs(feetY - shelfY) < 1.5 &&
        Math.hypot(this.playerPos.x - shelf.x, this.playerPos.z - shelf.z) < 1.9;
      const custNear =
        (shelf.floor ?? 1) === 1 &&
        this.customers.some(
          (c) => Math.hypot(c.x - shelf.x, c.z - shelf.z) < 1.65 && (c.state === 'shopping' || c.targetShelfId === shelfId),
        );
      const open = playerNear || custNear;
      handle.doorPivots.forEach((pivot, idx) => {
        const targetAngle = open ? (idx === 0 ? -1.12 : 1.12) : 0;
        pivot.rotation.y = THREE.MathUtils.damp(pivot.rotation.y, targetAngle, 9, dt);
      });
    }
  }

  private syncStaffVisualsFromState(): void {
    const activeIds = new Set((this.shopState.staff ?? []).filter((s) => s.active).map((s) => s.id));
    for (const [id, sv] of this.staffVisuals.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(sv.handle.group);
        this.staffVisuals.delete(id);
      }
    }
    const checkouts = this.shopState.furniture.filter((f) => f.kind === 'checkout');
    const bounds = getHallBounds(this.shopState.hallTier);
    let cashierIdx = 0;

    for (const member of this.shopState.staff ?? []) {
      if (!member.active) continue;
      let sv = this.staffVisuals.get(member.id);
      if (!sv) {
        const handle = createStaffAvatarGroup(member.role);
        let initX = -1.5;
        let initZ = -1.5;
        let initRot = 0;
        if (member.role === 'cashier' && checkouts.length > 0) {
          const co = checkouts[cashierIdx % checkouts.length];
          cashierIdx++;
          const c = Math.cos(co.rotationY);
          const s = Math.sin(co.rotationY);
          initX = co.x - 0.7 * s;
          initZ = co.z - 0.7 * c;
          initRot = co.rotationY;
        } else if (member.role === 'stocker') {
          initX = bounds.maxX - 1.4;
          initZ = bounds.minZ + 1.8;
        }
        handle.group.position.set(initX, 0.06, initZ);
        handle.group.rotation.y = initRot;
        this.scene.add(handle.group);
        sv = { handle, x: initX, z: initZ, rotY: initRot, targetX: initX, targetZ: initZ };
        this.staffVisuals.set(member.id, sv);
      }
    }
  }

  private updateStaffAndBusinessSimulation(dt: number): void {
    const activeStaff = (this.shopState.staff ?? []).filter((s) => s.active);
    const checkouts = this.shopState.furniture.filter((f) => f.kind === 'checkout');
    const bounds = getHallBounds(this.shopState.hallTier);
    const nowSec = performance.now() * 0.001;

    // Animate visible staff avatars
    let cashierIdx = 0;
    for (const member of activeStaff) {
      const sv = this.staffVisuals.get(member.id);
      if (!sv) continue;

      if (member.role === 'cashier' && checkouts.length > 0) {
        const co = checkouts[cashierIdx % checkouts.length];
        cashierIdx++;
        const c = Math.cos(co.rotationY);
        const s = Math.sin(co.rotationY);
        sv.targetX = co.x - 0.72 * s;
        sv.targetZ = co.z - 0.72 * c;
        sv.rotY = co.rotationY;
      } else if (member.role === 'stocker') {
        const boxTarget = this.shopState.boxes.find((b) => !b.carriedByPlayerId && b.quantity > 0);
        if (boxTarget && Math.floor(nowSec / 4) % 2 === 0) {
          sv.targetX = THREE.MathUtils.clamp(boxTarget.x, bounds.minX + 0.6, bounds.maxX - 0.6);
          sv.targetZ = THREE.MathUtils.clamp(boxTarget.z, bounds.minZ + 0.6, 3.4);
        } else if (this.shopState.shelves.length > 0) {
          const sh = this.shopState.shelves[Math.floor(nowSec / 4) % this.shopState.shelves.length];
          sv.targetX = THREE.MathUtils.clamp(sh.x, bounds.minX + 0.7, bounds.maxX - 0.7);
          sv.targetZ = THREE.MathUtils.clamp(sh.z + 0.9, bounds.minZ + 0.7, 3.4);
        }
      } else if (member.role === 'cleaner') {
        if (this.spills.length > 0) {
          const targetSpill = this.spills[0];
          sv.targetX = targetSpill.x;
          sv.targetZ = targetSpill.z;
          if (Math.hypot(sv.x - targetSpill.x, sv.z - targetSpill.z) < 0.85) {
            this.cleanFloorSpill(targetSpill.id, true);
          }
        } else {
          sv.targetX = Math.sin(nowSec * 0.35) * (bounds.width * 0.32);
          sv.targetZ = bounds.centerZ + Math.cos(nowSec * 0.28) * (bounds.depth * 0.28);
        }
      } else {
        sv.targetX = 1.6 + Math.sin(nowSec * 0.25) * 1.4;
        sv.targetZ = 1.8 + Math.cos(nowSec * 0.25) * 1.1;
      }

      const dx = sv.targetX - sv.x;
      const dz = sv.targetZ - sv.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.14) {
        const step = Math.min(dist, 1.45 * dt);
        sv.x += (dx / dist) * step;
        sv.z += (dz / dist) * step;
        const desiredYaw = Math.atan2(dx, dz);
        sv.rotY += shortestAngleDiff(sv.rotY, desiredYaw) * Math.min(1, 10 * dt);
        const sw = Math.sin(nowSec * 7.5) * 0.42;
        sv.handle.legL.rotation.x = sw;
        sv.handle.legR.rotation.x = -sw;
        sv.handle.armL.rotation.x = -sw * 0.6;
        sv.handle.armR.rotation.x = sw * 0.6;
      } else {
        sv.handle.legL.rotation.x = THREE.MathUtils.damp(sv.handle.legL.rotation.x, 0, 10, dt);
        sv.handle.legR.rotation.x = THREE.MathUtils.damp(sv.handle.legR.rotation.x, 0, 10, dt);
        sv.handle.armL.rotation.x = THREE.MathUtils.damp(sv.handle.armL.rotation.x, 0, 10, dt);
        sv.handle.armR.rotation.x = THREE.MathUtils.damp(sv.handle.armR.rotation.x, 0, 10, dt);
      }
      sv.handle.group.position.set(sv.x, 0.06, sv.z);
      sv.handle.group.rotation.y = sv.rotY;
    }

    // Active Cashier auto-scan & auto-checkout when player isn't actively holding Checkout Modal open
    const hasCashier = activeStaff.some((s) => s.role === 'cashier');
    if (hasCashier && this.activeCheckoutSession && !this.isOverlayOpen) {
      this.cashierWorkTimer += dt;
      if (!this.activeCheckoutSession.allScanned) {
        if (this.cashierWorkTimer >= 0.95) {
          this.cashierWorkTimer = 0;
          const nextItem = this.activeCheckoutSession.items.find((it) => !it.scanned);
          if (nextItem) {
            this.scanItemByUid(nextItem.uid);
          }
        }
      } else if (this.cashierWorkTimer >= 0.75) {
        this.cashierWorkTimer = 0;
        const res = completeCheckoutTransaction(
          this.shopState,
          this.activeCheckoutSession,
          Date.now(),
        );
        if (res.ok) {
          this.shopState = res.state;
          this.sound.playCashRegister();
          this.finishActiveCheckout();
          this.callbacks.onToast(
            `Cashier completed sale (+${formatINR(res.revenuePaise)})`,
            'success',
          );
          if (res.leveledUpTo) {
            this.callbacks.onToast(`Shop Leveled Up to Level ${res.leveledUpTo}!`, 'success');
          }
          this.callbacks.onStateSync(structuredClone(this.shopState));
        }
      }
    } else {
      this.cashierWorkTimer = 0;
    }

    // Active Stock Clerk auto-restocking from delivered boxes
    const hasStocker = activeStaff.some((s) => s.role === 'stocker');
    if (hasStocker && this.shopState.boxes.length > 0) {
      this.stockerWorkTimer -= dt;
      if (this.stockerWorkTimer <= 0) {
        this.stockerWorkTimer = 4.2;
        const step = performAutoStockerTransfer(this.shopState, 6);
        if (step.changed) {
          const objRes = recordShopObjectiveEvents(step.state, [{ type: 'restock_shelves', amount: 1 }]);
          this.shopState = objRes.state;
          const prod = getProductById(step.productId);
          this.syncShelvesFromState();
          this.syncBoxesFromState();
          this.callbacks.onToast(
            `Stock Clerk restocked ${step.placedCount} × ${prod?.name ?? 'goods'}.`,
            'info',
          );
          this.callbacks.onStateSync(structuredClone(this.shopState));
        }
      }
    }

    // Open-shift business simulation: floor spills, freshness, cleanliness, CCTV & periodic wages
    if (this.shopState.isOpen) {
      if (!this.isOverlayOpen && this.spills.length < 3) {
        this.spillSpawnTimer -= dt;
        if (this.spillSpawnTimer <= 0) {
          this.spillSpawnTimer = 34 + Math.random() * 14;
          this.spawnFloorSpill();
        }
      }

      this.businessTickAccum += dt;
      if (this.businessTickAccum >= 6.0) {
        this.businessTickAccum = 0;
        const hasCleaner = activeStaff.some((s) => s.role === 'cleaner');
        const spillPenalty = this.spills.length * 0.8;
        const nextClean = hasCleaner
          ? Math.min(100, (this.shopState.finance?.cleanlinessPct ?? 100) + 4)
          : Math.max(
              55,
              (this.shopState.finance?.cleanlinessPct ?? 100) -
                (this.customers.length > 0 ? 0.6 : 0) -
                spillPenalty,
            );

        const nextFresh = { ...(this.shopState.finance?.shelfFreshnessPct ?? {}) };
        const decayRate = this.shopState.upgrades?.freshnessMonitor ? 0.45 : 1.1;
        for (const sh of this.shopState.shelves) {
          const prod = getProductById(sh.productId);
          if (!prod || sh.quantity <= 0 || !PERISHABLE_CATEGORIES.has(prod.category)) continue;
          const cur = nextFresh[sh.id] ?? 100;
          nextFresh[sh.id] = Math.max(35, Number((cur - decayRate).toFixed(1)));
        }

        this.shopState = {
          ...this.shopState,
          finance: {
            ...(this.shopState.finance ?? {
              grossRevenuePaise: this.shopState.stats.totalRevenuePaise,
              wholesaleSpendPaise: 0,
              staffWagesPaise: 0,
              upgradesSpendPaise: 0,
              wasteLossPaise: 0,
              shrinkageLostPaise: 0,
              securityIncidentsPrevented: 0,
              cleanlinessPct: 100,
              itemSalesCounts: {},
              shelfFreshnessPct: {},
            }),
            cleanlinessPct: nextClean,
            shelfFreshnessPct: nextFresh,
          },
        };
      }

      if ((this.shopState.vending?.machineCount ?? 0) > 0 && (this.shopState.vending?.stockUnits ?? 0) > 0) {
        this.vendingTickAccum += dt;
        if (this.vendingTickAccum >= 16.0) {
          this.vendingTickAccum = 0;
          const prevEarned = this.shopState.vending?.totalEarnedPaise ?? 0;
          const vNext = tickVendingPassiveSales(this.shopState, 1);
          if ((vNext.vending?.totalEarnedPaise ?? 0) > prevEarned) {
            this.shopState = vNext;
            this.callbacks.onStateSync(structuredClone(this.shopState));
          }
        }
      }

      if (activeStaff.length > 0) {
        this.payrollTimer += dt;
        if (this.payrollTimer >= 60) {
          this.payrollTimer = 0;
          const pay = processPayrollCycle(this.shopState);
          if (pay.wagesPaidPaise > 0) {
            this.shopState = pay.state;
            this.callbacks.onToast(`Staff payroll settled: -${formatINR(pay.wagesPaidPaise)}`, 'info');
            this.callbacks.onStateSync(structuredClone(this.shopState));
          }
        }
      }

      if (this.customers.length >= 3) {
        this.securityTimer -= dt;
        if (this.securityTimer <= 0) {
          this.securityTimer = 48;
          if (this.shopState.upgrades?.cctvSecurity) {
            this.shopState.finance.securityIncidentsPrevented += 1;
            this.callbacks.onToast('CCTV Camera deterred suspicious shopper activity!', 'success');
            this.callbacks.onStateSync(structuredClone(this.shopState));
          }
        }
      }
    }
  }

  private spawnFloorSpill(): void {
    const bounds = getHallBounds(this.shopState.hallTier);
    for (let attempt = 0; attempt < 18; attempt++) {
      const rx = THREE.MathUtils.lerp(bounds.minX + 0.9, bounds.maxX - 0.9, Math.random());
      const rz = THREE.MathUtils.lerp(bounds.minZ + 0.9, 2.6, Math.random());
      if (this.collidesWithStatic(rx, rz, 0.44)) continue;
      if (this.spills.some((s) => Math.hypot(s.x - rx, s.z - rz) < 1.4)) continue;
      const id = `spill-${this.nextSpillSeq++}`;
      const built = createFloorSpillGroup(id);
      built.group.position.set(rx, 0.06, rz);
      this.scene.add(built.group);
      this.interactables.push(built.hitbox);
      this.spills.push({ id, x: rx, z: rz, group: built.group, hitbox: built.hitbox });
      return;
    }
  }

  private cleanFloorSpill(spillId: string, byStaff = false): void {
    const idx = this.spills.findIndex((s) => s.id === spillId);
    if (idx < 0) return;
    const sp = this.spills[idx];
    this.spills.splice(idx, 1);
    this.scene.remove(sp.group);
    this.removeInteractable(sp.hitbox);

    const res = recordFloorSpillCleaned(this.shopState);
    this.shopState = res.state;
    if (!byStaff) {
      this.sound.playRestockPop(0);
      this.callbacks.onToast(
        `Cleaned floor spill (+${res.xpEarned} XP · Cleanliness ${Math.round(res.cleanlinessPct)}%)`,
        'success',
      );
      if (res.leveledUpTo) {
        this.callbacks.onToast(`Shop Leveled Up to Level ${res.leveledUpTo}!`, 'success');
      }
    }
    this.callbacks.onStateSync(structuredClone(this.shopState));
  }

  private updateClockHands(): void {
    if (!this.clockHands) return;
    const d = new Date();
    const mins = d.getMinutes() + d.getSeconds() / 60;
    const hrs = (d.getHours() % 12) + mins / 60;
    this.clockHands.minute.rotation.z = -(mins / 60) * Math.PI * 2;
    this.clockHands.hour.rotation.z = -(hrs / 12) * Math.PI * 2;
  }

  private updateDeliveryTruck(dt: number, nowMs: number): void {
    if (!this.truckAnimActive) {
      const readyOrder = this.shopState.orders.find((o) => o.status === 'in_transit');
      if (readyOrder && nowMs >= readyOrder.deliveryEtaMs - 2200) {
        this.truckAnimActive = true;
        this.truckTimer = 0;
        this.truckPendingOrderId = readyOrder.id;
        this.truckUnloaded = false;
        this.truckGroup.visible = true;
        this.truckGroup.position.set(-44, this.roadTopY, 10.6);
      }
      return;
    }

    const prevTruckX = this.truckGroup.position.x;
    this.truckTimer += dt;
    if (this.truckTimer < 2.2) {
      const t = THREE.MathUtils.smoothstep(this.truckTimer / 2.2, 0, 1);
      this.truckGroup.position.set(THREE.MathUtils.lerp(-44, -2.1, t), this.roadTopY, 10.6);
      const braking = this.truckTimer > 1.55;
      this.truckBrakeMats.forEach((m) => (m.emissiveIntensity = braking ? 1.5 : 0.25));
      this.truckHazardMats.forEach((m) => (m.emissiveIntensity = 0.15));
    } else if (this.truckTimer < 4.4) {
      this.truckGroup.position.set(-2.1, this.roadTopY, 10.6);
      const hazardOn = Math.floor(this.truckTimer * 3.5) % 2 === 0;
      this.truckHazardMats.forEach((m) => (m.emissiveIntensity = hazardOn ? 1.8 : 0.12));
      this.truckBrakeMats.forEach((m) => (m.emissiveIntensity = 1.65));

      if (!this.truckUnloaded && this.truckPendingOrderId) {
        this.truckUnloaded = true;
        const order = this.shopState.orders.find((o) => o.id === this.truckPendingOrderId);
        if (order) {
          order.status = 'delivered';
          const newBoxes = createBoxesForDeliveredOrder(order, { x: -2.1, z: 6.1 }, 'deliv');
          newBoxes.forEach((nb, idx) => {
            this.physicsWorld.spawnThrownBox(nb, 0.48 + (idx % 6) * 0.14, 0, -0.2, 0, 0);
          });
          this.shopState.boxes.push(...newBoxes);
          this.sound.playTruckArrival();
          this.syncBoxesFromState();
          this.callbacks.onStateSync(structuredClone(this.shopState));
          this.callbacks.onToast(
            `Delivery arrived! ${newBoxes.length} box(es) unloaded outside entrance.`,
            'success',
          );
        }
      }
    } else if (this.truckTimer < 7.2) {
      const t = THREE.MathUtils.smoothstep((this.truckTimer - 4.4) / 2.8, 0, 1);
      this.truckGroup.position.set(THREE.MathUtils.lerp(-2.1, 44, t), this.roadTopY, 10.6);
      this.truckHazardMats.forEach((m) => (m.emissiveIntensity = 0.15));
      this.truckBrakeMats.forEach((m) => (m.emissiveIntensity = 0.2));
    } else {
      this.truckAnimActive = false;
      this.truckGroup.visible = false;
      this.truckPendingOrderId = null;
    }
    const truckMoved = this.truckGroup.position.x - prevTruckX;
    if (Math.abs(truckMoved) > 0.0001) {
      const spin = truckMoved / 0.4;
      for (const w of this.truckWheels) {
        // spinPivot sits inside mount.rotation.y = -PI/2, so negative X rotation rolls top toward +X (forward)
        w.rotation.x -= spin;
      }
      if (this.isPlaying && !this.isOverlayOpen && this.truckGroup.visible) {
        const dx = this.playerPos.x - this.truckGroup.position.x;
        const dz = this.playerPos.z - this.truckGroup.position.z;
        if (Math.abs(dx) < 3.0 && Math.abs(dz) < 1.35) {
          const pushDir = dz >= 0 ? 1 : -1;
          const candZ = this.playerPos.z + pushDir * 0.72;
          if (!this.collidesWithStatic(this.playerPos.x, candZ, 0.34)) {
            this.playerPos.z = candZ;
          }
          if (this.carHornCooldown <= 0) {
            this.carHornCooldown = 2.0;
            this.sound.playCarHorn();
            this.callbacks.onToast('Delivery truck arriving — stay clear of the curb lane!', 'warning');
          }
        }
      }
    }
  }

  private getMaxNpcCap(): number {
    if (this.graphics.npcDensity === 'low') return 5;
    if (this.graphics.npcDensity === 'high') return 11;
    return 8;
  }

  private pickBestCheckoutId(): string | null {
    const checkouts = this.shopState.furniture.filter((f) => f.kind === 'checkout');
    if (checkouts.length === 0) return null;
    let bestId = checkouts[0].id;
    let bestCount = Infinity;
    for (const ch of checkouts) {
      const count = this.customers.filter(
        (c) =>
          (c.state === 'queuing' || c.state === 'at_counter' || c.state === 'paying') &&
          c.targetCheckoutId === ch.id,
      ).length;
      if (count < bestCount) {
        bestCount = count;
        bestId = ch.id;
      }
    }
    return bestId;
  }

  private ensureNavGrid(): NavGrid {
    if (!this.navGrid || this.navGridDirty) {
      this.navGrid = buildNavGrid(this.shopState.hallTier, this.npcStaticColliders, 0.24, 0.4);
      this.navGridDirty = false;
    }
    return this.navGrid;
  }

  private collidesWithNpcStatic(x: number, z: number, radius: number): boolean {
    for (const r of this.npcStaticColliders) {
      if (x + radius > r.minX && x - radius < r.maxX && z + radius > r.minZ && z - radius < r.maxZ) {
        return true;
      }
    }
    const bounds = getHallBounds(this.shopState.hallTier);
    if (x < -14 || x > 14 || z < bounds.minZ + 0.15 || z > 10.5) return true;
    return false;
  }

  private setCustomerEmote(
    c: CustomerState,
    vis: CustomerVisualHandle,
    kind: CustomerEmoteKind | null,
    duration = 2.4,
  ): void {
    let tracker = this.customerStallTracker.get(c.id);
    if (!tracker) {
      tracker = { idleSec: 0, emoteKind: null, emoteTimer: 0 };
      this.customerStallTracker.set(c.id, tracker);
    }
    tracker.emoteKind = kind;
    tracker.emoteTimer = kind ? duration : 0;
    if (kind) {
      const mats = getSharedEmoteMaterials();
      vis.emoteSprite.material = mats[kind];
      vis.emoteSprite.visible = true;
    } else {
      vis.emoteSprite.visible = false;
    }
  }

  private getCheckoutRegisterWorldPos(co: PlacedFurnitureItem): { x: number; z: number } {
    const def = getFurnitureById(co.catalogId);
    const isSelf = def?.variant === 'self_checkout';
    const isExpress = def?.variant === 'express' || isSelf;
    const scanX = isSelf ? -0.18 : isExpress ? -0.32 : -0.55;
    const scanZ = 0.04;
    const cosR = Math.cos(co.rotationY);
    const sinR = Math.sin(co.rotationY);
    return {
      x: co.x + scanX * cosR + scanZ * sinR,
      z: co.z - scanX * sinR + scanZ * cosR,
    };
  }

  private enterCustomerQueue(c: CustomerState): void {
    const checkouts = this.shopState.furniture.filter((f) => f.kind === 'checkout');
    if (checkouts.length > 0) {
      const allFull = checkouts.every(
        (ch) =>
          this.customers.filter(
            (q) =>
              q.id !== c.id &&
              (q.state === 'queuing' || q.state === 'at_counter' || q.state === 'paying') &&
              (q.targetCheckoutId ?? checkouts[0].id) === ch.id,
          ).length >= 3,
      );
      if (allFull) {
        const vis = this.customerVisuals.get(c.id);
        if (vis) {
          this.setCustomerEmote(c, vis, 'full_queue', 3.0);
        }
        if (this.checkoutFullToastCooldown <= 0) {
          this.checkoutFullToastCooldown = 8;
          this.callbacks.onToast('Checkouts are full! Open another lane or clear the queue.', 'warning');
        }
      }
    }
    c.targetCheckoutId = this.pickBestCheckoutId();
    c.state = 'queuing';
    this.customerQueueSeq.set(c.id, this.nextQueueSeq++);
    this.customerNavCache.delete(c.id);
  }

  private seatCustomerAtCheckout(c: CustomerState, checkout: PlacedFurnitureItem): void {
    const qSpot = computeCheckoutQueueSpot(checkout, 0);
    const regPos = this.getCheckoutRegisterWorldPos(checkout);
    c.x = qSpot.x;
    c.z = qSpot.z;
    c.rotationY = Math.atan2(regPos.x - c.x, regPos.z - c.z);
    c.state = 'at_counter';
    c.targetCheckoutId = checkout.id;
    this.customerNavCache.delete(c.id);

    const vis = this.customerVisuals.get(c.id);
    if (vis) {
      vis.group.position.set(c.x, 0.06, c.z);
      vis.group.rotation.y = c.rotationY;
      // Items are placed from basket/trolley onto the checkout conveyor belt
      vis.basketItemsGroup.visible = false;
      vis.trolleyItemsGroup.visible = false;
    }

    const sess = createCheckoutSession(c);
    sess.checkoutId = checkout.id;
    this.activeCheckoutSession = sess;
    this.updateCheckoutVisuals();
    this.callbacks.onCheckoutSessionUpdate(structuredClone(sess));
    this.callbacks.onToast(`${c.name} is ready at checkout (${c.basketItems.length} items).`, 'info');
  }

  private tryOpenCheckout(checkoutId?: string): void {
    if (this.activeCheckoutSession) {
      if (!this.activeCheckoutSession.allScanned) {
        const nextItem = this.activeCheckoutSession.items.find((it) => !it.scanned);
        if (nextItem) {
          this.scanItemByUid(nextItem.uid);
        }
        return;
      }
      this.completeActiveCheckoutSaleInWorld(this.activeCheckoutSession.paymentMethod ?? undefined);
      return;
    }

    // If a customer is already waiting right at the counter / lead queue spot, seat them immediately
    const checkouts = this.shopState.furniture.filter((f) => f.kind === 'checkout');
    const targetCheckout =
      (checkoutId ? checkouts.find((ch) => ch.id === checkoutId) : undefined) ?? checkouts[0];
    if (targetCheckout) {
      const waitingNearCounter = this.customers.find((c) => {
        if (c.state !== 'queuing' && c.state !== 'at_counter') return false;
        const cid = c.targetCheckoutId ?? checkouts[0]?.id;
        if (cid !== targetCheckout.id) return false;
        const qSpot = computeCheckoutQueueSpot(targetCheckout, 0);
        return Math.hypot(c.x - qSpot.x, c.z - qSpot.z) < 1.35;
      });
      if (waitingNearCounter && waitingNearCounter.basketItems.length > 0) {
        this.seatCustomerAtCheckout(waitingNearCounter, targetCheckout);
        return;
      }
    }

    this.callbacks.onToast('Waiting for a customer to reach checkout.', 'info');
  }

  private updateCustomersAI(dt: number): void {
    const activeCap = Math.min(6, computeEffectiveCustomerCap(this.getMaxNpcCap(), this.weather));
    if (this.shopState.isOpen && this.customers.length < activeCap) {
      this.customerSpawnTimer -= dt;
      if (this.customerSpawnTimer <= 0) {
        const entranceOccupied = this.customers.some(
          (c) => Math.abs(c.x) < 1.35 && c.z > 2.2 && c.z < 5.0,
        );
        if (entranceOccupied) {
          this.customerSpawnTimer = 0.75;
        } else {
          this.customerSpawnTimer = computeWeatherEntranceSpawnInterval(4.2, 1.4, this.weather);
          const hasTrolleys =
            Boolean(this.shopState.upgrades?.expressTrolleys) ||
            this.shopState.furniture.some((f) => f.catalogId === 'furn_decor_trolleys');
          const cust = generateCustomer(
            `cust-${this.nextCustomerSeq++}`,
            this.shopState.shelves,
            this.shopState.level,
            Math.random,
          );
          cust.z = 7.6;
          if (hasTrolleys && !cust.profile.browsingOnly && this.shopState.shelves.length > 0) {
            cust.hasTrolley = true;
            const extra = 1 + Math.floor(Math.random() * 2);
            cust.profile.desiredItemCount += extra;
            if (cust.shoppingList.length > 0) {
              cust.shoppingList[0].qty += extra;
            }
          }
          this.customers.push(cust);
          this.customerStallTracker.set(cust.id, { idleSec: 0, emoteKind: null, emoteTimer: 0 });
          const vis = createNPCHumanoidRig(cust.appearance);
          vis.paymentHitbox.userData.customerId = cust.id;
          vis.group.position.set(cust.x, 0.06, cust.z);
          this.scene.add(vis.group);
          this.customerVisuals.set(cust.id, vis);
        }
      }
    }

    const checkouts = this.shopState.furniture.filter((f) => f.kind === 'checkout');
    const queueCustomers = this.customers.filter(
      (c) => c.state === 'queuing' || c.state === 'at_counter' || c.state === 'paying',
    );
    const nowSec = performance.now() * 0.001;

    for (let i = this.customers.length - 1; i >= 0; i--) {
      const c = this.customers[i];
      const vis = this.customerVisuals.get(c.id);
      if (!vis) continue;

      let tracker = this.customerStallTracker.get(c.id);
      if (!tracker) {
        tracker = { idleSec: 0, emoteKind: null, emoteTimer: 0 };
        this.customerStallTracker.set(c.id, tracker);
      }
      if (tracker.emoteTimer > 0) {
        tracker.emoteTimer -= dt;
        vis.emoteSprite.position.y = 1.98 + Math.sin(nowSec * 5.5) * 0.04;
        if (tracker.emoteTimer <= 0) {
          this.setCustomerEmote(c, vis, null);
        }
      }

      const prevCustX = c.x;
      const prevCustZ = c.z;
      let moving = false;
      let expectingMovement = false;

      if (c.state === 'entering') {
        if (!this.shopState.isOpen) {
          c.state = 'leaving';
        } else {
          expectingMovement = true;
          // Walk cleanly through sliding doorway to entry waypoint 1.5u inside shop (0, 2.5), never stopping on welcome mat
          const atEntryInside = c.z <= 2.8;
          const targetX = atEntryInside ? -2.45 : 0.0;
          const targetZ = atEntryInside ? 2.45 : 2.5;
          moving = this.moveCustomerToward(c, vis, targetX, targetZ, dt);
          if (atEntryInside && Math.hypot(c.x - (-2.45), c.z - 2.45) < 0.45) {
            c.state = 'getting_basket';
            c.waitTimer = 0.45;
          }
        }
      } else if (c.state === 'getting_basket') {
        c.waitTimer -= dt;
        const angleDiff = shortestAngleDiff(c.rotationY, Math.PI);
        c.rotationY += angleDiff * Math.min(1, 10 * dt);
        if (c.waitTimer <= 0) {
          const hasAnyStock = this.shopState.shelves.some((s) => s.productId && s.quantity > 0);
          if (!hasAnyStock) {
            this.shopState.stats.dissatisfiedCustomers += 1;
            this.setCustomerEmote(c, vis, 'angry', 2.6);
            c.state = 'leaving';
            c.hasBasket = false;
            vis.basketGroup.visible = false;
            vis.trolleyGroup.visible = false;
          } else {
            if (c.hasTrolley) {
              c.hasBasket = false;
              vis.basketGroup.visible = false;
              vis.trolleyGroup.visible = true;
              vis.trolleyItemsGroup.visible = true;
            } else {
              c.hasBasket = true;
              vis.basketGroup.visible = true;
              vis.trolleyGroup.visible = false;
            }
            this.sound.playBasketClick();
            c.state = 'shopping';
            c.waitTimer = 0.35;
          }
        }
      } else if (c.state === 'shopping') {
        if (c.profile.browsingOnly || c.shoppingList.length === 0) {
          if (c.basketItems.length === 0) {
            c.state = 'leaving';
            c.hasBasket = false;
            vis.basketGroup.visible = false;
            vis.trolleyGroup.visible = false;
          } else {
            this.enterCustomerQueue(c);
          }
        } else {
          const nextNeed = c.shoppingList[0];
          let targetShelf = this.shopState.shelves.find(
            (s) => s.productId === nextNeed.productId && s.quantity > 0,
          );
          if (!targetShelf) {
            targetShelf = this.shopState.shelves.find((s) => s.productId && s.quantity > 0);
          }

          if (!targetShelf) {
            c.dissatisfiedCount += 1;
            c.shoppingList.shift();
            if (c.shoppingList.length === 0) {
              if (c.basketItems.length === 0) {
                this.shopState.stats.dissatisfiedCustomers += 1;
                this.setCustomerEmote(c, vis, 'angry', 2.5);
                c.state = 'leaving';
                c.hasBasket = false;
                vis.basketGroup.visible = false;
                vis.trolleyGroup.visible = false;
              } else {
                this.enterCustomerQueue(c);
              }
            }
          } else {
            const spot = computeDisplayFrontSpot(targetShelf);
            const distSpot = Math.hypot(spot.x - c.x, spot.z - c.z);
            if (distSpot >= 0.24) expectingMovement = true;
            moving = this.moveCustomerToward(c, vis, spot.x, spot.z, dt);
            if (!moving) {
              const angleDiff = shortestAngleDiff(c.rotationY, spot.faceYaw);
              c.rotationY += angleDiff * Math.min(1, 12 * dt);
              c.waitTimer -= dt;
              if (c.waitTimer <= 0) {
                const takeQty = Math.min(nextNeed.qty, targetShelf.quantity);
                const prod = getProductById(targetShelf.productId);
                if (prod && takeQty > 0) {
                  const effectivePrice = getEffectiveSellPricePaise(
                    prod.sellPricePaise,
                    prod.category,
                    this.shopState,
                    prod.id,
                  );
                  const priceEval = evaluatePriceDemand(
                    prod.unitCostPaise,
                    prod.sellPricePaise,
                    effectivePrice,
                  );
                  const rejectChance = priceEval.isOverpriced
                    ? Math.max(0.15, 1 - priceEval.buyProbability)
                    : 0;
                  if (rejectChance > 0 && Math.random() < rejectChance) {
                    c.dissatisfiedCount += 1;
                    this.setCustomerEmote(c, vis, 'expensive', 2.4);
                  } else {
                    targetShelf.quantity -= takeQty;
                    for (let q = 0; q < takeQty; q++) {
                      c.basketItems.push({
                        uid: `${c.id}-it-${c.basketItems.length}`,
                        productId: prod.id,
                        pricePaise: effectivePrice,
                        scanned: false,
                      });
                      if (c.hasTrolley) {
                        if (vis.trolleyItemsGroup.children.length < 12) {
                          const mini = createProductMesh(prod, this.productTextures, this.anisotropy, 0.54);
                          const mIdx = vis.trolleyItemsGroup.children.length;
                          mini.position.set(-0.11 + (mIdx % 3) * 0.11, 0, -0.09 + Math.floor(mIdx / 3) * 0.08);
                          vis.trolleyItemsGroup.add(mini);
                        }
                      } else if (vis.basketItemsGroup.children.length < 10) {
                        const mini = createProductMesh(prod, this.productTextures, this.anisotropy, 0.52);
                        const mIdx = vis.basketItemsGroup.children.length;
                        mini.position.set(-0.08 + (mIdx % 3) * 0.08, 0, -0.05 + Math.floor(mIdx / 3) * 0.06);
                        vis.basketItemsGroup.add(mini);
                      }
                    }
                    const isPromoItem = this.shopState.activePromo?.productId === prod.id;
                    if (isPromoItem || priceEval.demandLabel === 'High Demand') {
                      this.setCustomerEmote(c, vis, 'happy', 2.0);
                    }
                    this.syncShelvesFromState();
                    this.callbacks.onStateSync(structuredClone(this.shopState));
                  }
                }
                c.shoppingList.shift();
                c.waitTimer = 0.8 + Math.random() * 0.6;
                if (c.shoppingList.length === 0) {
                  if (c.basketItems.length > 0) {
                    this.enterCustomerQueue(c);
                  } else {
                    if (c.dissatisfiedCount > 0) {
                      this.shopState.stats.dissatisfiedCustomers += 1;
                      this.setCustomerEmote(c, vis, 'angry', 2.4);
                    }
                    c.state = 'leaving';
                  }
                }
              }
            }
          }
        }
      } else if (c.state === 'queuing') {
        const checkout = checkouts.find((ch) => ch.id === c.targetCheckoutId) ?? checkouts[0];
        if (!checkout) {
          this.customerQueueSeq.delete(c.id);
          c.state = 'leaving';
        } else {
          c.targetCheckoutId = checkout.id;
          if (!this.customerQueueSeq.has(c.id)) {
            this.customerQueueSeq.set(c.id, this.nextQueueSeq++);
          }
          const laneQueue = queueCustomers
            .filter((q) => (q.targetCheckoutId ?? checkouts[0]?.id) === checkout.id)
            .sort((a, b) => {
              const rank = (s: CustomerState['state']) => (s === 'at_counter' || s === 'paying' ? 0 : 1);
              const ra = rank(a.state);
              const rb = rank(b.state);
              if (ra !== rb) return ra - rb;
              return (this.customerQueueSeq.get(a.id) ?? 0) - (this.customerQueueSeq.get(b.id) ?? 0);
            });
          const qIndex = Math.max(0, laneQueue.findIndex((q) => q.id === c.id));
          const qSpot = computeCheckoutQueueSpot(checkout, qIndex);
          const distToSpot = Math.hypot(qSpot.x - c.x, qSpot.z - c.z);
          const ignoreSep = distToSpot < 0.9;
          const arrivalTol = qIndex === 0 ? 0.14 : 0.2;
          if (distToSpot >= arrivalTol) expectingMovement = true;
          moving = this.moveCustomerToward(c, vis, qSpot.x, qSpot.z, dt, ignoreSep, arrivalTol);
          const regPos = this.getCheckoutRegisterWorldPos(checkout);
          if (!moving) {
            c.x = THREE.MathUtils.damp(c.x, qSpot.x, 10, dt);
            c.z = THREE.MathUtils.damp(c.z, qSpot.z, 10, dt);
            const lookYaw = Math.atan2(regPos.x - c.x, regPos.z - c.z);
            const angleDiff = shortestAngleDiff(c.rotationY, lookYaw);
            c.rotationY += angleDiff * Math.min(1, 14 * dt);
            const laneBusy = laneQueue.some(
              (q) => q.id !== c.id && (q.state === 'at_counter' || q.state === 'paying'),
            );
            if (qIndex === 0 && !laneBusy && !this.activeCheckoutSession) {
              this.seatCustomerAtCheckout(c, checkout);
            }
          }
        }
      } else if (c.state === 'at_counter') {
        const checkout = checkouts.find((ch) => ch.id === c.targetCheckoutId) ?? checkouts[0];
        if (checkout) {
          const qSpot = computeCheckoutQueueSpot(checkout, 0);
          const regPos = this.getCheckoutRegisterWorldPos(checkout);
          c.x = THREE.MathUtils.damp(c.x, qSpot.x, 12, dt);
          c.z = THREE.MathUtils.damp(c.z, qSpot.z, 12, dt);
          const lookYaw = Math.atan2(regPos.x - c.x, regPos.z - c.z);
          const angleDiff = shortestAngleDiff(c.rotationY, lookYaw);
          c.rotationY += angleDiff * Math.min(1, 14 * dt);
        }
        vis.paymentHandGroup.visible = true;
        vis.cardPropMesh.visible = c.paymentMethod === 'card';
        vis.cashPropMesh.visible = c.paymentMethod !== 'card';
        if (!this.interactables.includes(vis.paymentHitbox)) {
          this.interactables.push(vis.paymentHitbox);
        }
      } else if (c.state === 'leaving') {
        this.customerQueueSeq.delete(c.id);
        vis.paymentHandGroup.visible = false;
        this.removeInteractable(vis.paymentHitbox);
        vis.basketGroup.visible = false;
        vis.trolleyGroup.visible = false;
        vis.basketItemsGroup.visible = false;
        vis.bagGroup.visible = c.basketItems.length > 0;
        const exitX = c.z < 4.5 ? 0.0 : c.id.charCodeAt(c.id.length - 1) % 2 === 0 ? -9 : 9;
        const exitZ = c.z < 4.5 ? 5.3 : 8.8;
        moving = this.moveCustomerToward(c, vis, exitX, exitZ, dt);
        if ((!moving && c.z > 7.8) || (c.z > 8.2 && Math.abs(c.x) > 7.5)) {
          this.removeInteractable(vis.paymentHitbox);
          this.scene.remove(vis.group);
          this.customerVisuals.delete(c.id);
          this.customerNavCache.delete(c.id);
          this.customerStallTracker.delete(c.id);
          this.customerQueueSeq.delete(c.id);
          this.customers.splice(i, 1);
          continue;
        }
      }

      if (c.state !== 'at_counter') {
        vis.paymentHandGroup.visible = false;
        this.removeInteractable(vis.paymentHitbox);
      }

      // Stuck / idle > 3.0s safety fallback
      const movedDelta = Math.hypot(c.x - prevCustX, c.z - prevCustZ);
      if (expectingMovement && movedDelta < 0.06 * dt) {
        tracker.idleSec += dt;
        if (tracker.idleSec > 3.0) {
          tracker.idleSec = 0;
          this.setCustomerEmote(c, vis, 'angry', 2.4);
          c.hasBasket = false;
          vis.basketGroup.visible = false;
          vis.trolleyGroup.visible = false;
          c.state = 'leaving';
          this.customerNavCache.delete(c.id);
          this.customerQueueSeq.delete(c.id);
        }
      } else if (movedDelta > 0.1 * dt || !expectingMovement) {
        tracker.idleSec = 0;
      }

      vis.group.position.set(c.x, 0.06, c.z);
      vis.group.rotation.y = c.rotationY;

      updateNPCHumanoidPose(
        vis,
        {
          moving,
          moveDist: movedDelta,
          walkSpeed: c.profile.walkSpeed,
          timeSec: nowSec,
          hasBasket: Boolean(c.hasBasket),
          hasTrolley: Boolean(c.hasTrolley && vis.trolleyGroup.visible),
          atCounter: c.state === 'at_counter',
          browsingShelf: c.state === 'shopping' && !moving && !c.hasTrolley,
          headLookYaw:
            moving
              ? 0
              : c.state === 'at_counter' || c.state === 'queuing'
                ? Math.sin((nowSec * 1.4 + (c.id.charCodeAt(c.id.length - 1) % 7)) * 0.6) * 0.03
                : Math.sin(nowSec * 1.4 + (c.id.charCodeAt(c.id.length - 1) % 7)) * 0.14,
          phaseOffset: c.id.charCodeAt(c.id.length - 1) % 7,
        },
        dt,
      );
    }
  }

  private moveCustomerToward(
    c: CustomerState,
    vis: CustomerVisualHandle,
    tx: number,
    tz: number,
    dt: number,
    ignoreSeparation = false,
    arrivalRadius = 0.24,
  ): boolean {
    const finalDist = Math.hypot(tx - c.x, tz - c.z);
    if (finalDist < arrivalRadius) {
      this.customerNavCache.delete(c.id);
      return false;
    }

    // Use A* pathfinding when navigating inside the store footprint
    let targetX = tx;
    let targetZ = tz;
    const insideNavBounds = c.z <= 6.1 && tz <= 6.1;

    if (insideNavBounds) {
      const grid = this.ensureNavGrid();
      if (hasClearLineOfSight(grid, { x: c.x, z: c.z }, { x: tx, z: tz })) {
        targetX = tx;
        targetZ = tz;
      } else {
        let nav = this.customerNavCache.get(c.id);
        const goalMoved = !nav || Math.hypot(nav.goalX - tx, nav.goalZ - tz) > 0.35;
        if (goalMoved || (nav && nav.stallTimer > 0.65)) {
          const waypoints = findGridPath(grid, c.x, c.z, tx, tz);
          nav = {
            goalX: tx,
            goalZ: tz,
            waypoints,
            idx: 0,
            stallTimer: 0,
            lastX: c.x,
            lastZ: c.z,
          };
          this.customerNavCache.set(c.id, nav);
        }
        if (nav && nav.idx < nav.waypoints.length) {
          while (
            nav.idx < nav.waypoints.length - 1 &&
            Math.hypot(nav.waypoints[nav.idx].x - c.x, nav.waypoints[nav.idx].z - c.z) < 0.3
          ) {
            nav.idx++;
          }
          targetX = nav.waypoints[nav.idx].x;
          targetZ = nav.waypoints[nav.idx].z;
        }
      }
    }

    const dx = targetX - c.x;
    const dz = targetZ - c.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.04) return false;

    const step = Math.min(dist, c.profile.walkSpeed * dt);
    const nx = dx / dist;
    const nz = dz / dist;

    let sepX = 0;
    let sepZ = 0;
    if (!ignoreSeparation) {
      for (const other of this.customers) {
        if (other.id === c.id) continue;
        const ox = c.x - other.x;
        const oz = c.z - other.z;
        const d2 = ox * ox + oz * oz;
        if (d2 > 0.0001 && d2 < 0.42) {
          const d = Math.sqrt(d2);
          sepX += (ox / d) * (0.65 - d) * 0.55;
          sepZ += (oz / d) * (0.65 - d) * 0.55;
        }
      }
    }

    const moveDirLen = Math.hypot(nx + sepX, nz + sepZ) || 1;
    const mx = (nx + sepX) / moveDirLen;
    const mz = (nz + sepZ) / moveDirLen;
    const prevX = c.x;
    const prevZ = c.z;

    const candX = c.x + mx * step;
    if (!this.collidesWithNpcStatic(candX, c.z, 0.24)) c.x = candX;
    const candZ = c.z + mz * step;
    if (!this.collidesWithNpcStatic(c.x, candZ, 0.24)) c.z = candZ;

    // Track stall progression for automatic re-routing
    const nav = this.customerNavCache.get(c.id);
    if (nav) {
      const moved = Math.hypot(c.x - prevX, c.z - prevZ);
      if (moved < step * 0.22) {
        nav.stallTimer += dt;
      } else {
        nav.stallTimer = Math.max(0, nav.stallTimer - dt * 2);
      }
    }

    const desiredYaw = Math.atan2(nx, nz);
    const diff = shortestAngleDiff(c.rotationY, desiredYaw);
    c.rotationY += diff * Math.min(1, 14 * dt);

    if (c.hasTrolley && vis.trolleyGroup.visible) {
      const movedDist = Math.hypot(c.x - prevX, c.z - prevZ);
      if (movedDist > 0.0001) {
        const wSpin = movedDist / 0.045;
        for (const tw of vis.trolleyWheels) {
          tw.rotation.x += wSpin;
        }
      }
    }
    return true;
  }

  private updateRemoteAvatars(dt: number): void {
    for (const av of this.remoteAvatars.values()) {
      av.group.position.lerp(av.targetPos, 1 - Math.exp(-12 * dt));
      av.group.rotation.y = av.targetYaw;
    }
  }

  private emitInspectorIfChanged(info: HoveredItemInspectorInfo | null): void {
    const key = info ? JSON.stringify(info) : '';
    if (key !== this.lastInspectorKey) {
      this.lastInspectorKey = key;
      this.callbacks.onHoveredItemChange?.(info);
    }
  }

  private updateRaycastHoverAndHighlights(): void {
    const heldBox = this.shopState.boxes.find((b) => b.id === this.heldBoxId);
    const heldProd = heldBox ? getProductById(heldBox.productId) : undefined;

    for (const [shelfId, handle] of this.shelfHandles.entries()) {
      const shelf = this.shopState.shelves.find((s) => s.id === shelfId);
      const def = shelf ? getFurnitureById(getShelfCatalogId(shelf)) : undefined;
      const categoryOk =
        !heldProd || !def?.allowedCategories || def.allowedCategories.includes(heldProd.category);
      const storageOk =
        !heldProd || !def?.allowedStorageTypes || def.allowedStorageTypes.includes(heldProd.storageType);
      const compatible =
        Boolean(heldBox) &&
        Boolean(shelf) &&
        categoryOk &&
        storageOk &&
        shelf!.quantity < shelf!.capacity &&
        (shelf!.productId === null || shelf!.quantity === 0 || shelf!.productId === heldBox!.productId);
      handle.highlightMesh.visible = compatible;
    }

    const hit = this.getCurrentRaycastHit();
    if (this.lightSwitchHandle) {
      this.lightSwitchHandle.highlightMesh.visible =
        hit?.object.userData?.interactType === 'light_switch';
    }
    let prompt: InteractionPromptInfo | null = null;
    let inspectorInfo: HoveredItemInspectorInfo | null = null;

    if (hit) {
      const d = hit.object.userData;
      if (d.interactType === 'light_switch') {
        const lightsOn = this.shopState.lightsOn !== false;
        prompt = {
          text: lightsOn ? '[Click / E] Turn off lights' : '[Click / E] Turn on lights',
          subtext: lightsOn
            ? 'Save on End-of-Day electricity bill'
            : 'Illuminate ceiling panels & basement storage',
          interactType: 'light_switch',
        };
      } else if (d.interactType === 'broom_stand') {
        prompt = {
          text: this.holdingBroom
            ? '[Click / E] Return Cleaning Broom to Rack'
            : '[Click / E] Pick Up Cleaning Broom',
          subtext: 'Equip broom to sweep floor spills & keep store spotless',
          interactType: 'broom_stand',
        };
      } else if (d.interactType === 'storage_door') {
        prompt = {
          text: '[Click / E] Backroom Storage Door',
          subtext: 'STAFF ONLY · Downward Staircase to Basement Storage',
          interactType: 'storage_door',
        };
      } else if (d.interactType === 'pos_keypad') {
        const keyVal = String(d.keyVal ?? '');
        const readyCard =
          this.activeCheckoutSession?.allScanned && this.activeCheckoutSession.paymentMethod === 'card';
        prompt = {
          text: readyCard
            ? `[Click] POS Key ${keyVal}`
            : `POS Keypad (${keyVal})`,
          subtext: readyCard
            ? `Total ${formatINR(this.activeCheckoutSession!.scannedTotalPaise)} · Entered ₹${this.activeCheckoutSession!.cardInputText || '0'}`
            : 'Active during Card / UPI checkout',
          interactType: 'pos_keypad',
        };
      } else if (d.interactType === 'cash_denom') {
        const label = String(d.label ?? 'Cash');
        const readyCash =
          this.activeCheckoutSession?.allScanned && this.activeCheckoutSession.paymentMethod === 'cash';
        const expected = readyCash ? getExpectedCashChangePaise(this.activeCheckoutSession!) : 0;
        const given = readyCash ? (this.activeCheckoutSession!.changeGivenPaise ?? 0) : 0;
        prompt = {
          text: readyCash ? `[Click] Give ${label}` : `${label} Compartment`,
          subtext: readyCash
            ? `Giving ${formatINR(given)} / Change Due ${formatINR(expected)}`
            : 'Indian Rupee currency slot',
          interactType: 'cash_denom',
        };
      } else if (d.interactType === 'cash_reset') {
        prompt = {
          text: '[Click] Reset Change (RST)',
          subtext: 'Clear current Giving... amount back to ₹0',
          interactType: 'cash_reset',
        };
      } else if (d.interactType === 'cash_drawer') {
        const readyCash =
          this.activeCheckoutSession?.allScanned && this.activeCheckoutSession.paymentMethod === 'cash';
        const changeDue = readyCash ? getExpectedCashChangePaise(this.activeCheckoutSession!) : 0;
        prompt = {
          text: readyCash
            ? changeDue === 0
              ? '[Click / E] Complete Exact Cash Payment'
              : `[Click / E] Open Cash Drawer · Return ${formatINR(changeDue)}`
            : '[Click / E] Open / Close Cash Drawer',
          subtext: readyCash
            ? `Received ${formatINR(this.activeCheckoutSession!.cashTenderedPaise ?? this.activeCheckoutSession!.scannedTotalPaise)}`
            : 'Organized Rupee note & coin compartments',
          interactType: 'cash_drawer',
        };
      } else if (d.interactType === 'card_terminal') {
        const readyCard =
          this.activeCheckoutSession?.allScanned && this.activeCheckoutSession.paymentMethod === 'card';
        const tapped = Boolean(this.activeCheckoutSession?.cardTapped);
        prompt = {
          text: readyCard
            ? tapped
              ? `[Click / E] Confirm Card (${formatINR(this.activeCheckoutSession!.scannedTotalPaise)})`
              : `[Click / E] Tap Card (${formatINR(this.activeCheckoutSession!.scannedTotalPaise)})`
            : 'VEXARO PAY POS Terminal',
          subtext: readyCard
            ? tapped
              ? 'Type exact ₹ amount on 3D keypad or keyboard & press OK'
              : 'Tap customer card then enter amount on keypad'
            : 'Scan all conveyor belt items first',
          interactType: 'card_terminal',
        };
      } else if (d.interactType === 'customer_payment') {
        const cust = this.customers.find((c) => c.id === d.customerId);
        const isCard = cust?.paymentMethod === 'card';
        const ready = Boolean(this.activeCheckoutSession?.allScanned);
        const changeDue = ready && !isCard ? getExpectedCashChangePaise(this.activeCheckoutSession!) : 0;
        prompt = {
          text: ready
            ? isCard
              ? this.activeCheckoutSession?.cardTapped
                ? 'Customer Card Inserted in Terminal'
                : `[Click / E] Take Customer Card (${formatINR(this.activeCheckoutSession!.scannedTotalPaise)})`
              : changeDue === 0
                ? '[Click / E] Take Exact Cash'
                : `[Click / E] Return ${formatINR(changeDue)} Change from Drawer`
            : isCard
              ? 'Customer Holding Card — Click Belt Items to Scan First'
              : 'Customer Holding Cash — Click Belt Items to Scan First',
          subtext: 'Direct in-world payment hand-off',
          interactType: 'customer_payment',
          targetId: d.customerId,
        };
      } else if (d.interactType === 'open_sign') {
        prompt = {
          text: `[E / Click] Toggle Shop: Currently ${this.shopState.isOpen ? 'OPEN' : 'CLOSED'}`,
          subtext: this.shopState.isOpen ? 'Click to stop new arrivals' : 'Click to welcome customers',
          interactType: 'open_sign',
        };
      } else if (d.interactType === 'management_pc') {
        prompt = {
          text: '[E / Click] Store Hub PC (Order, Furniture, Paints & Expand)',
          subtext: 'Buy fixtures, order wholesale stock, paint & expand store',
          interactType: 'management_pc',
        };
      } else if (d.interactType === 'promo_board') {
        const promo = this.shopState.activePromo;
        const promoProd = promo ? getProductById(promo.productId) : null;
        prompt = {
          text: '[E / Click] Store Promo Signboard',
          subtext:
            promo && promoProd
              ? `Active Deal: ${promo.discountPct}% OFF ${promoProd.name}`
              : 'Set a 10% or 15% store deal to attract shoppers',
          interactType: 'promo_board',
        };
      } else if (d.interactType === 'spill') {
        prompt = {
          text: this.holdingBroom
            ? '[E / Click] Sweep Floor Spill (+12 XP)'
            : '[E / Click] Clean Floor Spill (+12 XP)',
          subtext: 'Keeps store cleanliness & shopper satisfaction high',
          interactType: 'spill',
          targetId: d.spillId,
        };
      } else if (d.interactType === 'checkout') {
        const sess = this.activeCheckoutSession;
        const changeDue =
          sess?.allScanned && sess.paymentMethod === 'cash'
            ? Math.max(0, (sess.cashTenderedPaise ?? sess.scannedTotalPaise) - sess.scannedTotalPaise)
            : 0;
        prompt = {
          text: sess
            ? sess.allScanned
              ? sess.paymentMethod === 'cash'
                ? `[Click / E] Give Change ${formatINR(changeDue)} (Cash Drawer)`
                : `[Click / E] Charge Card ${formatINR(sess.scannedTotalPaise)} (POS Terminal)`
              : `[Click / E] Scan Next Item (${sess.items.filter((i) => i.scanned).length}/${sess.items.length})`
            : 'Checkout Counter (Waiting for customer)',
          subtext: sess
            ? `Running Total ${formatINR(sess.scannedTotalPaise)} · Click items directly on conveyor belt`
            : 'Press [B] anytime to rearrange furniture',
          interactType: 'checkout',
        };
      } else if (d.interactType === 'conveyor_item') {
        const item = this.activeCheckoutSession?.items.find((i) => i.uid === d.itemUid);
        const prod = getProductById(item?.productId);
        prompt = {
          text: `[Click / E] Scan ${prod?.name ?? 'Product'}`,
          subtext: prod ? formatINR(prod.sellPricePaise) : undefined,
          interactType: 'conveyor_item',
          targetId: d.itemUid,
        };
      } else if (d.interactType === 'dumpster') {
        prompt = {
          text: heldBox
            ? heldBox.quantity <= 0
              ? '[E / Click] Sell Empty Box at Scrap Bin (+₹15 + 15 XP)'
              : '[E / Click] Dispose Box in Scrap / Recycling Bin'
            : 'Outdoor Scrap / Recycling Bin (+₹15 & +15 XP)',
          subtext: heldBox
            ? 'Press [G] to toss or [E] to sell empty carton directly'
            : 'Bring empty cartons here for scrap cash or stack in Backroom Storage',
          interactType: 'dumpster',
        };
      } else if (d.interactType === 'box') {
        const box = this.shopState.boxes.find((b) => b.id === d.boxId);
        const prod = getProductById(box?.productId);
        prompt = {
          text:
            box && box.quantity <= 0
              ? '[Click / E] Pick up Empty Carton (Recycle at Dumpster +₹15)'
              : `[Click / E] Pick up Box: ${prod?.name ?? 'Products'} (${box?.quantity ?? 0})`,
          subtext: '[F] Open/Close Flaps · Toss with [G]',
          interactType: 'box',
          targetId: d.boxId,
        };
        if (box && prod && box.quantity > 0) {
          const effPrice = getEffectiveSellPricePaise(prod.sellPricePaise, prod.category, this.shopState, prod.id);
          const profitPaise = effPrice - prod.unitCostPaise;
          const marginPct = Math.round((profitPaise / Math.max(1, prod.unitCostPaise)) * 100);
          inspectorInfo = {
            title: prod.name,
            source: 'box',
            storageType: prod.storageType,
            stockCount: box.quantity,
            capacity: box.maxQuantity,
            wholesaleCostPaise: prod.unitCostPaise,
            retailPricePaise: effPrice,
            marketPricePaise: prod.sellPricePaise,
            profitPaise,
            marginPct,
            promoDiscountPct:
              this.shopState.activePromo?.productId === prod.id ? this.shopState.activePromo.discountPct : null,
          };
        }
      } else if (d.interactType === 'shelf') {
        const shelf = this.shopState.shelves.find((s) => s.id === d.shelfId);
        const def = shelf ? getFurnitureById(getShelfCatalogId(shelf)) : undefined;
        const prod = getProductById(shelf?.productId);
        const effPrice = prod
          ? getEffectiveSellPricePaise(prod.sellPricePaise, prod.category, this.shopState, prod.id)
          : 0;
        const heldStorageBad =
          Boolean(heldProd) &&
          Boolean(def?.allowedStorageTypes) &&
          !def!.allowedStorageTypes!.includes(heldProd!.storageType);
        prompt = {
          text:
            heldBox && heldBox.quantity > 0
              ? heldStorageBad
                ? `Incompatible: ${heldProd!.name} needs ${formatStorageTypeLabel(heldProd!.storageType)}`
                : `[E / LMB] Restock ${def?.name ?? 'Display'} (${shelf?.quantity ?? 0}/${shelf?.capacity ?? 24})`
              : `${prod?.name ?? `Empty ${def?.name ?? 'Display'}`} · ${shelf?.quantity ?? 0}/${shelf?.capacity ?? 24}`,
          subtext: prod
            ? `${formatINR(effPrice)} · [B] Layout Mode`
            : heldBox?.quantity === 0
              ? 'Carton is empty — recycle at dumpster (+₹15)'
              : 'Bring a product box to restock · [B] Layout Mode',
          interactType: 'shelf',
          targetId: d.shelfId,
        };
        if (shelf && prod && shelf.quantity > 0) {
          const profitPaise = effPrice - prod.unitCostPaise;
          const marginPct = Math.round((profitPaise / Math.max(1, prod.unitCostPaise)) * 100);
          inspectorInfo = {
            title: prod.name,
            source: 'shelf',
            storageType: prod.storageType,
            stockCount: shelf.quantity,
            capacity: shelf.capacity,
            wholesaleCostPaise: prod.unitCostPaise,
            retailPricePaise: effPrice,
            marketPricePaise: prod.sellPricePaise,
            profitPaise,
            marginPct,
            promoDiscountPct:
              this.shopState.activePromo?.productId === prod.id ? this.shopState.activePromo.discountPct : null,
          };
        }
      } else if (d.interactType === 'decor') {
        const def = getFurnitureById(d.catalogId);
        prompt = {
          text: def?.name ?? 'Store Decoration',
          subtext: 'Press [B] to move or rotate this fixture',
          interactType: 'decor',
          targetId: d.fixtureId,
        };
      }
    }

    this.setPromptIfChanged(prompt);
    this.emitInspectorIfChanged(inspectorInfo);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.sound.stopAmbient();
    this.exitPointerLock();

    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('blur', this.onWindowBlurBound);
    document.removeEventListener('pointerlockchange', this.onPointerLockChangeBound);
    this.renderer.domElement.removeEventListener('mousemove', this.onMouseMoveBound);
    this.renderer.domElement.removeEventListener('mousedown', this.onMouseDownBound);
    this.renderer.domElement.removeEventListener('wheel', this.onWheelBound);
    this.renderer.domElement.removeEventListener('contextmenu', this.onContextMenuBound);
    window.removeEventListener('mouseup', this.onMouseUpBound);
    this.resizeObserver?.disconnect();

    try {
      this.foliageAndParticles?.dispose();
      this.gfxPipeline?.dispose();
    } catch {
      // ignore disposal cleanup
    }
    if (this.renderer?.domElement?.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}

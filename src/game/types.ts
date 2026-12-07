export type ProductCategory =
  | 'dairy'
  | 'bakery'
  | 'snacks'
  | 'beverages'
  | 'frozen'
  | 'household';

export type PackageShape =
  | 'carton'
  | 'bag'
  | 'bottle'
  | 'box'
  | 'tub'
  | 'can';

export type StorageType = 'shelf' | 'fridge' | 'freezer';

export interface ProductDef {
  id: string;
  name: string;
  category: ProductCategory;
  storageType: StorageType;
  unitCostPaise: number;
  sellPricePaise: number;
  boxQuantity: number;
  unlockLevel: number;
  packageShape: PackageShape;
  primaryColor: string;
  accentColor: string;
  labelText: string;
  description: string;
}

export type FurnitureKind =
  | 'shelf'
  | 'refrigerator'
  | 'table'
  | 'checkout'
  | 'computer'
  | 'decor';

export interface FurnitureCatalogDef {
  id: string;
  name: string;
  kind: FurnitureKind;
  variant: string;
  width: number;
  depth: number;
  height: number;
  capacity: number;
  allowedCategories?: ProductCategory[];
  allowedStorageTypes?: StorageType[];
  costPaise: number;
  unlockLevel: number;
  description: string;
}

export interface PlacedFurnitureItem {
  id: string;
  catalogId: string;
  kind: 'checkout' | 'computer' | 'decor';
  x: number;
  z: number;
  rotationY: number;
  floor?: number;
}

export interface SavedShopLayout {
  id: string;
  name: string;
  savedAtMs: number;
  shelves: Array<{ id: string; catalogId: string; x: number; z: number; rotationY: number; floor?: number }>;
  furniture: PlacedFurnitureItem[];
}

export interface ShelfState {
  id: string;
  catalogId?: string;
  fixtureKind?: 'shelf' | 'refrigerator' | 'table';
  x: number;
  z: number;
  rotationY: number;
  floor?: number;
  productId: string | null;
  quantity: number;
  capacity: number;
  styleId: string;
}

export interface BoxState {
  id: string;
  productId: string;
  quantity: number;
  maxQuantity: number;
  x: number;
  y: number;
  z: number;
  rotationY: number;
  floor?: number;
  isOpen: boolean;
  carriedByPlayerId: string | null;
}

export interface OrderLineItem {
  productId: string;
  boxes: number;
  unitBoxCostPaise: number;
}

export type OrderStatus = 'in_transit' | 'unloading' | 'delivered';

export interface OrderState {
  id: string;
  items: OrderLineItem[];
  totalCostPaise: number;
  orderedAtMs: number;
  deliveryEtaMs: number;
  status: OrderStatus;
}

export interface CustomerAppearance {
  gender?: 'boy' | 'girl';
  skinColor: string;
  shirtColor: string;
  pantsColor: string;
  hairColor: string;
  hairStyle: 'short' | 'bob' | 'tall' | 'cap';
  heightScale: number;
}

export interface CustomerShoppingProfile {
  budgetPaise: number;
  patienceSec: number;
  walkSpeed: number;
  desiredItemCount: number;
  prefersBudget: boolean;
  browsingOnly: boolean;
  preferredMethod: 'cash' | 'card';
}

export type CustomerBehaviorState =
  | 'entering'
  | 'getting_basket'
  | 'shopping'
  | 'queuing'
  | 'at_counter'
  | 'paying'
  | 'leaving';

export interface CustomerBasketItem {
  uid: string;
  productId: string;
  pricePaise: number;
  scanned: boolean;
}

export interface CustomerState {
  id: string;
  name: string;
  appearance: CustomerAppearance;
  profile: CustomerShoppingProfile;
  state: CustomerBehaviorState;
  hasBasket: boolean;
  hasTrolley?: boolean;
  basketItems: CustomerBasketItem[];
  shoppingList: Array<{ productId: string; qty: number }>;
  x: number;
  z: number;
  rotationY: number;
  targetShelfId: string | null;
  targetCheckoutId?: string | null;
  waitTimer: number;
  dissatisfiedCount: number;
  cashTenderedPaise: number;
  paymentMethod: 'cash' | 'card';
}

export interface CheckoutSession {
  checkoutId?: string;
  customerId: string | null;
  customerName: string;
  items: CustomerBasketItem[];
  scannedTotalPaise: number;
  allScanned: boolean;
  paymentMethod: 'cash' | 'card' | null;
  cashTenderedPaise: number;
  changeGivenPaise: number;
  cardInputText: string;
  cardTapped?: boolean;
  cashDrawerOpened?: boolean;
  errorMessage: string | null;
  successMessage: string | null;
}

export type CustomizationCategory =
  | 'wall_paint'
  | 'wallpaper'
  | 'floor_material'
  | 'ambient_lighting'
  | 'ceiling_light'
  | 'decorative_light'
  | 'furniture_decor'
  | 'shelf_style'
  | 'checkout_style'
  | 'exterior_paint'
  | 'signboard';

export interface CustomizationItemDef {
  id: string;
  name: string;
  category: CustomizationCategory;
  unlockLevel: number;
  costPaise: number;
  colorHex: string;
  secondaryHex?: string;
  pattern?: 'solid' | 'stripe' | 'terrazzo' | 'wood' | 'tile' | 'concrete' | 'neon' | 'warm' | 'cool' | 'daylight';
  decorType?: 'plant' | 'flower_pot' | 'chair' | 'table' | 'poster' | 'clock' | 'painting' | 'led_strip' | 'neon_sign' | 'spotlight' | 'hanging_light' | 'ceiling_panel';
  description: string;
}

export interface ShopCustomizationState {
  wallPaintId: string;
  floorMaterialId: string;
  ambientLightId: string;
  ceilingLightId: string;
  shelfStyleId: string;
  checkoutStyleId: string;
  exteriorPaintId: string;
  signboardId: string;
  activeDecorIds: string[];
}

export interface GraphicsSettings {
  preset: 'low' | 'medium' | 'high';
  resolutionScale: number;
  shadows: boolean;
  shadowMapSize: 512 | 1024 | 2048 | 4096;
  ambientOcclusion: boolean;
  viewDistance: number;
  textureQuality: 'low' | 'medium' | 'high';
  npcDensity: 'low' | 'medium' | 'high';
  vsync: boolean;
  masterVolume: number;
  sfxVolume: number;
  ambientVolume: number;
  mouseSensitivity: number;
  fov: number;
}

export interface KeyBindings {
  forward: string;
  backward: string;
  left: string;
  right: string;
  interact: string;
  drop: string;
  layoutMode: string;
  rotate: string;
  gridSnap: string;
  sprint: string;
  jump: string;
  pause: string;
}

export interface ShopStats {
  customersServed: number;
  itemsSold: number;
  totalRevenuePaise: number;
  ordersPlaced: number;
  dissatisfiedCustomers: number;
}

export type StaffRoleId = 'cashier' | 'stocker' | 'cleaner' | 'manager';

export interface StaffMember {
  id: string;
  role: StaffRoleId;
  name: string;
  wagePerMinutePaise: number;
  active: boolean;
  hiredAtMs: number;
}

export interface StoreUpgradesState {
  digitalTags: boolean;
  cctvSecurity: boolean;
  freshnessMonitor: boolean;
  expressTrolleys: boolean;
}

export type BusinessLicenseId =
  | 'cold_chain_permit'
  | 'artisan_margin_permit'
  | 'wholesale_vip_permit';

export interface FinanceLedgerState {
  grossRevenuePaise: number;
  wholesaleSpendPaise: number;
  staffWagesPaise: number;
  upgradesSpendPaise: number;
  wasteLossPaise: number;
  shrinkageLostPaise: number;
  securityIncidentsPrevented: number;
  cleanlinessPct: number;
  itemSalesCounts: Record<string, number>;
  shelfFreshnessPct: Record<string, number>;
}

export type DailyObjectiveType =
  | 'sell_items'
  | 'restock_shelves'
  | 'serve_customers'
  | 'place_orders'
  | 'earn_revenue'
  | 'customize_store';

export interface DailyObjective {
  id: string;
  type: DailyObjectiveType;
  title: string;
  target: number;
  progress: number;
  rewardMoneyPaise: number;
  rewardXp: number;
  claimed: boolean;
}

export interface DailyObjectivesState {
  dayNumber: number;
  dateKey: string;
  objectives: DailyObjective[];
  completedTotal: number;
}

export interface PromoOfferState {
  productId: string;
  discountPct: 10 | 15;
}

export type WeatherType = 'clear' | 'overcast' | 'rainy';

export interface BankLoanState {
  activeLoanPaise: number;
  totalBorrowedPaise: number;
  totalRepaidPaise: number;
}

export interface VendingMachineState {
  machineCount: number;
  stockUnits: number;
  maxStockUnits: number;
  pendingRevenuePaise: number;
  totalEarnedPaise: number;
}

export type MusicTrackId = 'none' | 'chill_bazaar' | 'lofi_aisle' | 'city_night';

export interface StoreToolDef {
  id: string;
  name: string;
  unlockLevel: number;
  costPaise: number;
  description: string;
  perkLabel: string;
}

export interface DeliveryVehicleDef {
  id: string;
  tier: number;
  name: string;
  unlockLevel: number;
  costPaise: number;
  deliveryDelayMs: number;
  description: string;
  perkLabel: string;
}

export interface ShopSaveState {
  version: number;
  shopName: string;
  moneyPaise: number;
  level: number;
  xp: number;
  xpToNext: number;
  isOpen: boolean;
  hallTier: number;
  storageTier?: number;
  upperFloorTier?: number;
  shelves: ShelfState[];
  furniture: PlacedFurnitureItem[];
  furnitureInventory: string[];
  savedLayouts: SavedShopLayout[];
  boxes: BoxState[];
  orders: OrderState[];
  customization: ShopCustomizationState;
  ownedCustomizationIds: string[];
  ownedToolIds?: string[];
  vehicleTier?: number;
  bank?: BankLoanState;
  vending?: VendingMachineState;
  musicTrackId?: MusicTrackId;
  stats: ShopStats;
  dailyObjectives: DailyObjectivesState;
  staff: StaffMember[];
  upgrades: StoreUpgradesState;
  licenses: BusinessLicenseId[];
  finance: FinanceLedgerState;
  customPrices?: Record<string, number>;
  activePromo?: PromoOfferState | null;
  dayMinutes?: number;
  weather?: WeatherType;
  weatherAutoCycle?: boolean;
  lightsOn?: boolean;
  lightsOffMinutes?: number;
  dailyShift?: DailyShiftStats;
  savedAtMs: number;
}

export interface DailyShiftStats {
  dayNumber: number;
  customersServed: number;
  itemsSold: number;
  grossSalesPaise: number;
  wholesaleSpendPaise: number;
  xpEarned: number;
}

export interface MallZoneDef {
  tier: number;
  name: string;
  subtitle: string;
  requiredLevel: number;
  costPaise: number;
  description: string;
}

export interface StorageRoomDef {
  tier: number;
  name: string;
  subtitle: string;
  requiredLevel: number;
  costPaise: number;
  description: string;
}

export interface UpperFloorDef {
  tier: number;
  name: string;
  subtitle: string;
  requiredLevel: number;
  costPaise: number;
  description: string;
}

export interface ElectricityBreakdown {
  fridgeCount: number;
  fridgeCostPaise: number;
  lightingHvacPaise: number;
  totalPaise: number;
}

export interface EndOfDaySummaryData {
  dayNumber: number;
  customersServed: number;
  itemsSold: number;
  grossSalesPaise: number;
  wholesaleSpendPaise: number;
  rentAndUtilitiesPaise: number;
  electricityPaise: number;
  electricityDetails: ElectricityBreakdown;
  staffWagesPaise: number;
  netProfitPaise: number;
  xpEarned: number;
}

export type StaffRoleLabel = 'No Role' | 'Cashier' | 'Stocker' | 'Manager';

export interface RemotePlayerState {
  id: string;
  name: string;
  isOwner: boolean;
  roleLabel: StaffRoleLabel;
  x: number;
  y: number;
  z: number;
  yaw: number;
  heldProductId: string | null;
  color: string;
}

export interface MultiplayerRoomState {
  roomCode: string;
  isConnected: boolean;
  isHost: boolean;
  localPlayerId: string;
  localPlayerName: string;
  players: RemotePlayerState[];
  statusMessage: string | null;
}

export type ActiveOverlay =
  | 'none'
  | 'management_pc'
  | 'checkout'
  | 'end_of_day'
  | 'promo_board'
  | 'settings'
  | 'multiplayer'
  | 'pause';

export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

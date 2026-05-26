const DEFAULT_CONFIG = {
  fastPileNum: 3,
  tricklePileNum: 2,
  waitingAreaSize: 6,
  chargingQueueLen: 2,
  fastPower: 30,
  tricklePower: 10,
  servicePrice: 0.8,
  initialTime: "2026-05-26T08:00",
};

const STORAGE_KEY = "se-homework3-charging-station";

const MODE = {
  FAST: "FAST",
  TRICKLE: "TRICKLE",
  ANY: "ANY",
};

const REQUEST_STATUS = {
  WAITING_AREA: "WAITING_AREA",
  PILE_QUEUE: "PILE_QUEUE",
  CHARGING: "CHARGING",
  FINISHED: "FINISHED",
  CANCELLED: "CANCELLED",
  INTERRUPTED: "INTERRUPTED",
};

const PILE_STATUS = {
  RUNNING: "RUNNING",
  STOPPED: "STOPPED",
  FAULT: "FAULT",
};

// 领域类：命名和职责尽量对齐作业 2 的 UML 类图。
class User {
  constructor(id, name, phone) {
    this.userId = id;
    this.id = id;
    this.name = name;
    this.phone = phone;
  }

  static from(data) {
    return Object.assign(new User(data.id || data.userId, data.name, data.phone), data);
  }
}

class ElectricVehicle {
  constructor(id, userId, plateNo, batteryCapacity) {
    this.vehicleId = id;
    this.id = id;
    this.userId = userId;
    this.plateNo = plateNo;
    this.batteryCapacity = batteryCapacity;
  }

  static from(data) {
    return Object.assign(new ElectricVehicle(data.id || data.vehicleId, data.userId, data.plateNo, data.batteryCapacity), data);
  }
}

class QueueNumber {
  constructor(mode, sequence) {
    this.type = mode;
    this.sequence = sequence;
    this.number = mode === MODE.FAST ? `F${sequence}` : mode === MODE.TRICKLE ? `T${sequence}` : `B${sequence}`;
    this.status = "VALID";
  }

  invalidate() {
    this.status = "INVALID";
  }

  toString() {
    return this.number;
  }
}

class ChargingRequest {
  constructor({ id, userId, vehicleId, mode, requestedAmount, queueNumber, createdAt }) {
    this.requestId = id;
    this.id = id;
    this.userId = userId;
    this.vehicleId = vehicleId;
    this.mode = mode;
    this.requestedAmount = requestedAmount;
    this.status = REQUEST_STATUS.WAITING_AREA;
    this.queueNumber = queueNumber;
    this.createdAt = createdAt;
    this.assignedPileId = null;
    this.currentServiceId = null;
  }

  static from(data) {
    return Object.assign(
      new ChargingRequest({
        id: data.id || data.requestId,
        userId: data.userId,
        vehicleId: data.vehicleId,
        mode: data.mode,
        requestedAmount: data.requestedAmount,
        queueNumber: data.queueNumber,
        createdAt: data.createdAt,
      }),
      data,
    );
  }

  changeMode(newMode, queueNumber) {
    this.mode = newMode;
    this.queueNumber = queueNumber;
    this.status = REQUEST_STATUS.WAITING_AREA;
    this.assignedPileId = null;
    this.currentServiceId = null;
  }

  changeAmount(newAmount) {
    this.requestedAmount = newAmount;
  }

  assignToPile(pileId) {
    this.assignedPileId = pileId;
    this.status = REQUEST_STATUS.PILE_QUEUE;
    this.currentServiceId = null;
  }

  startCharging(serviceId) {
    this.status = REQUEST_STATUS.CHARGING;
    this.currentServiceId = serviceId;
  }

  finish(status) {
    this.status = status;
    this.currentServiceId = null;
  }

  cancel() {
    this.status = REQUEST_STATUS.CANCELLED;
    this.assignedPileId = null;
    this.currentServiceId = null;
  }
}

class ChargingPile {
  constructor(id, type, power) {
    this.pileId = id;
    this.id = id;
    this.type = type;
    this.power = power;
    this.status = PILE_STATUS.RUNNING;
    this.queue = [];
    this.totalTimes = 0;
    this.totalDuration = 0;
    this.totalAmount = 0;
  }

  static from(data) {
    const pile = data.type === MODE.FAST ? new FastChargingPile(data.id || data.pileId, data.power) : new TrickleChargingPile(data.id || data.pileId, data.power);
    return Object.assign(pile, data);
  }

  start() {
    this.status = PILE_STATUS.RUNNING;
  }

  stop() {
    this.status = PILE_STATUS.STOPPED;
  }

  markFault() {
    this.status = PILE_STATUS.FAULT;
  }

  recover() {
    this.status = PILE_STATUS.RUNNING;
  }

  enqueue(requestId) {
    this.queue.push(requestId);
  }

  removeRequest(requestId) {
    const index = this.queue.indexOf(requestId);
    if (index >= 0) this.queue.splice(index, 1);
  }

  addStatistics(duration, amount) {
    this.totalTimes += 1;
    this.totalDuration += duration;
    this.totalAmount += amount;
  }
}

class FastChargingPile extends ChargingPile {
  constructor(id, power) {
    super(id, MODE.FAST, power);
  }
}

class TrickleChargingPile extends ChargingPile {
  constructor(id, power) {
    super(id, MODE.TRICKLE, power);
  }
}

class ChargingService {
  constructor(id, request, pileId, startAt) {
    this.serviceId = id;
    this.id = id;
    this.requestId = request.id;
    this.userId = request.userId;
    this.pileId = pileId;
    this.startAt = startAt;
    this.endAt = null;
    this.actualAmount = 0;
    this.duration = 0;
    this.status = "CHARGING";
  }

  static from(data) {
    return Object.assign(Object.create(ChargingService.prototype), data);
  }

  finish(endAt, actualAmount, duration, status) {
    this.endAt = endAt;
    this.actualAmount = actualAmount;
    this.duration = duration;
    this.status = status;
  }
}

class ChargingBill {
  constructor({ id, createdAt, request, service, pileId, chargingAmount, duration, chargingFee, serviceFee, reason }) {
    this.billId = id;
    this.id = id;
    this.createdAt = createdAt;
    this.userId = request.userId;
    this.vehicleId = request.vehicleId;
    this.requestId = request.id;
    this.serviceId = service.id;
    this.pileId = pileId;
    this.chargingAmount = chargingAmount;
    this.duration = duration;
    this.startAt = service.startAt;
    this.endAt = service.endAt;
    this.chargingFee = chargingFee;
    this.serviceFee = serviceFee;
    this.totalFee = chargingFee + serviceFee;
    this.reason = reason;
  }

  static from(data) {
    return Object.assign(Object.create(ChargingBill.prototype), data);
  }
}

class DispatchRecord {
  constructor(id, time, strategy, request, pileId, note) {
    this.recordId = id;
    this.id = id;
    this.time = time;
    this.strategy = strategy;
    this.requestId = request?.id;
    this.queueNumber = request?.queueNumber || "--";
    this.pileId = pileId;
    this.note = note;
  }

  static from(data) {
    return Object.assign(Object.create(DispatchRecord.prototype), data);
  }
}

class FaultRecord {
  constructor(id, pileId, strategy, faultTime) {
    this.faultId = id;
    this.id = id;
    this.pileId = pileId;
    this.strategy = strategy;
    this.faultTime = faultTime;
    this.recoverTime = null;
    this.status = "OPEN";
  }

  static from(data) {
    return Object.assign(Object.create(FaultRecord.prototype), data);
  }

  recover(time) {
    this.status = "RECOVERED";
    this.recoverTime = time;
  }
}

class OperationRecord {
  constructor(type, pileId, time) {
    this.operationType = type;
    this.type = type;
    this.pileId = pileId;
    this.time = time;
  }

  static from(data) {
    return Object.assign(Object.create(OperationRecord.prototype), data);
  }
}

class EventLogEntry {
  constructor(time, message) {
    this.time = time;
    this.message = message;
  }

  static from(data) {
    return Object.assign(new EventLogEntry(data.time, data.message), data);
  }
}

class PricingRule {
  constructor(servicePrice) {
    this.servicePrice = servicePrice;
    this.peakPrice = 1.0;
    this.flatPrice = 0.7;
    this.valleyPrice = 0.4;
  }

  unitPriceAt(date) {
    const hour = date.getHours() + date.getMinutes() / 60;
    if ((hour >= 10 && hour < 15) || (hour >= 18 && hour < 21)) return this.peakPrice;
    if ((hour >= 7 && hour < 10) || (hour >= 15 && hour < 18) || (hour >= 21 && hour < 23)) return this.flatPrice;
    return this.valleyPrice;
  }

  calcServiceFee(amount) {
    return amount * this.servicePrice;
  }
}

let state = loadState() || createState(DEFAULT_CONFIG);

function createState(configInput) {
  const config = normalizeConfig(configInput);
  const piles = [];
  for (let i = 1; i <= config.fastPileNum; i += 1) {
    piles.push(createPile(`F${i}`, MODE.FAST, config.fastPower));
  }
  for (let i = 1; i <= config.tricklePileNum; i += 1) {
    piles.push(createPile(`T${i}`, MODE.TRICKLE, config.tricklePower));
  }
  return {
    config,
    counters: {
      user: 0,
      vehicle: 0,
      request: 0,
      service: 0,
      bill: 0,
      dispatch: 0,
      fault: 0,
      queueFast: 0,
      queueTrickle: 0,
      queueBatch: 0,
    },
    users: [],
    vehicles: [],
    requests: [],
    services: [],
    bills: [],
    piles,
    waiting: {
      [MODE.FAST]: [],
      [MODE.TRICKLE]: [],
      [MODE.ANY]: [],
    },
    dispatchRecords: [],
    faultRecords: [],
    operationRecords: [],
    logs: [],
    activeUserId: null,
    callingPaused: false,
  };
}

function createPile(id, type, power) {
  return type === MODE.FAST ? new FastChargingPile(id, power) : new TrickleChargingPile(id, power);
}

function normalizeConfig(input) {
  const merged = { ...DEFAULT_CONFIG, ...input };
  return {
    fastPileNum: clampInt(merged.fastPileNum, 1, 8),
    tricklePileNum: clampInt(merged.tricklePileNum, 1, 8),
    waitingAreaSize: clampInt(merged.waitingAreaSize, 1, 50),
    chargingQueueLen: clampInt(merged.chargingQueueLen, 1, 8),
    fastPower: clampNumber(merged.fastPower, 1, 200),
    tricklePower: clampNumber(merged.tricklePower, 1, 200),
    servicePrice: clampNumber(merged.servicePrice, 0, 20),
    initialTime: merged.initialTime || DEFAULT_CONFIG.initialTime,
    clock: merged.clock || merged.initialTime || DEFAULT_CONFIG.initialTime,
  };
}

function clampInt(value, min, max) {
  const parsed = Number.parseInt(value, 10);
  if (Number.isNaN(parsed)) return min;
  return Math.min(Math.max(parsed, min), max);
}

function clampNumber(value, min, max) {
  const parsed = Number.parseFloat(value);
  if (Number.isNaN(parsed)) return min;
  return Math.min(Math.max(parsed, min), max);
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? repairState(JSON.parse(raw)) : null;
  } catch (error) {
    return null;
  }
}

function repairState(loaded) {
  if (!loaded || !loaded.config || !Array.isArray(loaded.piles)) return null;
  loaded.config = normalizeConfig(loaded.config);
  loaded.counters = { ...createState(DEFAULT_CONFIG).counters, ...(loaded.counters || {}) };
  loaded.waiting = {
    [MODE.FAST]: loaded.waiting?.[MODE.FAST] || [],
    [MODE.TRICKLE]: loaded.waiting?.[MODE.TRICKLE] || [],
    [MODE.ANY]: loaded.waiting?.[MODE.ANY] || [],
  };
  loaded.users = (loaded.users || []).map(User.from);
  loaded.vehicles = (loaded.vehicles || []).map(ElectricVehicle.from);
  loaded.requests = (loaded.requests || []).map(ChargingRequest.from);
  loaded.services = (loaded.services || []).map(ChargingService.from);
  loaded.bills = (loaded.bills || []).map(ChargingBill.from);
  loaded.piles = (loaded.piles || []).map(ChargingPile.from);
  loaded.dispatchRecords = (loaded.dispatchRecords || []).map(DispatchRecord.from);
  loaded.faultRecords = (loaded.faultRecords || []).map(FaultRecord.from);
  loaded.operationRecords = (loaded.operationRecords || []).map(OperationRecord.from);
  loaded.logs = (loaded.logs || []).map(EventLogEntry.from);
  loaded.callingPaused = Boolean(loaded.callingPaused);
  loaded.activeUserId = loaded.activeUserId || loaded.users[0]?.id || null;
  return loaded;
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (error) {
    console.warn("无法写入 localStorage", error);
  }
}

function nextId(prefix, key) {
  state.counters[key] += 1;
  return `${prefix}${String(state.counters[key]).padStart(3, "0")}`;
}

function nowDate() {
  return new Date(state.config.clock);
}

function setClock(date) {
  state.config.clock = toLocalInputValue(date);
}

function formatDateTime(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "--";
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  const hh = String(date.getHours()).padStart(2, "0");
  const mi = String(date.getMinutes()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd} ${hh}:${mi}`;
}

function toLocalInputValue(date) {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  const hh = String(date.getHours()).padStart(2, "0");
  const mi = String(date.getMinutes()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}T${hh}:${mi}`;
}

function addMinutes(date, minutes) {
  return new Date(date.getTime() + minutes * 60 * 1000);
}

function hoursBetween(start, end) {
  return Math.max(0, (new Date(end).getTime() - new Date(start).getTime()) / 3_600_000);
}

function formatHours(hours) {
  if (!Number.isFinite(hours)) return "0.00h";
  return `${hours.toFixed(2)}h`;
}

function money(value) {
  return `¥${Number(value || 0).toFixed(2)}`;
}

function modeLabel(mode) {
  if (mode === MODE.FAST) return "快充";
  if (mode === MODE.TRICKLE) return "慢充";
  return "批量";
}

function statusLabel(status) {
  return {
    [REQUEST_STATUS.WAITING_AREA]: "等候区排队",
    [REQUEST_STATUS.PILE_QUEUE]: "充电区排队",
    [REQUEST_STATUS.CHARGING]: "正在充电",
    [REQUEST_STATUS.FINISHED]: "已完成",
    [REQUEST_STATUS.CANCELLED]: "已取消",
    [REQUEST_STATUS.INTERRUPTED]: "已中断",
    [PILE_STATUS.RUNNING]: "正常运行",
    [PILE_STATUS.STOPPED]: "已关闭",
    [PILE_STATUS.FAULT]: "故障",
  }[status] || status;
}

function badgeClass(status) {
  if (status === REQUEST_STATUS.CHARGING || status === PILE_STATUS.RUNNING) return "green";
  if (status === REQUEST_STATUS.WAITING_AREA || status === REQUEST_STATUS.PILE_QUEUE) return "blue";
  if (status === PILE_STATUS.STOPPED) return "amber";
  if (status === REQUEST_STATUS.CANCELLED || status === REQUEST_STATUS.INTERRUPTED || status === PILE_STATUS.FAULT) return "red";
  return "gray";
}

function queueNumberFor(mode) {
  if (mode === MODE.FAST) {
    state.counters.queueFast += 1;
    return new QueueNumber(mode, state.counters.queueFast).toString();
  }
  if (mode === MODE.TRICKLE) {
    state.counters.queueTrickle += 1;
    return new QueueNumber(mode, state.counters.queueTrickle).toString();
  }
  state.counters.queueBatch += 1;
  return new QueueNumber(mode, state.counters.queueBatch).toString();
}

function queueOrder(queueNumber) {
  const match = String(queueNumber || "").match(/(\d+)/);
  return match ? Number.parseInt(match[1], 10) : Number.MAX_SAFE_INTEGER;
}

function logEvent(message) {
  state.logs.unshift(new EventLogEntry(state.config.clock, message));
  state.logs = state.logs.slice(0, 120);
}

function recordDispatch(strategy, requestId, pileId, note) {
  const request = findRequest(requestId);
  state.dispatchRecords.unshift(new DispatchRecord(nextId("D", "dispatch"), state.config.clock, strategy, request, pileId, note));
  state.dispatchRecords = state.dispatchRecords.slice(0, 100);
}

function registerUser(name, plateNo, batteryCapacity) {
  const userName = String(name || "").trim() || `用户${state.counters.user + 1}`;
  const plate = String(plateNo || "").trim() || `TEST-${state.counters.vehicle + 1}`;
  const user = new User(nextId("U", "user"), userName, `1380000${String(state.counters.user).padStart(4, "0")}`);
  const vehicle = new ElectricVehicle(nextId("V", "vehicle"), user.id, plate, clampNumber(batteryCapacity, 1, 300));
  state.users.push(user);
  state.vehicles.push(vehicle);
  state.activeUserId = user.id;
  logEvent(`${user.name} 注册车辆 ${vehicle.plateNo}，电池容量 ${vehicle.batteryCapacity} 度。`);
  return user;
}

function submitChargingRequest(userId, mode, requestedAmount) {
  const user = findUser(userId);
  const vehicle = state.vehicles.find((item) => item.userId === userId);
  if (!user || !vehicle) return fail("请先注册并选择用户。");
  if (![MODE.FAST, MODE.TRICKLE].includes(mode)) return fail("充电模式不合法。");
  if (waitingAreaCount() >= state.config.waitingAreaSize) return fail(`等候区已满，容量 N=${state.config.waitingAreaSize}。`);
  const amount = clampNumber(requestedAmount, 1, vehicle.batteryCapacity);
  const request = new ChargingRequest({
    id: nextId("R", "request"),
    userId,
    vehicleId: vehicle.id,
    mode,
    requestedAmount: amount,
    queueNumber: queueNumberFor(mode),
    createdAt: state.config.clock,
  });
  state.requests.push(request);
  state.waiting[mode].push(request.id);
  logEvent(`${user.name} 提交${modeLabel(mode)}请求 ${request.queueNumber}，请求电量 ${amount} 度。`);
  dispatchWaiting();
  return ok(request);
}

function fail(message) {
  logEvent(`操作失败：${message}`);
  return { success: false, message };
}

function ok(data, message = "操作成功") {
  return { success: true, data, message };
}

function waitingAreaCount() {
  return state.waiting[MODE.FAST].length + state.waiting[MODE.TRICKLE].length + state.waiting[MODE.ANY].length;
}

function activeRequests() {
  return state.requests.filter((request) => ![REQUEST_STATUS.FINISHED, REQUEST_STATUS.CANCELLED, REQUEST_STATUS.INTERRUPTED].includes(request.status));
}

function findUser(id) {
  return state.users.find((user) => user.id === id);
}

function findVehicle(id) {
  return state.vehicles.find((vehicle) => vehicle.id === id);
}

function findRequest(id) {
  return state.requests.find((request) => request.id === id);
}

function findPile(id) {
  return state.piles.find((pile) => pile.id === id);
}

function findService(id) {
  return state.services.find((service) => service.id === id);
}

function latestUserRequest(userId, statuses = null) {
  return [...state.requests]
    .reverse()
    .find((request) => request.userId === userId && (!statuses || statuses.includes(request.status)));
}

function removeFromWaiting(requestId) {
  Object.values(state.waiting).forEach((queue) => {
    const index = queue.indexOf(requestId);
    if (index >= 0) queue.splice(index, 1);
  });
}

function removeFromPileQueues(requestId) {
  state.piles.forEach((pile) => {
    const index = pile.queue.indexOf(requestId);
    if (index >= 0) pile.queue.splice(index, 1);
  });
}

function eligiblePiles(mode, includeFull = false, includeAny = false) {
  return state.piles.filter((pile) => {
    const modeMatches = includeAny || mode === MODE.ANY || pile.type === mode;
    const hasSpace = includeFull || pile.queue.length < state.config.chargingQueueLen;
    return pile.status === PILE_STATUS.RUNNING && modeMatches && hasSpace;
  });
}

function queueWaitingTime(pile) {
  return pile.queue.reduce((sum, requestId) => {
    const request = findRequest(requestId);
    if (!request) return sum;
    if (request.status === REQUEST_STATUS.CHARGING && request.currentServiceId) {
      const service = findService(request.currentServiceId);
      const charged = service ? actualAmountForService(service, nowDate()) : 0;
      return sum + Math.max(0, request.requestedAmount - charged) / pile.power;
    }
    return sum + request.requestedAmount / pile.power;
  }, 0);
}

function selectBestPile(request, candidates = null) {
  const piles = candidates || eligiblePiles(request.mode);
  let best = null;
  let bestCost = Number.POSITIVE_INFINITY;
  piles.forEach((pile) => {
    if (pile.queue.length >= state.config.chargingQueueLen) return;
    const cost = queueWaitingTime(pile) + request.requestedAmount / pile.power;
    if (cost < bestCost || (cost === bestCost && pile.id.localeCompare(best?.id || "") < 0)) {
      best = pile;
      bestCost = cost;
    }
  });
  return best;
}

function dispatchWaiting() {
  if (state.callingPaused) return;
  let moved = true;
  while (moved) {
    moved = false;
    [MODE.FAST, MODE.TRICKLE].forEach((mode) => {
      const waitingQueue = state.waiting[mode];
      if (!waitingQueue.length) return;
      const request = findRequest(waitingQueue[0]);
      const targetPile = request ? selectBestPile(request) : null;
      if (!targetPile) return;
      waitingQueue.shift();
      assignToPile(request.id, targetPile, "普通调度", "等待时间 + 自身充电时间最短");
      moved = true;
    });
  }
}

function assignToPile(requestId, pile, strategy, note) {
  const request = findRequest(requestId);
  if (!request || !pile || pile.queue.length >= state.config.chargingQueueLen || pile.status !== PILE_STATUS.RUNNING) {
    return false;
  }
  removeFromWaiting(requestId);
  removeFromPileQueues(requestId);
  request.assignToPile(pile.id);
  pile.enqueue(requestId);
  recordDispatch(strategy, requestId, pile.id, note);
  logEvent(`${request.queueNumber} 调度至 ${pile.id}，策略：${strategy}。`);
  startHeadIfPossible(pile);
  return true;
}

function startHeadIfPossible(pile) {
  if (!pile || pile.status !== PILE_STATUS.RUNNING || !pile.queue.length) return;
  const request = findRequest(pile.queue[0]);
  if (!request || request.status !== REQUEST_STATUS.PILE_QUEUE) return;
  const service = new ChargingService(nextId("S", "service"), request, pile.id, state.config.clock);
  state.services.push(service);
  request.startCharging(service.id);
  logEvent(`${request.queueNumber} 在 ${pile.id} 开始充电。`);
}

function actualAmountForService(service, atDate) {
  const request = findRequest(service.requestId);
  const pile = findPile(service.pileId);
  if (!request || !pile) return 0;
  const hours = hoursBetween(service.startAt, atDate);
  return Math.min(request.requestedAmount, hours * pile.power);
}

function finishChargingRequest(request, finalStatus, reason, options = {}) {
  if (!request || request.status !== REQUEST_STATUS.CHARGING || !request.currentServiceId) {
    return fail("车辆不处于充电中。");
  }
  const service = findService(request.currentServiceId);
  const pile = findPile(service?.pileId);
  if (!service || !pile) return fail("充电服务或充电桩不存在。");

  const endDate = nowDate();
  const actualAmount = actualAmountForService(service, endDate);
  const duration = hoursBetween(service.startAt, endDate);
  service.finish(state.config.clock, actualAmount, duration, finalStatus === REQUEST_STATUS.FINISHED ? "FINISHED" : "INTERRUPTED");

  const fees = calculateFees(service.startAt, service.endAt, pile.power, actualAmount);
  const serviceFee = new PricingRule(state.config.servicePrice).calcServiceFee(actualAmount);
  const bill = new ChargingBill({
    id: nextId("BILL", "bill"),
    createdAt: state.config.clock,
    request,
    service,
    pileId: pile.id,
    chargingAmount: actualAmount,
    duration,
    chargingFee: fees.chargingFee,
    serviceFee,
    reason,
  });
  state.bills.push(bill);
  pile.addStatistics(duration, actualAmount);

  request.finish(finalStatus);
  pile.removeRequest(request.id);
  logEvent(`${request.queueNumber} 结束充电，实际 ${actualAmount.toFixed(2)} 度，生成详单 ${bill.id}。`);

  startHeadIfPossible(pile);
  if (!options.skipAftermath) {
    processPausedFaultQueues();
    dispatchWaiting();
  }
  return ok(bill);
}

function calculateFees(startAt, endAt, power, actualAmount) {
  const start = new Date(startAt);
  const end = new Date(endAt);
  const pricingRule = new PricingRule(state.config.servicePrice);
  if (actualAmount <= 0 || end <= start) {
    return { chargingFee: 0 };
  }
  let cursor = new Date(start);
  let produced = 0;
  let fee = 0;
  while (cursor < end) {
    const next = new Date(Math.min(end.getTime(), cursor.getTime() + 60 * 1000));
    const amount = power * hoursBetween(cursor, next);
    produced += amount;
    fee += amount * pricingRule.unitPriceAt(cursor);
    cursor = next;
  }
  const scale = produced > 0 ? actualAmount / produced : 1;
  return { chargingFee: fee * scale };
}

function priceAt(date) {
  return new PricingRule(state.config.servicePrice).unitPriceAt(date);
}

function advanceTime(minutes) {
  const total = clampInt(minutes, 1, 24 * 60);
  for (let i = 0; i < total; i += 1) {
    setClock(addMinutes(nowDate(), 1));
    finishDueServices();
  }
  logEvent(`系统时间推进 ${total} 分钟。`);
}

function finishDueServices() {
  const chargingRequests = state.requests.filter((request) => request.status === REQUEST_STATUS.CHARGING);
  chargingRequests.forEach((request) => {
    const service = findService(request.currentServiceId);
    if (!service) return;
    const amount = actualAmountForService(service, nowDate());
    if (amount >= request.requestedAmount - 0.0001) {
      finishChargingRequest(request, REQUEST_STATUS.FINISHED, "达到请求电量");
    }
  });
}

function changeActiveRequestMode(userId) {
  const request = latestUserRequest(userId, [REQUEST_STATUS.WAITING_AREA, REQUEST_STATUS.PILE_QUEUE, REQUEST_STATUS.CHARGING]);
  if (!request) return fail("当前用户没有可修改的请求。");
  if (request.status !== REQUEST_STATUS.WAITING_AREA) return fail("车辆已进入充电区，不能修改充电模式。");
  const oldMode = request.mode;
  const newMode = oldMode === MODE.FAST ? MODE.TRICKLE : MODE.FAST;
  removeFromWaiting(request.id);
  request.changeMode(newMode, queueNumberFor(newMode));
  state.waiting[newMode].push(request.id);
  logEvent(`${request.id} 从${modeLabel(oldMode)}改为${modeLabel(newMode)}，新排队号 ${request.queueNumber}。`);
  dispatchWaiting();
  return ok(request);
}

function changeActiveRequestAmount(userId, amount) {
  const request = latestUserRequest(userId, [REQUEST_STATUS.WAITING_AREA, REQUEST_STATUS.PILE_QUEUE, REQUEST_STATUS.CHARGING]);
  if (!request) return fail("当前用户没有可修改的请求。");
  if (request.status !== REQUEST_STATUS.WAITING_AREA) return fail("车辆已进入充电区，不能修改请求电量。");
  request.changeAmount(clampNumber(amount, 1, 500));
  logEvent(`${request.queueNumber} 修改请求电量为 ${request.requestedAmount} 度。`);
  dispatchWaiting();
  return ok(request);
}

function cancelActiveRequest(userId) {
  const request = latestUserRequest(userId, [REQUEST_STATUS.WAITING_AREA, REQUEST_STATUS.PILE_QUEUE, REQUEST_STATUS.CHARGING]);
  if (!request) return fail("当前用户没有可取消的请求。");
  if (request.status === REQUEST_STATUS.CHARGING) {
    const result = finishChargingRequest(request, REQUEST_STATUS.CANCELLED, "用户取消充电");
    request.cancel();
    logEvent(`${request.queueNumber} 已取消，若已产生电量则保留详单。`);
    return result;
  }
  removeFromWaiting(request.id);
  removeFromPileQueues(request.id);
  request.cancel();
  logEvent(`${request.queueNumber} 已取消并释放排队位置。`);
  dispatchWaiting();
  return ok(request);
}

function endActiveCharging(userId) {
  const request = latestUserRequest(userId, [REQUEST_STATUS.CHARGING]);
  if (!request) return fail("当前用户没有正在充电的车辆。");
  return finishChargingRequest(request, REQUEST_STATUS.FINISHED, "用户主动结束充电");
}

function startPile(pileId) {
  const pile = findPile(pileId);
  if (!pile) return fail("充电桩不存在。");
  pile.start();
  logOperation("启动充电桩", pileId);
  startHeadIfPossible(pile);
  processPausedFaultQueues();
  dispatchWaiting();
  return ok(pile);
}

function stopPile(pileId) {
  const pile = findPile(pileId);
  if (!pile) return fail("充电桩不存在。");
  if (pile.queue.length > 0) return fail("充电桩队列中仍有车辆，不能直接关闭。");
  pile.stop();
  logOperation("关闭充电桩", pileId);
  return ok(pile);
}

function logOperation(type, pileId) {
  state.operationRecords.unshift(new OperationRecord(type, pileId, state.config.clock));
  logEvent(`管理员${type} ${pileId}。`);
}

function reportPileFault(pileId, strategy) {
  const pile = findPile(pileId);
  if (!pile) return fail("充电桩不存在。");
  if (pile.status === PILE_STATUS.FAULT) return fail("该充电桩已处于故障状态。");
  pile.markFault();
  state.callingPaused = true;
  const fault = new FaultRecord(nextId("FAULT", "fault"), pileId, strategy, state.config.clock);
  state.faultRecords.unshift(fault);
  logEvent(`${pileId} 上报故障，暂停等候区叫号，策略：${strategyLabel(strategy)}。`);

  const headRequest = findRequest(pile.queue[0]);
  if (headRequest?.status === REQUEST_STATUS.CHARGING) {
    finishChargingRequest(headRequest, REQUEST_STATUS.INTERRUPTED, "充电桩故障中断", { skipAftermath: true });
  }

  if (strategy === "TIME_ORDER") {
    redistributeByTimeOrder(pile);
  } else {
    redistributePriority(pile);
  }
  processPausedFaultQueues();
  return ok(fault);
}

function strategyLabel(strategy) {
  return {
    PRIORITY: "故障优先级调度",
    TIME_ORDER: "故障时间顺序调度",
    RECOVERY: "故障恢复调度",
    SINGLE_BATCH: "单次批量最短调度",
    FULL_BATCH: "批量全局最短调度",
  }[strategy] || strategy;
}

function redistributePriority(faultPile) {
  const pending = [...faultPile.queue];
  faultPile.queue = [];
  pending.forEach((requestId) => {
    const request = findRequest(requestId);
    const target = request ? selectBestPile(request, eligiblePiles(faultPile.type)) : null;
    if (!target) {
      faultPile.queue.push(requestId);
      if (request) {
        request.assignToPile(faultPile.id);
      }
    } else {
      assignToPile(requestId, target, "故障优先级调度", `来自故障队列 ${faultPile.id}`);
    }
  });
}

function redistributeByTimeOrder(faultPile) {
  const pool = [...faultPile.queue];
  faultPile.queue = [];
  state.piles.forEach((pile) => {
    if (pile.type !== faultPile.type || pile.id === faultPile.id) return;
    const chargingHead = pile.queue.find((requestId) => findRequest(requestId)?.status === REQUEST_STATUS.CHARGING);
    const movable = pile.queue.filter((requestId) => requestId !== chargingHead);
    pile.queue = chargingHead ? [chargingHead] : [];
    pool.push(...movable);
  });
  pool
    .map(findRequest)
    .filter(Boolean)
    .sort((a, b) => queueOrder(a.queueNumber) - queueOrder(b.queueNumber))
    .forEach((request) => {
      const target = selectBestPile(request, eligiblePiles(faultPile.type));
      if (!target) {
        faultPile.queue.push(request.id);
        request.assignToPile(faultPile.id);
      } else {
        assignToPile(request.id, target, "故障时间顺序调度", `按排队号 ${request.queueNumber} 重排`);
      }
    });
}

function processPausedFaultQueues() {
  const openFaults = state.piles.filter((pile) => pile.status === PILE_STATUS.FAULT && pile.queue.length > 0);
  openFaults.forEach((faultPile) => redistributePriority(faultPile));
  const stillPending = state.piles.some((pile) => pile.status === PILE_STATUS.FAULT && pile.queue.length > 0);
  if (!stillPending && state.callingPaused) {
    state.callingPaused = false;
    logEvent("故障队列已处理完毕，恢复等候区叫号。");
    dispatchWaiting();
  }
}

function recoverPile(pileId) {
  const pile = findPile(pileId);
  if (!pile) return fail("充电桩不存在。");
  pile.recover();
  const fault = state.faultRecords.find((item) => item.pileId === pileId && item.status === "OPEN");
  if (fault) {
    fault.recover(state.config.clock);
  }
  logOperation("恢复充电桩", pileId);
  redistributeOnRecovery(pile.type);
  state.callingPaused = false;
  dispatchWaiting();
  return ok(pile);
}

function redistributeOnRecovery(type) {
  const pool = [];
  state.piles.forEach((pile) => {
    if (pile.type !== type || pile.status !== PILE_STATUS.RUNNING) return;
    const chargingHead = pile.queue.find((requestId) => findRequest(requestId)?.status === REQUEST_STATUS.CHARGING);
    const movable = pile.queue.filter((requestId) => requestId !== chargingHead);
    pile.queue = chargingHead ? [chargingHead] : [];
    pool.push(...movable);
  });
  pool
    .map(findRequest)
    .filter(Boolean)
    .sort((a, b) => queueOrder(a.queueNumber) - queueOrder(b.queueNumber))
    .forEach((request) => {
      const target = selectBestPile(request, eligiblePiles(type));
      if (target) assignToPile(request.id, target, "故障恢复调度", "恢复桩参与同类型队列重排");
    });
}

function getWaitingCount(request) {
  if (request.status === REQUEST_STATUS.WAITING_AREA) {
    const queue = state.waiting[request.mode] || [];
    const index = queue.indexOf(request.id);
    return index >= 0 ? index : 0;
  }
  if ([REQUEST_STATUS.PILE_QUEUE, REQUEST_STATUS.CHARGING].includes(request.status)) {
    const pile = findPile(request.assignedPileId);
    const index = pile ? pile.queue.indexOf(request.id) : -1;
    return index > 0 ? index : 0;
  }
  return 0;
}

function reportRows() {
  const rows = new Map();
  state.bills.forEach((bill) => {
    const day = bill.createdAt.slice(0, 10);
    const key = `${day}-${bill.pileId}`;
    if (!rows.has(key)) {
      rows.set(key, {
        day,
        pileId: bill.pileId,
        times: 0,
        duration: 0,
        amount: 0,
        chargingFee: 0,
        serviceFee: 0,
        totalFee: 0,
      });
    }
    const row = rows.get(key);
    row.times += 1;
    row.duration += bill.duration;
    row.amount += bill.chargingAmount;
    row.chargingFee += bill.chargingFee;
    row.serviceFee += bill.serviceFee;
    row.totalFee += bill.totalFee;
  });
  return [...rows.values()].sort((a, b) => `${b.day}${b.pileId}`.localeCompare(`${a.day}${a.pileId}`));
}

function runScenario(type) {
  const scenarioConfig = { ...DEFAULT_CONFIG, initialTime: "2026-05-26T08:00", clock: "2026-05-26T08:00" };
  state = createState(scenarioConfig);
  if (type === "normal") {
    seedUsersAndRequests([
      ["龚子晟", "京A-1001", 60, MODE.FAST, 30],
      ["刘海蕴", "京A-1002", 55, MODE.FAST, 20],
      ["邵淳瑞", "京A-1003", 70, MODE.TRICKLE, 25],
      ["闫泓宇", "京A-1004", 80, MODE.FAST, 45],
      ["郭源旭", "京A-1005", 65, MODE.TRICKLE, 35],
    ]);
    return "已生成 F/T 排队号，并按等待时间 + 自身充电时间最短调入 3 快 2 慢充电桩。";
  }
  if (type === "billing") {
    seedUsersAndRequests([
      ["龚子晟", "京A-2001", 60, MODE.FAST, 20],
      ["刘海蕴", "京A-2002", 55, MODE.TRICKLE, 10],
    ]);
    advanceTime(60);
    return "系统已推进 60 分钟，完成车辆自动结算，详单包含峰平谷充电费、服务费和总费用。";
  }
  if (type === "priorityFault") {
    seedFaultScene();
    advanceTime(10);
    reportPileFault("F1", "PRIORITY");
    return "F1 故障后暂停等候区叫号，故障队列车辆优先调入其它快充桩。";
  }
  if (type === "timeOrderFault") {
    seedFaultScene();
    advanceTime(10);
    reportPileFault("F1", "TIME_ORDER");
    return "F1 故障后合并其它快充桩未充电车辆，按 F 排队号重新调度。";
  }
  if (type === "recovery") {
    seedFaultScene();
    advanceTime(10);
    reportPileFault("F1", "PRIORITY");
    advanceTime(50);
    recoverPile("F1");
    return "F1 恢复后重新加入可用队列，同类型未充电车辆按排队号重排。";
  }
  if (type === "report") {
    seedUsersAndRequests([
      ["龚子晟", "京A-3001", 60, MODE.FAST, 20],
      ["刘海蕴", "京A-3002", 55, MODE.FAST, 25],
      ["邵淳瑞", "京A-3003", 70, MODE.TRICKLE, 10],
      ["闫泓宇", "京A-3004", 80, MODE.TRICKLE, 15],
    ]);
    advanceTime(120);
    return "已生成多条详单，并按日期、充电桩编号聚合运营报表。";
  }
  return "未知验收脚本。";
}

function seedUsersAndRequests(rows, pauseCalling = false) {
  const previousPaused = state.callingPaused;
  state.callingPaused = pauseCalling;
  rows.forEach(([name, plate, capacity, mode, amount]) => {
    const user = registerUser(name, plate, capacity);
    submitChargingRequest(user.id, mode, amount);
  });
  state.callingPaused = previousPaused;
  if (!pauseCalling) dispatchWaiting();
}

function seedFaultScene() {
  state.callingPaused = true;
  seedUsersAndRequests(
    [
      ["龚子晟", "京F-1001", 60, MODE.FAST, 50],
      ["刘海蕴", "京F-1002", 60, MODE.FAST, 30],
      ["邵淳瑞", "京F-1003", 60, MODE.FAST, 25],
      ["闫泓宇", "京F-1004", 60, MODE.FAST, 35],
      ["郭源旭", "京F-1005", 60, MODE.FAST, 20],
      ["验收用户", "京F-1006", 60, MODE.FAST, 40],
    ],
    true,
  );
  state.callingPaused = false;
  const requests = state.requests.filter((request) => request.mode === MODE.FAST);
  assignToPile(requests[0].id, findPile("F1"), "验收预置", "故障场景：F1 正在充电");
  assignToPile(requests[1].id, findPile("F1"), "验收预置", "故障场景：F1 故障队列");
  assignToPile(requests[2].id, findPile("F2"), "验收预置", "故障场景：其它同类型队列");
  assignToPile(requests[3].id, findPile("F2"), "验收预置", "故障场景：其它同类型队列");
  assignToPile(requests[4].id, findPile("F3"), "验收预置", "故障场景：其它同类型队列");
  state.waiting[MODE.FAST] = [requests[5].id];
}

function runSingleBatchDemo() {
  state = createState({ ...DEFAULT_CONFIG, waitingAreaSize: 12, chargingQueueLen: 2, clock: "2026-05-26T09:00" });
  seedUsersAndRequests(
    [
      ["批量用户1", "京S-001", 60, MODE.FAST, 45],
      ["批量用户2", "京S-002", 60, MODE.FAST, 15],
      ["批量用户3", "京S-003", 60, MODE.FAST, 30],
      ["批量用户4", "京S-004", 60, MODE.TRICKLE, 12],
      ["批量用户5", "京S-005", 60, MODE.TRICKLE, 28],
    ],
    true,
  );
  state.callingPaused = false;
  const assigned = singleBatchDispatch();
  return `已为 ${assigned} 辆车执行单次批量最短调度。`;
}

function singleBatchDispatch() {
  let count = 0;
  [MODE.FAST, MODE.TRICKLE].forEach((mode) => {
    const vacancies = eligiblePiles(mode).reduce((sum, pile) => sum + state.config.chargingQueueLen - pile.queue.length, 0);
    const candidateIds = state.waiting[mode].slice(0, Math.min(vacancies, 8));
    const requests = candidateIds.map(findRequest).filter(Boolean);
    const plan = minCompletionPlan(requests, eligiblePiles(mode), false);
    plan.forEach(({ request, pile }) => {
      if (assignToPile(request.id, pile, "单次批量最短调度", "同模式多车累计完成时长最短")) count += 1;
    });
  });
  return count;
}

function runFullBatchDemo() {
  state = createState({ ...DEFAULT_CONFIG, waitingAreaSize: 12, chargingQueueLen: 2, clock: "2026-05-26T09:00" });
  const rows = [
    ["全局用户1", "京B-001", 80, 18],
    ["全局用户2", "京B-002", 80, 26],
    ["全局用户3", "京B-003", 80, 35],
    ["全局用户4", "京B-004", 80, 12],
    ["全局用户5", "京B-005", 80, 40],
    ["全局用户6", "京B-006", 80, 22],
    ["全局用户7", "京B-007", 80, 16],
  ];
  rows.forEach(([name, plate, capacity, amount]) => {
    const user = registerUser(name, plate, capacity);
    const vehicle = state.vehicles.find((item) => item.userId === user.id);
    const request = new ChargingRequest({
      id: nextId("R", "request"),
      userId: user.id,
      vehicleId: vehicle.id,
      mode: MODE.ANY,
      requestedAmount: amount,
      queueNumber: queueNumberFor(MODE.ANY),
      createdAt: state.config.clock,
    });
    state.requests.push(request);
    state.waiting[MODE.ANY].push(request.id);
  });
  const plan = minCompletionPlan(state.waiting[MODE.ANY].map(findRequest).filter(Boolean), eligiblePiles(MODE.ANY, false, true), true);
  let count = 0;
  plan.forEach(({ request, pile }) => {
    if (assignToPile(request.id, pile, "批量全局最短调度", "忽略快慢充偏好和到达顺序")) count += 1;
  });
  state.waiting[MODE.ANY] = state.waiting[MODE.ANY].filter((requestId) => findRequest(requestId)?.status === REQUEST_STATUS.WAITING_AREA);
  return `已生成满批车辆并完成 ${count} 辆车的全局最短调度。`;
}

function minCompletionPlan(requests, piles, allowAnyPile) {
  if (!requests.length || !piles.length) return [];
  const limitedRequests = [...requests].slice(0, 8);
  const loads = new Map();
  const caps = new Map();
  piles.forEach((pile) => {
    loads.set(pile.id, queueWaitingTime(pile));
    caps.set(pile.id, state.config.chargingQueueLen - pile.queue.length);
  });
  let bestCost = Number.POSITIVE_INFINITY;
  let bestPlan = [];

  function search(index, cost, plan) {
    if (index >= limitedRequests.length) {
      if (cost < bestCost) {
        bestCost = cost;
        bestPlan = plan.map((item) => ({ ...item }));
      }
      return;
    }
    if (cost >= bestCost) return;
    const request = limitedRequests[index];
    piles.forEach((pile) => {
      if (!allowAnyPile && request.mode !== pile.type) return;
      if ((caps.get(pile.id) || 0) <= 0) return;
      const duration = request.requestedAmount / pile.power;
      const completion = (loads.get(pile.id) || 0) + duration;
      caps.set(pile.id, caps.get(pile.id) - 1);
      loads.set(pile.id, completion);
      plan.push({ request, pile });
      search(index + 1, cost + completion, plan);
      plan.pop();
      loads.set(pile.id, completion - duration);
      caps.set(pile.id, caps.get(pile.id) + 1);
    });
  }

  search(0, 0, []);
  return bestPlan;
}

function exportReportCsv() {
  const rows = reportRows();
  const header = ["时间", "充电桩编号", "累计充电次数", "累计充电时长", "累计充电量", "累计充电费用", "累计服务费用", "累计总费用"];
  const lines = [header, ...rows.map((row) => [row.day, row.pileId, row.times, row.duration.toFixed(2), row.amount.toFixed(2), row.chargingFee.toFixed(2), row.serviceFee.toFixed(2), row.totalFee.toFixed(2)])];
  const csv = lines.map((line) => line.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(",")).join("\n");
  const blob = new Blob([`\ufeff${csv}`], { type: "text/csv;charset=utf-8" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "charging-report.csv";
  link.click();
  URL.revokeObjectURL(link.href);
  logEvent("已导出运营报表 CSV。");
}

function render() {
  saveState();
  renderSummary();
  renderConfigForm();
  renderUsers();
  renderRequests();
  renderPiles();
  renderQueues();
  renderBills();
  renderReports();
  renderDispatchRecords();
  renderLogs();
  document.querySelector("#systemClock").textContent = formatDateTime(state.config.clock);
}

function renderSummary() {
  const charging = state.requests.filter((request) => request.status === REQUEST_STATUS.CHARGING).length;
  const totalRevenue = state.bills.reduce((sum, bill) => sum + bill.totalFee, 0);
  const metrics = [
    ["等候区车辆", waitingAreaCount()],
    ["充电区车辆", state.piles.reduce((sum, pile) => sum + pile.queue.length, 0)],
    ["正在充电", charging],
    ["已生成详单", state.bills.length],
    ["累计收入", money(totalRevenue)],
  ];
  document.querySelector("#summaryCards").innerHTML = metrics
    .map(([label, value]) => `<article class="metric"><span>${label}</span><strong>${value}</strong></article>`)
    .join("");
}

function renderConfigForm() {
  const fields = ["fastPileNum", "tricklePileNum", "waitingAreaSize", "chargingQueueLen", "fastPower", "tricklePower", "servicePrice"];
  fields.forEach((field) => {
    const input = document.querySelector(`#${field}`);
    if (input && document.activeElement !== input) input.value = state.config[field];
  });
  const initialTime = document.querySelector("#initialTime");
  if (initialTime && document.activeElement !== initialTime) initialTime.value = state.config.clock;
}

function renderUsers() {
  const select = document.querySelector("#activeUserSelect");
  select.innerHTML = state.users.length
    ? state.users.map((user) => `<option value="${user.id}" ${user.id === state.activeUserId ? "selected" : ""}>${user.id} · ${user.name}</option>`).join("")
    : `<option value="">暂无用户</option>`;
  const user = findUser(state.activeUserId);
  const vehicle = state.vehicles.find((item) => item.userId === state.activeUserId);
  const activeInfo = document.querySelector("#activeUserInfo");
  if (!user || !vehicle) {
    activeInfo.textContent = "请选择或注册一个用户。";
    return;
  }
  const latest = latestUserRequest(user.id);
  activeInfo.innerHTML = `
    <strong>${user.name}</strong><br>
    用户编号：${user.id}<br>
    车辆：${vehicle.plateNo}，电池容量 ${vehicle.batteryCapacity} 度<br>
    当前请求：${latest ? `${latest.queueNumber} · ${statusLabel(latest.status)}` : "暂无"}
  `;
}

function renderRequests() {
  const rows = state.requests
    .filter((request) => request.userId === state.activeUserId)
    .slice()
    .reverse()
    .map((request) => `
      <tr>
        <td>${request.id}</td>
        <td>${request.queueNumber}</td>
        <td>${modeLabel(request.mode)}</td>
        <td>${request.requestedAmount.toFixed(1)} 度</td>
        <td><span class="badge ${badgeClass(request.status)}">${statusLabel(request.status)}</span></td>
        <td>${getWaitingCount(request)}</td>
      </tr>
    `);
  setRows("#userRequestRows", rows, 6);
}

function renderPiles() {
  const rows = state.piles.map((pile) => `
    <tr>
      <td>${pile.id}</td>
      <td>${modeLabel(pile.type)} / ${pile.power} 度每小时</td>
      <td><span class="badge ${badgeClass(pile.status)}">${statusLabel(pile.status)}</span></td>
      <td>${pile.totalTimes}</td>
      <td>${formatHours(pile.totalDuration)}</td>
      <td>${pile.totalAmount.toFixed(2)} 度</td>
      <td class="nowrap">
        <button class="ghost-button" data-action="startPile" data-pile="${pile.id}">启动</button>
        <button class="ghost-button" data-action="stopPile" data-pile="${pile.id}">关闭</button>
      </td>
    </tr>
  `);
  setRows("#pileRows", rows, 7);
  const faultSelect = document.querySelector("#faultPileSelect");
  faultSelect.innerHTML = state.piles.map((pile) => `<option value="${pile.id}">${pile.id} · ${modeLabel(pile.type)} · ${statusLabel(pile.status)}</option>`).join("");
}

function renderQueues() {
  const waitingCard = `
    <article class="queue-card">
      <h3>等候区 <span>${waitingAreaCount()}/${state.config.waitingAreaSize}</span></h3>
      <div class="queue-list">
        ${[...state.waiting[MODE.FAST], ...state.waiting[MODE.TRICKLE], ...state.waiting[MODE.ANY]].map(renderQueueItem).join("") || `<span class="muted">暂无等候车辆</span>`}
      </div>
    </article>
  `;
  const pileCards = state.piles.map((pile) => `
    <article class="queue-card">
      <h3>${pile.id} <span>${pile.queue.length}/${state.config.chargingQueueLen}</span></h3>
      <div class="queue-list">
        ${pile.queue.map(renderQueueItem).join("") || `<span class="muted">暂无队列车辆</span>`}
      </div>
    </article>
  `);
  document.querySelector("#queueCards").innerHTML = [waitingCard, ...pileCards].join("");
}

function renderQueueItem(requestId) {
  const request = findRequest(requestId);
  if (!request) return "";
  const user = findUser(request.userId);
  const vehicle = findVehicle(request.vehicleId);
  const waitingMinutes = Math.max(0, Math.round((nowDate().getTime() - new Date(request.createdAt).getTime()) / 60_000));
  return `
    <div class="queue-item">
      <strong>${request.queueNumber} · ${user?.name || request.userId}</strong>
      <span>${vehicle?.plateNo || "--"}，${request.requestedAmount} 度，${statusLabel(request.status)}</span>
      <span class="muted">已等待 ${waitingMinutes} 分钟</span>
    </div>
  `;
}

function renderBills() {
  const rows = [...state.bills].reverse().map((bill) => {
    const user = findUser(bill.userId);
    return `
      <tr>
        <td>${bill.id}</td>
        <td>${user?.name || bill.userId}</td>
        <td>${bill.pileId}</td>
        <td>${bill.chargingAmount.toFixed(2)} 度</td>
        <td>${formatHours(bill.duration)}</td>
        <td>${money(bill.chargingFee)}</td>
        <td>${money(bill.serviceFee)}</td>
        <td>${money(bill.totalFee)}</td>
      </tr>
    `;
  });
  setRows("#billRows", rows, 8);
}

function renderReports() {
  const rows = reportRows().map((row) => `
    <tr>
      <td>${row.day}</td>
      <td>${row.pileId}</td>
      <td>${row.times}</td>
      <td>${formatHours(row.duration)}</td>
      <td>${row.amount.toFixed(2)} 度</td>
      <td>${money(row.chargingFee)}</td>
      <td>${money(row.serviceFee)}</td>
      <td>${money(row.totalFee)}</td>
    </tr>
  `);
  setRows("#reportRows", rows, 8);
}

function renderDispatchRecords() {
  const rows = state.dispatchRecords.map((record) => `
    <tr>
      <td>${formatDateTime(record.time)}</td>
      <td>${record.strategy}</td>
      <td>${record.queueNumber}</td>
      <td>${record.pileId}</td>
      <td>${record.note}</td>
    </tr>
  `);
  setRows("#dispatchRows", rows, 5);
}

function renderLogs() {
  const logList = document.querySelector("#eventLog");
  logList.innerHTML = state.logs.length
    ? state.logs.map((entry) => `<div class="log-entry"><time>${formatDateTime(entry.time)}</time><span>${entry.message}</span></div>`).join("")
    : `<div class="demo-note">暂无日志。</div>`;
}

function setRows(selector, rows, colspan) {
  const target = document.querySelector(selector);
  target.innerHTML = rows.length ? rows.join("") : `<tr><td colspan="${colspan}" class="empty-cell">暂无数据</td></tr>`;
}

function bindEvents() {
  document.querySelectorAll(".tab-button").forEach((button) => {
    button.addEventListener("click", () => {
      document.querySelectorAll(".tab-button").forEach((item) => item.classList.remove("active"));
      document.querySelectorAll(".tab-panel").forEach((item) => item.classList.remove("active"));
      button.classList.add("active");
      document.querySelector(`#tab-${button.dataset.tab}`).classList.add("active");
    });
  });

  document.querySelector("#configForm").addEventListener("submit", (event) => {
    event.preventDefault();
    state = createState({
      fastPileNum: valueOf("#fastPileNum"),
      tricklePileNum: valueOf("#tricklePileNum"),
      waitingAreaSize: valueOf("#waitingAreaSize"),
      chargingQueueLen: valueOf("#chargingQueueLen"),
      fastPower: valueOf("#fastPower"),
      tricklePower: valueOf("#tricklePower"),
      servicePrice: valueOf("#servicePrice"),
      initialTime: document.querySelector("#initialTime").value || DEFAULT_CONFIG.initialTime,
      clock: document.querySelector("#initialTime").value || DEFAULT_CONFIG.initialTime,
    });
    logEvent("已应用验收参数并重置站点。");
    render();
  });

  document.querySelector("#resetDefaultsBtn").addEventListener("click", () => {
    state = createState(DEFAULT_CONFIG);
    logEvent("已恢复默认验收配置。");
    render();
  });

  document.querySelector("#clearLogBtn").addEventListener("click", () => {
    state.logs = [];
    render();
  });

  document.querySelectorAll(".scenario-button").forEach((button) => {
    button.addEventListener("click", () => {
      const message = runScenario(button.dataset.scenario);
      document.querySelector("#scenarioResult").textContent = message;
      render();
    });
  });

  document.querySelector("#userForm").addEventListener("submit", (event) => {
    event.preventDefault();
    registerUser(valueOf("#userName"), valueOf("#plateNo"), valueOf("#batteryCapacity"));
    event.target.reset();
    document.querySelector("#batteryCapacity").value = 60;
    render();
  });

  document.querySelector("#activeUserSelect").addEventListener("change", (event) => {
    state.activeUserId = event.target.value;
    render();
  });

  document.querySelector("#requestForm").addEventListener("submit", (event) => {
    event.preventDefault();
    submitChargingRequest(state.activeUserId, valueOf("#chargingMode"), valueOf("#requestedAmount"));
    render();
  });

  document.querySelector("#toggleModeBtn").addEventListener("click", () => {
    changeActiveRequestMode(state.activeUserId);
    render();
  });

  document.querySelector("#changeAmountBtn").addEventListener("click", () => {
    changeActiveRequestAmount(state.activeUserId, valueOf("#requestedAmount"));
    render();
  });

  document.querySelector("#cancelRequestBtn").addEventListener("click", () => {
    cancelActiveRequest(state.activeUserId);
    render();
  });

  document.querySelector("#endChargingBtn").addEventListener("click", () => {
    endActiveCharging(state.activeUserId);
    render();
  });

  document.querySelector("#advance15Btn").addEventListener("click", () => {
    advanceTime(15);
    render();
  });

  document.querySelector("#advance60Btn").addEventListener("click", () => {
    advanceTime(60);
    render();
  });

  document.querySelector("#pileRows").addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    if (button.dataset.action === "startPile") startPile(button.dataset.pile);
    if (button.dataset.action === "stopPile") stopPile(button.dataset.pile);
    render();
  });

  document.querySelector("#faultForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const result = reportPileFault(valueOf("#faultPileSelect"), valueOf("#faultStrategy"));
    document.querySelector("#faultResult").textContent = result.success ? "故障已上报并触发调度。" : result.message;
    render();
  });

  document.querySelector("#recoverPileBtn").addEventListener("click", () => {
    const result = recoverPile(valueOf("#faultPileSelect"));
    document.querySelector("#faultResult").textContent = result.success ? "充电桩已恢复并触发恢复调度。" : result.message;
    render();
  });

  document.querySelector("#singleBatchBtn").addEventListener("click", () => {
    const message = runSingleBatchDemo();
    document.querySelector("#singleBatchResult").textContent = message;
    render();
  });

  document.querySelector("#fullBatchBtn").addEventListener("click", () => {
    const message = runFullBatchDemo();
    document.querySelector("#fullBatchResult").textContent = message;
    render();
  });

  document.querySelector("#exportReportBtn").addEventListener("click", () => {
    exportReportCsv();
    render();
  });
}

function valueOf(selector) {
  const element = document.querySelector(selector);
  return element?.value;
}

bindEvents();
if (!state.users.length) {
  logEvent("系统已启动，可从验收控制台选择一键脚本。");
}
render();

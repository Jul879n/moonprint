/** Estado y máquina de estados del simulador. Un solo trabajo a la vez, todo en memoria. */
import { randomUUID } from "node:crypto";
import { emitDropConnections, emitNotify } from "./bus";
import { totalFilamentMm } from "./filament";
import { getUpload } from "./gcode-store";
import type { HistoryJob, KlippyState, PrinterState, ScenarioName } from "./types";

const TICK_MS = 250;
const DEFAULT_TOTAL_DURATION = 120;
const AMBIENT_TEMP = 25;
const PRINT_BED_TARGET = 60;
const PRINT_HOTEND_TARGET = 200;

export class SimError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

function defaultPrinterState(): PrinterState {
  return {
    print_stats: { state: "standby", filename: "", print_duration: 0, total_duration: 0 },
    virtual_sdcard: { progress: 0 },
    display_status: { progress: 0, message: "" },
    heater_bed: { temperature: AMBIENT_TEMP, target: 0 },
    extruder: { temperature: AMBIENT_TEMP, target: 0 },
    toolhead: { homed_axes: "xyz" },
    idle_timeout: { state: "Idle" },
    webhooks: { state: "ready" },
  };
}

const printer: PrinterState = defaultPrinterState();
const history: HistoryJob[] = [];

let currentScenario: ScenarioName = "happy";
let klippyState: KlippyState = "ready";
let tickTimer: ReturnType<typeof setInterval> | null = null;
let lastTickAt = Date.now();
let halfwayTriggered = false;
let activeUploadFilaments: { grams: number; lengthMm?: number }[] = [];
let activeEntry: HistoryJob | null = null;

export function getPrinterState(): PrinterState {
  return printer;
}

export function getHistory(limit: number): HistoryJob[] {
  return history.slice(0, limit);
}

export function getScenario(): ScenarioName {
  return currentScenario;
}

export function getKlippyState(): KlippyState {
  return klippyState;
}

/** Cambia el escenario activo; si el anterior había apagado klippy, lo reconecta. */
export function setScenario(name: ScenarioName): void {
  if (klippyState === "shutdown") {
    emitNotify("notify_klippy_disconnected", []);
    setTimeout(() => {
      klippyState = "ready";
      emitNotify("notify_klippy_ready", []);
    }, 50);
  }
  currentScenario = name;
  halfwayTriggered = false;
}

function requireKlippyReady(): void {
  if (klippyState !== "ready") throw new SimError("Klippy no está listo", 503);
}

function approach(current: number, target: number, dtSec: number, rate: number): number {
  const goal = Math.max(target, AMBIENT_TEMP);
  const noise = (Math.random() - 0.5) * 0.4;
  return current + (goal - current) * Math.min(1, rate * dtSec) + noise;
}

function updateTemperatures(dtSec: number): void {
  printer.heater_bed.temperature = approach(
    printer.heater_bed.temperature,
    printer.heater_bed.target,
    dtSec,
    0.3,
  );
  printer.extruder.temperature = approach(
    printer.extruder.temperature,
    printer.extruder.target,
    dtSec,
    0.3,
  );
}

function finalizeJob(status: "completed" | "cancelled" | "error"): void {
  const entry = activeEntry;
  if (!entry) return;
  entry.status = status;
  entry.end_time = Math.floor(Date.now() / 1000);
  entry.print_duration = printer.print_stats.print_duration;
  entry.filament_used = totalFilamentMm(activeUploadFilaments);
  history.unshift(entry);
  activeEntry = null;
  stopTick();

  const emitFinished = (): void => {
    emitNotify("notify_history_changed", [{ action: "finished", job: entry }]);
    if (currentScenario === "duplicate_history") {
      emitNotify("notify_history_changed", [{ action: "finished", job: entry }]);
    }
  };
  if (currentScenario === "slow_finish") {
    setTimeout(emitFinished, 5000);
  } else {
    emitFinished();
  }
}

function handleHalfway(): void {
  switch (currentScenario) {
    case "pause_resume":
      printer.print_stats.state = "paused";
      break;
    case "cancel_midway":
      printer.print_stats.state = "cancelled";
      finalizeJob("cancelled");
      break;
    case "thermal_error":
      printer.extruder.temperature = 999;
      printer.extruder.target = 999;
      printer.print_stats.state = "error";
      finalizeJob("error");
      break;
    case "ws_drop":
      emitDropConnections();
      break;
    default:
      break;
  }
}

function tick(): void {
  const now = Date.now();
  const dtSec = (now - lastTickAt) / 1000;
  lastTickAt = now;
  updateTemperatures(dtSec);

  if (printer.print_stats.state === "printing") {
    const simSpeed = Number(process.env.SIM_SPEED ?? "60");
    printer.print_stats.print_duration += dtSec * simSpeed;
    const progress = Math.min(
      1,
      printer.print_stats.print_duration / printer.print_stats.total_duration,
    );
    printer.virtual_sdcard.progress = progress;
    printer.display_status.progress = progress;

    if (!halfwayTriggered && progress >= 0.5) {
      halfwayTriggered = true;
      handleHalfway();
    }

    if (printer.print_stats.state === "printing" && progress >= 1) {
      printer.print_stats.state = "complete";
      finalizeJob("completed");
    }
  }

  emitNotify("notify_status_update", [
    {
      print_stats: printer.print_stats,
      virtual_sdcard: printer.virtual_sdcard,
      display_status: printer.display_status,
      heater_bed: printer.heater_bed,
      extruder: printer.extruder,
    },
    now / 1000,
  ]);
}

function startTick(): void {
  stopTick();
  lastTickAt = Date.now();
  tickTimer = setInterval(tick, TICK_MS);
}

function stopTick(): void {
  if (tickTimer) clearInterval(tickTimer);
  tickTimer = null;
}

export function startPrint(filename: string): void {
  requireKlippyReady();
  if (printer.print_stats.state === "printing" || printer.print_stats.state === "paused") {
    throw new SimError("Ya hay un trabajo en curso", 409);
  }

  const upload = getUpload(filename);
  const totalDuration = upload?.metadata.estimated_time ?? DEFAULT_TOTAL_DURATION;
  activeUploadFilaments = upload?.parsed.filaments ?? [];
  halfwayTriggered = false;

  printer.print_stats = {
    state: "printing",
    filename,
    print_duration: 0,
    total_duration: totalDuration,
  };
  printer.virtual_sdcard.progress = 0;
  printer.display_status = { progress: 0, message: "" };
  printer.heater_bed.target = PRINT_BED_TARGET;
  printer.extruder.target = PRINT_HOTEND_TARGET;

  const entry: HistoryJob = {
    job_id: randomUUID(),
    filename,
    status: "in_progress",
    start_time: Math.floor(Date.now() / 1000),
    end_time: null,
    print_duration: 0,
    filament_used: 0,
    metadata: upload?.metadata ?? { thumbnails: [] },
  };
  activeEntry = entry;
  emitNotify("notify_history_changed", [{ action: "added", job: entry }]);

  startTick();

  if (currentScenario === "klippy_shutdown") {
    setTimeout(() => {
      klippyState = "shutdown";
      emitNotify("notify_klippy_shutdown", []);
    }, 50);
  }
}

export function pausePrint(): void {
  requireKlippyReady();
  if (printer.print_stats.state === "printing") printer.print_stats.state = "paused";
}

export function resumePrint(): void {
  requireKlippyReady();
  if (printer.print_stats.state === "paused") printer.print_stats.state = "printing";
}

export function cancelPrint(): void {
  requireKlippyReady();
  if (printer.print_stats.state === "printing" || printer.print_stats.state === "paused") {
    printer.print_stats.state = "cancelled";
    finalizeJob("cancelled");
  }
}

export function emergencyStop(): void {
  const wasActive = printer.print_stats.state === "printing" || printer.print_stats.state === "paused";
  printer.print_stats.state = "error";
  if (wasActive) finalizeJob("error");
}

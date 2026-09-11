/** Tipos compartidos del simulador. Ver ROADMAP.md — "Simulador de Moonraker". */
import type { ParsedGcode } from "@app3d/gcode";

export type PrintState = "standby" | "printing" | "paused" | "complete" | "cancelled" | "error";

export type ScenarioName =
  | "happy"
  | "pause_resume"
  | "cancel_midway"
  | "klippy_shutdown"
  | "thermal_error"
  | "ws_drop"
  | "duplicate_history"
  | "slow_finish"
  | "offline";

export type KlippyState = "ready" | "disconnected" | "shutdown";

export interface HistoryJobMetadata {
  estimated_time?: number;
  filament_weight_total?: number;
  layer_count?: number;
  thumbnails: { width: number; height: number; relative_path: string }[];
}

export interface HistoryJob {
  job_id: string;
  filename: string;
  status: "in_progress" | "completed" | "cancelled" | "error";
  start_time: number;
  end_time: number | null;
  print_duration: number;
  filament_used: number;
  metadata: HistoryJobMetadata;
}

export interface UploadedFile {
  filename: string;
  path: string;
  parsed: ParsedGcode;
  metadata: HistoryJobMetadata;
}

export interface PrinterState {
  print_stats: {
    state: PrintState;
    filename: string;
    print_duration: number;
    total_duration: number;
  };
  virtual_sdcard: { progress: number };
  display_status: { progress: number; message: string };
  heater_bed: { temperature: number; target: number };
  extruder: { temperature: number; target: number };
  toolhead: { homed_axes: string };
  idle_timeout: { state: string };
  webhooks: { state: string };
}

import type { QuizBank } from '../../core/types/content';

export type AntiCheatMode = 'off' | 'warn_threshold' | 'strict';

export interface AntiCheatSettings {
  antiCheatMode: AntiCheatMode;
  maxBlurWarnings: number;
  graceMs: number;
}

export const DEFAULT_ANTI_CHEAT_SETTINGS: AntiCheatSettings = {
  antiCheatMode: 'warn_threshold',
  maxBlurWarnings: 3,
  graceMs: 1500,
};

export interface AntiCheatIncident {
  timestampIso: string;
  time: string;
  reason: string;
  durationMs?: number;
  penalized: boolean;
}

export interface BlurReturnEvaluation {
  nextWarningCount: number;
  penalized: boolean;
  disqualify: boolean;
  reason?: string;
  incident: AntiCheatIncident;
}

export function resolveAntiCheatSettings(
  quizSettings?: Partial<QuizBank['settings']>
): AntiCheatSettings {
  const mode = quizSettings?.antiCheatMode;
  const antiCheatMode: AntiCheatMode =
    mode === 'off' || mode === 'warn_threshold' || mode === 'strict'
      ? mode
      : DEFAULT_ANTI_CHEAT_SETTINGS.antiCheatMode;
  const rawMax = quizSettings?.maxBlurWarnings;
  const maxBlurWarnings =
    typeof rawMax === 'number' && Number.isFinite(rawMax) && rawMax >= 1
      ? Math.floor(rawMax)
      : DEFAULT_ANTI_CHEAT_SETTINGS.maxBlurWarnings;

  return {
    antiCheatMode,
    maxBlurWarnings,
    graceMs: DEFAULT_ANTI_CHEAT_SETTINGS.graceMs,
  };
}

function makeIncident(
  nowMs: number,
  reason: string,
  penalized: boolean,
  durationMs?: number
): AntiCheatIncident {
  const dt = new Date(nowMs);
  return {
    timestampIso: dt.toISOString(),
    time: dt.toLocaleTimeString('cs-CZ'),
    reason,
    durationMs,
    penalized,
  };
}

export function evaluateBlurEpisodeReturn(params: {
  startedAtMs: number;
  endedAtMs: number;
  reason: string;
  currentWarnings: number;
  settings: AntiCheatSettings;
}): BlurReturnEvaluation {
  const durationMs = Math.max(0, params.endedAtMs - params.startedAtMs);
  const { settings, currentWarnings, reason } = params;

  if (settings.antiCheatMode === 'off') {
    return {
      nextWarningCount: currentWarnings,
      penalized: false,
      disqualify: false,
      incident: makeIncident(params.endedAtMs, reason, false, durationMs),
    };
  }

  if (durationMs < settings.graceMs) {
    return {
      nextWarningCount: currentWarnings,
      penalized: false,
      disqualify: false,
      incident: makeIncident(
        params.endedAtMs,
        `${reason} (krátkodobé ${durationMs} ms — v toleranci)`,
        false,
        durationMs
      ),
    };
  }

  const nextWarningCount = currentWarnings + 1;
  const disqualify =
    settings.antiCheatMode === 'strict'
      ? true
      : nextWarningCount > settings.maxBlurWarnings;

  return {
    nextWarningCount,
    penalized: true,
    disqualify,
    reason: disqualify ? reason : undefined,
    incident: makeIncident(params.endedAtMs, reason, true, durationMs),
  };
}

export function evaluateImmediateViolation(params: {
  nowMs: number;
  reason: string;
  currentWarnings: number;
  settings: AntiCheatSettings;
}): BlurReturnEvaluation {
  const { settings, currentWarnings, reason, nowMs } = params;
  if (settings.antiCheatMode === 'off') {
    return {
      nextWarningCount: currentWarnings,
      penalized: false,
      disqualify: false,
      incident: makeIncident(nowMs, reason, false),
    };
  }
  const nextWarningCount = currentWarnings + 1;
  const disqualify =
    settings.antiCheatMode === 'strict'
      ? true
      : nextWarningCount > settings.maxBlurWarnings;
  return {
    nextWarningCount,
    penalized: true,
    disqualify,
    reason: disqualify ? reason : undefined,
    incident: makeIncident(nowMs, reason, true),
  };
}

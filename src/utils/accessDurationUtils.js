export const ACCESS_DURATION_UNITS = [
  { value: "minutes", label: "Minutos", singular: "minuto", plural: "minutos" },
  { value: "hours", label: "Horas", singular: "hora", plural: "horas" },
  { value: "days", label: "Días", singular: "día", plural: "días" },
  { value: "months", label: "Meses", singular: "mes", plural: "meses" }
];

export const ACCESS_DURATION_PRESETS = [
  { key: "unlimited", label: "Sin límite (permanente)", value: null, unit: "days" },
  { key: "7d", label: "7 días", value: 7, unit: "days" },
  { key: "15d", label: "15 días", value: 15, unit: "days" },
  { key: "30d", label: "30 días", value: 30, unit: "days" },
  { key: "90d", label: "3 meses", value: 3, unit: "months" },
  { key: "180d", label: "6 meses", value: 6, unit: "months" }
];

export const normalizeAccessDurationValue = (raw) => {
  if (raw === null || raw === undefined || raw === "") return null;
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) return null;
  return Math.floor(num);
};

export const formatAccessDurationLabel = (durationValue, durationUnit = "days") => {
  const val = normalizeAccessDurationValue(durationValue);
  if (!val) return "Sin límite";
  const unitObj = ACCESS_DURATION_UNITS.find((u) => u.value === durationUnit) || ACCESS_DURATION_UNITS[2];
  return `${val} ${val === 1 ? unitObj.singular : unitObj.plural}`;
};

export const computeAccessExpiresAtMs = (grantedAt, durationValue, durationUnit = "days") => {
  const val = normalizeAccessDurationValue(durationValue);
  if (!val || !grantedAt) return null;
  const base = new Date(grantedAt);
  if (Number.isNaN(base.getTime())) return null;

  if (durationUnit === "minutes") {
    return base.getTime() + val * 60 * 1000;
  }
  if (durationUnit === "hours") {
    return base.getTime() + val * 60 * 60 * 1000;
  }
  if (durationUnit === "months") {
    const next = new Date(base.getTime());
    next.setMonth(next.getMonth() + val);
    return next.getTime();
  }
  return base.getTime() + val * 24 * 60 * 60 * 1000;
};

export const getAccessCountdownState = (expiresAt, nowMs = Date.now()) => {
  if (!expiresAt) {
    return {
      hasLimit: false,
      isExpired: false,
      remainingMs: null,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      formatted: "Acceso ilimitado"
    };
  }

  const targetMs = new Date(expiresAt).getTime();
  if (Number.isNaN(targetMs)) {
    return {
      hasLimit: false,
      isExpired: false,
      remainingMs: null,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      formatted: "Acceso ilimitado"
    };
  }

  const diff = targetMs - nowMs;
  if (diff <= 0) {
    return {
      hasLimit: true,
      isExpired: true,
      remainingMs: 0,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      formatted: "00m 00s"
    };
  }

  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const pad = (n) => String(n).padStart(2, "0");
  let formatted;
  if (days > 0) {
    formatted = `${days}d ${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s`;
  } else if (hours > 0) {
    formatted = `${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s`;
  } else {
    formatted = `${pad(minutes)}m ${pad(seconds)}s`;
  }

  return {
    hasLimit: true,
    isExpired: false,
    remainingMs: diff,
    days,
    hours,
    minutes,
    seconds,
    formatted
  };
};

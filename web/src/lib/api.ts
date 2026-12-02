// Client for the Space Cadet reentry API (FastAPI on Modal, api/main.py).
// The base URL comes from NEXT_PUBLIC_API_URL (set it in Vercel and in .env.local).

export const API_URL = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/+$/, "");

/** Modal can take a while to wake a cold container. */
const TIMEOUT_MS = 60_000;

export type ObjectType = "DEBRIS" | "ROCKET BODY" | "UNKNOWN" | "TBA";
export type RcsSize = "SMALL" | "MEDIUM" | "LARGE";

/** POST /predict body. The API forbids unknown fields; optional fields may be null. */
export type PredictInput = {
  perigee_km: number;
  apogee_km: number;
  inclination_deg: number;
  object_type: ObjectType;
  perigee_km_30d_ago: number | null;
  apogee_km_30d_ago: number | null;
  bstar: number | null;
  rcs_size: RcsSize | null;
  f107_adj_mean_81d: number | null;
  ap_mean_30d: number | null;
};

export type PhysicsBaseline = {
  status: "falling" | "not_falling" | "unknown";
  /** Days until perigee reaches 120 km at the current descent rate; null unless falling. */
  days_to_reentry: number | null;
  reenters_within_365d: 0 | 1 | null;
};

export type PredictResult = {
  probability_reenters_within_365d: number;
  horizon_days: number;
  baseline: { base_rate: number; physics: PhysicsBaseline };
  out_of_training_range: boolean;
  out_of_range_fields: string[];
  /** Inputs left out by the caller and filled with training medians/modes. */
  imputed_fields: string[];
  model: { name?: string | null; pipeline_version?: string | null };
};

export type Health = { status: string; model_loaded: boolean; pipeline_version?: string | null; detail?: string };

export type PipelineInfo = {
  pipeline_version?: string;
  model?: string;
  target?: string;
  horizon_days?: number;
  fit_on?: string;
  raw_input_fields?: string[];
  training_data?: Record<string, unknown>;
  [key: string]: unknown;
};

export type ApiErrorKind = "config" | "validation" | "unavailable" | "timeout" | "network" | "server";

export class ApiError extends Error {
  constructor(
    public kind: ApiErrorKind,
    message: string,
    /** field name -> message, for 422 responses */
    public fields: Record<string, string> = {},
    public status?: number,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  if (!API_URL) throw new ApiError("config", "The API address is not configured (NEXT_PUBLIC_API_URL).");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, { ...init, signal: controller.signal });
  } catch (err) {
    if ((err as Error).name === "AbortError") {
      throw new ApiError("timeout", "The API took too long to answer. It may be waking up; try again.");
    }
    throw new ApiError("network", "Could not reach the API. Check your connection, or the service may be down.");
  } finally {
    clearTimeout(timer);
  }

  if (res.ok) return (await res.json()) as T;

  if (res.status === 422) {
    const body = await res.json().catch(() => ({}));
    const fields: Record<string, string> = {};
    for (const d of (body?.detail ?? []) as { loc?: (string | number)[]; msg?: string }[]) {
      const loc = d.loc ?? [];
      const key = String(loc[loc.length - 1] ?? "request");
      fields[key === "body" ? "request" : key] = (d.msg ?? "Invalid value").replace(/^Value error, /, "");
    }
    throw new ApiError("validation", "Some inputs were rejected. Check the highlighted fields.", fields, 422);
  }
  if (res.status === 503) {
    throw new ApiError("unavailable", "The model is not available right now (the API returned 503).", {}, 503);
  }
  throw new ApiError("server", `The API returned an unexpected error (${res.status}).`, {}, res.status);
}

export const getHealth = () => request<Health>("/health");
export const getPipelineInfo = () => request<PipelineInfo>("/pipeline-info");
export const predict = (input: PredictInput) =>
  request<PredictResult>("/predict", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });

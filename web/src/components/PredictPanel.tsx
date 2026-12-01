"use client";

// The prediction tool: a form that calls the live API's /predict (api/main.py), with presets,
// loading, success and error states, and a health badge from /health.

import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Info, Loader2, Rocket, TriangleAlert } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Slider } from "@/components/ui/slider";
import {
  ApiError,
  getHealth,
  predict,
  type ObjectType,
  type PredictInput,
  type PredictResult,
  type RcsSize,
} from "@/lib/api";

type NumberKey = Exclude<keyof PredictInput, "object_type" | "rcs_size">;
/** "UNKNOWN" is only a form value; it is sent to the API as null. */
type Form = Record<NumberKey, string> & { object_type: ObjectType; rcs_size: RcsSize | "UNKNOWN" };

// Presets are fixed inputs 01-03 from scripts/fixed_inputs.json (the D4 local-vs-deployed check).
const PRESETS: { name: string; note: string; values: Form }[] = [
  {
    name: "Small debris, slow fall",
    note: "A small fragment near 410 km that lost about 15 km in the last 30 days.",
    values: { perigee_km: "410", apogee_km: "430", perigee_km_30d_ago: "425", apogee_km_30d_ago: "445", bstar: "0.0002",
      inclination_deg: "70", object_type: "DEBRIS", rcs_size: "SMALL", f107_adj_mean_81d: "150", ap_mean_30d: "10" },
  },
  {
    name: "Rocket body, fast fall",
    note: "A large spent stage near 260 km that is dropping quickly.",
    values: { perigee_km: "260", apogee_km: "280", perigee_km_30d_ago: "300", apogee_km_30d_ago: "322", bstar: "0.0008",
      inclination_deg: "51.6", object_type: "ROCKET BODY", rcs_size: "LARGE", f107_adj_mean_81d: "160", ap_mean_30d: "12" },
  },
  {
    name: "Stable high orbit",
    note: "A medium fragment near 590 km that has barely moved in 30 days.",
    values: { perigee_km: "590", apogee_km: "600", perigee_km_30d_ago: "590.1", apogee_km_30d_ago: "600.1", bstar: "0.00003",
      inclination_deg: "98", object_type: "DEBRIS", rcs_size: "MEDIUM", f107_adj_mean_81d: "100", ap_mean_30d: "7" },
  },
];

const NUMBER_FIELDS: { key: Exclude<NumberKey, "f107_adj_mean_81d">; label: string; unit: string; help: string; step: string; optional?: boolean }[] = [
  { key: "perigee_km", label: "Perigee now", unit: "km", help: "Lowest point of the orbit today.", step: "1" },
  { key: "apogee_km", label: "Apogee now", unit: "km", help: "Highest point of the orbit today.", step: "1" },
  { key: "perigee_km_30d_ago", label: "Perigee 30 days ago", unit: "km", help: "Used to work out how fast it is coming down.", step: "1", optional: true },
  { key: "apogee_km_30d_ago", label: "Apogee 30 days ago", unit: "km", help: "Shows whether the high point is dropping too.", step: "1", optional: true },
  { key: "inclination_deg", label: "Inclination", unit: "°", help: "Tilt of the orbit from the equator.", step: "0.1" },
  { key: "bstar", label: "BSTAR drag term", unit: "1/ER", help: "From the object's element set; higher means more drag.", step: "0.00001", optional: true },
  { key: "ap_mean_30d", label: "Geomagnetic Ap", unit: "30-day mean", help: "Higher during geomagnetic storms.", step: "1", optional: true },
];

/** Plain names for the API's field names, used in the result card. */
const FIELD_NAMES: Record<string, string> = {
  perigee_km: "perigee now",
  apogee_km: "apogee now",
  perigee_km_30d_ago: "perigee 30 days ago",
  apogee_km_30d_ago: "apogee 30 days ago",
  inclination_deg: "inclination",
  bstar: "BSTAR",
  object_type: "object type",
  rcs_size: "radar size",
  f107_adj_mean_81d: "solar flux",
  ap_mean_30d: "geomagnetic Ap",
};
const nameOf = (k: string) => FIELD_NAMES[k] ?? k;

const pct = (p: number) => `${(p * 100).toFixed(p < 0.01 || p > 0.99 ? 1 : 0)}%`;

export default function PredictPanel() {
  const [form, setForm] = useState<Form>(PRESETS[0].values);
  const [result, setResult] = useState<PredictResult | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(false);
  const [health, setHealth] = useState<{ state: "checking" | "ok" | "no-model" | "down"; detail?: string }>({ state: "checking" });

  useEffect(() => {
    getHealth()
      .then((h) => setHealth(h.model_loaded ? { state: "ok" } : { state: "no-model", detail: h.detail }))
      .catch(() => setHealth({ state: "down" }));
  }, []);

  const set = (key: keyof Form, value: string) => setForm((f) => ({ ...f, [key]: value }));
  const fieldError = (key: string) => (error?.kind === "validation" ? error.fields[key] : undefined);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setResult(null);
    // Blank boxes are sent as null: the API fills optional ones from training data and rejects missing required ones.
    const toNum = (v: string) => (v.trim() === "" || !Number.isFinite(Number(v)) ? null : Number(v));
    const body = {
      ...Object.fromEntries(NUMBER_FIELDS.map(({ key }) => [key, toNum(form[key])])),
      f107_adj_mean_81d: toNum(form.f107_adj_mean_81d),
      object_type: form.object_type,
      rcs_size: form.rcs_size === "UNKNOWN" ? null : form.rcs_size,
    } as PredictInput;
    try {
      setResult(await predict(body));
      setHealth({ state: "ok" });
    } catch (err) {
      setError(err instanceof ApiError ? err : new ApiError("server", "Something went wrong."));
      if (err instanceof ApiError && (err.kind === "network" || err.kind === "timeout")) setHealth({ state: "down" });
    } finally {
      setLoading(false);
    }
  }

  const solar = Number(form.f107_adj_mean_81d) || 150;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
      <form onSubmit={submit} noValidate className="panel space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-lg font-semibold text-amber">Describe a piece of junk</h3>
          <HealthBadge state={health.state} detail={health.detail} />
        </div>

        <div>
          <p className="mb-2 text-sm">Start from an example:</p>
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((p) => (
              <Button key={p.name} type="button" variant="outline" size="sm" title={p.note}
                onClick={() => { setForm(p.values); setResult(null); setError(null); }}>
                {p.name}
              </Button>
            ))}
          </div>
        </div>

        <FieldGroup className="grid gap-4 sm:grid-cols-2">
          <Field data-invalid={fieldError("object_type") ? true : undefined}>
            <FieldLabel htmlFor="object_type">Object type</FieldLabel>
            <Select value={form.object_type} onValueChange={(v) => set("object_type", v)}>
              <SelectTrigger id="object_type" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="DEBRIS">Debris fragment</SelectItem>
                <SelectItem value="ROCKET BODY">Rocket body</SelectItem>
                <SelectItem value="UNKNOWN">Unknown</SelectItem>
                <SelectItem value="TBA">Not yet identified (TBA)</SelectItem>
              </SelectContent>
            </Select>
            {fieldError("object_type") && <FieldError>{fieldError("object_type")}</FieldError>}
          </Field>
          <Field data-invalid={fieldError("rcs_size") ? true : undefined}>
            <FieldLabel htmlFor="rcs_size">Radar size <span className="font-normal opacity-80">(optional)</span></FieldLabel>
            <Select value={form.rcs_size} onValueChange={(v) => set("rcs_size", v)}>
              <SelectTrigger id="rcs_size" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="SMALL">Small (under 0.1 m²)</SelectItem>
                <SelectItem value="MEDIUM">Medium (0.1–1 m²)</SelectItem>
                <SelectItem value="LARGE">Large (over 1 m²)</SelectItem>
                <SelectItem value="UNKNOWN">Unknown (let the model fill it in)</SelectItem>
              </SelectContent>
            </Select>
            {fieldError("rcs_size") && <FieldError>{fieldError("rcs_size")}</FieldError>}
          </Field>

          {NUMBER_FIELDS.map(({ key, label, unit, help, step, optional }) => {
            const msg = fieldError(key);
            return (
              <Field key={key} data-invalid={msg ? true : undefined}>
                <FieldLabel htmlFor={key}>
                  {label} <span className="font-normal opacity-80">({unit}{optional ? ", optional" : ""})</span>
                </FieldLabel>
                <Input id={key} type="number" inputMode="decimal" step={step} value={form[key]}
                  placeholder={optional ? "Leave blank if unknown" : undefined}
                  aria-invalid={msg ? true : undefined} onChange={(e) => set(key, e.target.value)} />
                {msg ? <FieldError>{msg}</FieldError> : <FieldDescription>{help}</FieldDescription>}
              </Field>
            );
          })}

          <Field className="sm:col-span-2" data-invalid={fieldError("f107_adj_mean_81d") ? true : undefined}>
            <FieldLabel htmlFor="f107">
              Solar activity: F10.7 flux, 81-day mean <span className="font-normal opacity-80">({solar} sfu)</span>
            </FieldLabel>
            <Slider id="f107" min={40} max={250} step={1} value={[solar]}
              onValueChange={([v]) => set("f107_adj_mean_81d", String(v))} aria-label="Solar flux F10.7, 81-day mean" />
            <div className="flex justify-between text-xs"><span>Quiet Sun (40)</span><span>Very active Sun (250)</span></div>
            <FieldDescription>
              Higher solar activity heats the upper atmosphere and adds drag. Values the model did not see in training are flagged in the answer.
            </FieldDescription>
            {fieldError("f107_adj_mean_81d") && <FieldError>{fieldError("f107_adj_mean_81d")}</FieldError>}
          </Field>
        </FieldGroup>

        {/* Errors not tied to one field, e.g. "apogee_km must be >= perigee_km". */}
        {error?.kind === "validation" &&
          Object.entries(error.fields)
            .filter(([k]) => !NUMBER_FIELDS.some((f) => f.key === k) && !["f107_adj_mean_81d", "object_type", "rcs_size"].includes(k))
            .map(([k, m]) => (
              <p key={k} role="alert" className="text-sm text-[#ffb4a8]">{k === "request" ? m : `${nameOf(k)}: ${m}`}</p>
            ))}

        <Button type="submit" disabled={loading} className="w-full sm:w-auto">
          {loading ? <><Loader2 className="animate-spin" /> Asking the model…</> : <><Rocket /> Predict reentry</>}
        </Button>
      </form>

      <div aria-live="polite" className="space-y-4">
        {loading && <LoadingCard />}
        {!loading && error && <ErrorAlert error={error} />}
        {!loading && result && <ResultCard result={result} />}
        {!loading && !error && !result && (
          <div className="panel text-sm">
            <p>Pick an example or enter your own values, then press <strong>Predict reentry</strong>.</p>
            <p className="mt-2">The answer comes from the team&apos;s fitted model, running live on Modal.</p>
          </div>
        )}
      </div>
    </div>
  );
}

function HealthBadge({ state, detail }: { state: "checking" | "ok" | "no-model" | "down"; detail?: string }) {
  if (state === "checking") return <Badge variant="outline"><Loader2 className="animate-spin" /> Checking API</Badge>;
  if (state === "ok") return <Badge className="bg-[#1f6f4a] text-[#eef4ff]"><CheckCircle2 /> API online</Badge>;
  if (state === "no-model") return <Badge variant="destructive" title={detail}><TriangleAlert /> Model not loaded</Badge>;
  return <Badge variant="destructive"><AlertCircle /> API unreachable</Badge>;
}

function LoadingCard() {
  return (
    <Card className="panel-card" aria-busy="true">
      <CardHeader>
        <CardTitle>Asking the model…</CardTitle>
        <CardDescription className="text-[#c9d6ec]">The first request can take up to a minute while the server wakes up.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <Skeleton className="h-10 w-2/3 bg-white/15" />
        <Skeleton className="h-3 w-full bg-white/15" />
        <Skeleton className="h-16 w-full bg-white/15" />
      </CardContent>
    </Card>
  );
}

function ErrorAlert({ error }: { error: ApiError }) {
  const title = {
    validation: "Check your inputs",
    unavailable: "Model unavailable",
    timeout: "The API timed out",
    network: "Can't reach the API",
    config: "API not configured",
    server: "Something went wrong",
  }[error.kind];
  return (
    <Alert variant="destructive" className="panel-alert">
      <AlertCircle />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>{error.message}</AlertDescription>
    </Alert>
  );
}

function physicsText({ status, days_to_reentry: days, reenters_within_365d: within }: PredictResult["baseline"]["physics"]) {
  if (status === "falling" && days !== null) {
    return `Falling: about ${Math.round(days).toLocaleString()} days to reach 120 km at its current descent rate, so ${within === 1 ? "within" : "not within"} a year.`;
  }
  if (status === "not_falling") return "Not descending at its current rate, so the rule says it stays up.";
  return "No perigee from 30 days ago, so the rule cannot say.";
}

function ResultCard({ result }: { result: PredictResult }) {
  const p = result.probability_reenters_within_365d;
  const { base_rate, physics } = result.baseline;
  return (
    <Card className="panel-card">
      <CardHeader>
        <CardDescription className="text-[#c9d6ec]">Chance it reenters within {result.horizon_days} days</CardDescription>
        <CardTitle className="text-4xl text-amber">{pct(p)}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        <div className="h-2 w-full overflow-hidden rounded-full bg-white/15" aria-hidden="true">
          <div className="h-full origin-left rounded-full bg-amber" style={{ transform: `scaleX(${p})` }} />
        </div>
        <dl className="space-y-3">
          <div>
            <dt className="font-semibold">Base rate</dt>
            <dd>{pct(base_rate)} of training snapshots reentered within a year.</dd>
          </div>
          <div>
            <dt className="font-semibold">Physics baseline</dt>
            <dd>{physicsText(physics)}</dd>
          </div>
        </dl>
        {result.out_of_training_range && (
          <Alert className="panel-alert border-amber/60">
            <TriangleAlert className="text-amber" />
            <AlertTitle>Outside what the model has seen</AlertTitle>
            <AlertDescription>
              {result.out_of_range_fields.map(nameOf).join(", ")} {result.out_of_range_fields.length === 1 ? "is" : "are"} outside the training data&apos;s range, so treat this answer with care.
            </AlertDescription>
          </Alert>
        )}
        {result.imputed_fields.length > 0 && (
          <Alert className="panel-alert">
            <Info />
            <AlertTitle>Filled in from training data</AlertTitle>
            <AlertDescription>{result.imputed_fields.map(nameOf).join(", ")}.</AlertDescription>
          </Alert>
        )}
        <p className="text-xs opacity-80">
          Model {result.model.name ?? "unknown"}
          {result.model.pipeline_version ? `, pipeline ${result.model.pipeline_version}` : ""}
        </p>
      </CardContent>
    </Card>
  );
}

import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ChevronDown, Layers, Pencil, Settings2 } from "lucide-react";
import type { AppId } from "@/lib/api";
import type { Provider } from "@/types";
import type { IntentTarget, SmartIntentConfig } from "@/types/proxy";
import { Input } from "@/components/ui/input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { IntentSelect } from "./IntentSelect";
import { RoutingModelInput } from "./RoutingModelInput";

export function supportsSimpleRouting(cfg: SmartIntentConfig) {
  return (
    !cfg.orderedOnly &&
    !cfg.decisionPool &&
    !cfg.keepWarm &&
    !cfg.prompt &&
    !cfg.members?.length &&
    !Object.keys(cfg.groups ?? {}).length &&
    cfg.classifiers.length === 1 &&
    !cfg.classifiers[0].groupId &&
    cfg.categories.length === 2 &&
    cfg.categories.every(
      (c, i) =>
        c.tier === (i === 0 ? "easy" : "hard") &&
        c.targets.length === 1 &&
        !c.targets[0].groupId &&
        !c.targets[0].effort,
    )
  );
}

interface PickerProps {
  appType: AppId;
  providers: Provider[];
  disabled: boolean;
  value: IntentTarget;
  onChange: (next: IntentTarget) => void;
  label: string;
}
function TargetPicker({
  appType,
  providers,
  disabled,
  value,
  onChange,
  label,
}: PickerProps) {
  const { t } = useTranslation();
  const provider = providers.find((p) => p.id === value.providerId);
  const invalid = !provider || !value.model.trim();
  return (
    <details className="min-w-0">
      <summary
        aria-label={label}
        data-smart-invalid={invalid || undefined}
        className="flex min-h-9 cursor-pointer list-none items-center justify-between gap-2 rounded-control border border-border-strong bg-surface px-2.5 py-1.5 text-body focus-visible:outline-ring"
      >
        <span className="min-w-0 break-all">
          {[
            provider?.name || (value.providerId && t("smartIntent.missing")),
            value.model,
          ]
            .filter(Boolean)
            .join(" · ") || label}
        </span>
        <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-fg-2" />
      </summary>
      <div className="mt-2 grid min-w-0 gap-2">
        <label className="grid gap-1 text-caption text-fg-2">
          {t("smartIntent.provider")}
          <IntentSelect
            aria-label={t("smartIntent.provider")}
            value={value.providerId}
            disabled={disabled}
            onChange={(e) =>
              onChange({ ...value, providerId: e.target.value, model: "" })
            }
          >
            <option value="">{t("smartIntent.pickProvider")}</option>
            {!provider && value.providerId && (
              <option value={value.providerId}>
                {t("smartIntent.missing")}
              </option>
            )}
            {providers.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </IntentSelect>
        </label>
        <RoutingModelInput
          app={appType}
          provider={provider}
          disabled={disabled || !provider}
          label={t("smartIntent.model")}
          maxLength={256}
          value={value.model}
          onChange={(model) => onChange({ ...value, model: model.trim() })}
        />
      </div>
    </details>
  );
}

interface Props extends Pick<
  PickerProps,
  "appType" | "providers" | "disabled"
> {
  value: SmartIntentConfig;
  onChange: (next: SmartIntentConfig) => void;
  routingEnabled: boolean;
}
export function SimpleIntentRouting({
  value: cfg,
  onChange,
  appType,
  providers,
  disabled,
  routingEnabled,
}: Props) {
  const { t } = useTranslation();
  const [example, setExample] = useState("daily");
  const judge = cfg.classifiers[0],
    daily = cfg.categories[0].targets[0];
  const follows =
    cfg.followDaily === true &&
    (judge.protocol ?? "chat") === "chat" &&
    judge.providerId === daily.providerId &&
    judge.model === daily.model;
  const asJudge = (target: IntentTarget): IntentTarget => ({
    providerId: target.providerId,
    model: target.model,
    protocol: "chat",
  });
  const modelName = (target: IntentTarget) => {
    const name = providers.find((p) => p.id === target.providerId)?.name;
    return name && target.model
      ? name + " · " + target.model
      : t("smartIntent.noSelection");
  };
  const changeAnswer = (i: number, next: IntentTarget) => {
    const categories = cfg.categories.map((c, j) =>
      i === j ? { ...c, targets: [next] } : c,
    );
    onChange({
      ...cfg,
      categories,
      classifiers: i === 0 && follows ? [asJudge(next)] : cfg.classifiers,
    });
  };
  const fields = { appType, providers, disabled };
  const native = (judge.protocol ?? "chat") !== "chat";
  const invalidTimeout =
    !Number.isInteger(cfg.timeoutMs) ||
    cfg.timeoutMs < 200 ||
    cfg.timeoutMs > 8000;
  return (
    <div className="smart-simple space-y-4">
      <section aria-label={t("smartIntent.answers")} className="space-y-2">
        <h3 className="text-body font-semibold">{t("smartIntent.answers")}</h3>
        <div className="smart-answer-cards">
          {cfg.categories.map((c, i) => {
            const Icon = i === 0 ? Pencil : Layers;
            const name = t(
              i === 0 ? "smartIntent.daily" : "smartIntent.complex",
            );
            return (
              <section
                key={c.tier}
                aria-label={name}
                className="grid min-w-0 content-between gap-3 rounded-lg border border-border p-3"
              >
                <div className="flex items-start gap-2">
                  <Icon
                    aria-hidden="true"
                    className="mt-0.5 size-4 shrink-0 text-fg-2"
                  />
                  <div>
                    <h4 className="text-body font-medium">{name}</h4>
                    <p className="break-words text-caption text-fg-2">
                      {c.description}
                    </p>
                  </div>
                </div>
                <TargetPicker
                  {...fields}
                  value={c.targets[0]}
                  onChange={(v) => changeAnswer(i, v)}
                  label={t("smartIntent.pickAnswer")}
                />
              </section>
            );
          })}
        </div>
      </section>
      <section className="space-y-2 border-t border-border pt-3">
        <h3 className="text-body font-semibold">{t("smartIntent.judge")}</h3>
        <SegmentedControl
          aria-label={t("smartIntent.judge")}
          value={follows ? "follow" : "custom"}
          size="sm"
          className="h-auto min-h-7 max-w-full flex-wrap"
          items={[
            { value: "follow", label: t("smartIntent.useDaily"), disabled },
            { value: "custom", label: t("smartIntent.customJudge"), disabled },
          ]}
          onValueChange={(v) =>
            onChange({
              ...cfg,
              followDaily: v === "follow",
              classifiers: v === "follow" ? [asJudge(daily)] : cfg.classifiers,
            })
          }
        />
        {follows ? (
          <p className="break-all text-caption text-fg-2">{modelName(judge)}</p>
        ) : (
          <TargetPicker
            {...fields}
            value={judge}
            onChange={(v) =>
              onChange({ ...cfg, followDaily: false, classifiers: [v] })
            }
            label={t("smartIntent.pickJudge")}
          />
        )}
        <details className="pt-1">
          <summary className="flex cursor-pointer list-none items-center gap-2 text-caption font-medium">
            <Settings2 className="size-4" aria-hidden="true" />
            {t("smartIntent.judgeOptions")}
            <ChevronDown className="size-3" aria-hidden="true" />
          </summary>
          <div className="mt-2 grid gap-2">
            {!follows && (
              <label className="grid gap-1 text-caption">
                {t("smartIntent.protocol")}
                <IntentSelect
                  value={judge.protocol ?? "chat"}
                  onChange={(e) =>
                    onChange({
                      ...cfg,
                      classifiers: [
                        {
                          ...judge,
                          protocol: e.target.value as IntentTarget["protocol"],
                        },
                      ],
                    })
                  }
                >
                  <option value="chat">{t("smartIntent.chat")}</option>
                  <option value="openaiDecisions">OpenAI Decisions</option>
                  <option value="systemOne">System One</option>
                  <option value="googleDecisions">Google Decisions</option>
                </IntentSelect>
                <span className="text-fg-2">
                  {t("smartIntent.protocolHint")}
                </span>
              </label>
            )}
            {native && (
              <label className="grid gap-1 text-caption">
                {t("smartIntent.confidence")}
                <Input
                  className="w-28"
                  type="number"
                  min={0}
                  max={100}
                  value={cfg.minConfidence ?? 40}
                  data-smart-invalid={
                    (cfg.minConfidence ?? 40) < 0 ||
                    (cfg.minConfidence ?? 40) > 100 ||
                    !Number.isInteger(cfg.minConfidence ?? 40) ||
                    undefined
                  }
                  onChange={(e) =>
                    onChange({ ...cfg, minConfidence: Number(e.target.value) })
                  }
                />
              </label>
            )}
            <label className="grid gap-1 text-caption">
              {t("smartIntent.timeout")}
              <Input
                className="w-28"
                type="number"
                min={200}
                max={8000}
                data-smart-invalid={invalidTimeout || undefined}
                value={cfg.timeoutMs}
                onChange={(e) =>
                  onChange({ ...cfg, timeoutMs: Number(e.target.value) })
                }
              />
            </label>
          </div>
        </details>
      </section>
      <section className="space-y-2 border-t border-border pt-3">
        <label className="grid gap-1 text-body font-semibold">
          {t("smartIntent.preview")}
          <IntentSelect
            aria-label={t("smartIntent.preview")}
            value={example}
            onChange={(e) => setExample(e.target.value)}
          >
            {["daily", "complex", "noMatch", "timeout"].map((s) => (
              <option key={s} value={s}>
                {t("smartIntent.examples." + s)}
              </option>
            ))}
          </IntentSelect>
        </label>
        <div
          aria-live="polite"
          className="rounded-control bg-subtle p-2.5 text-caption"
        >
          {routingEnabled ? (
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1">
              <dt className="text-fg-2">{t("smartIntent.judge")}</dt>
              <dd className="break-all">{modelName(judge)}</dd>
              <dt className="text-fg-2">{t("smartIntent.answers")}</dt>
              <dd className="break-words">
                {example === "noMatch"
                  ? t("smartIntent.originalRoute")
                  : example === "timeout"
                    ? t("smartIntent.previousRoute")
                    : modelName(
                        cfg.categories[example === "daily" ? 0 : 1].targets[0],
                      )}
              </dd>
            </dl>
          ) : (
            t("smartIntent.masterOff")
          )}
        </div>
        <p className="text-caption text-fg-2">{t("smartIntent.previewNote")}</p>
      </section>
    </div>
  );
}

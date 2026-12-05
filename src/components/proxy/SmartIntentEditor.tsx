import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ArrowUp, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import type { IntentTarget, SmartIntentConfig } from "@/types/proxy";
import type { Provider } from "@/types";
import type { AppId } from "@/lib/api";
import { RoutingModelInput } from "./RoutingModelInput";
import { IntentSelect } from "./IntentSelect";
import {
  SimpleIntentRouting,
  supportsSimpleRouting,
} from "./SimpleIntentRouting";
import { HoverTip } from "@/components/ui/hover-tip";
import { cn } from "@/lib/utils";

const blank = (): IntentTarget => ({ providerId: "", model: "" });
const owns = (obj: object, key: string) =>
  Object.prototype.hasOwnProperty.call(obj, key);
const fieldCaption =
  "block min-w-0 space-y-1 text-caption font-medium text-fg-2";

type Props = {
  appType: AppId;
  providers: Provider[];
  value?: SmartIntentConfig;
  onChange: (next: SmartIntentConfig) => void;
  disabled: boolean;
  routingEnabled?: boolean;
};

export function SmartIntentEditor({
  appType,
  providers,
  value,
  onChange,
  disabled,
  routingEnabled = true,
}: Props) {
  const { t } = useTranslation();
  const [selected, select] = useState("");
  const [name, setName] = useState("");
  const [fullEditor, setFullEditor] = useState(false);
  const initial: SmartIntentConfig = {
    enabled: false,
    followDaily: true,
    classifiers: [blank()],
    categories: [
      { description: t("smartIntent.easy"), targets: [blank()], tier: "easy" },
      { description: t("smartIntent.hard"), targets: [blank()], tier: "hard" },
    ],
    prompt: "",
    timeoutMs: 1800,
    keepWarm: false,
  };
  const root = value ?? initial;
  const groups = root.groups ?? {};
  const id = selected && owns(groups, selected) ? selected : "";
  const cfg = id ? groups[id] : root;
  const canSimplify = supportsSimpleRouting(root);
  const simple = canSimplify && !fullEditor;
  const update = (patch: Partial<SmartIntentConfig>) =>
    id
      ? onChange({ ...root, groups: { ...groups, [id]: { ...cfg, ...patch } } })
      : onChange({
          ...root,
          ...patch,
          followDaily:
            patch.classifiers || patch.categories
              ? undefined
              : root.followDaily,
        });
  const groupName = name.trim();
  const canAdd =
    groupName.length > 0 &&
    !groupName.startsWith("$") &&
    !owns(Object.prototype, groupName) &&
    !owns(groups, groupName) &&
    new TextEncoder().encode(groupName).length <= 96 &&
    Object.keys(groups).length < 16;
  const inUse =
    !!id &&
    [root, ...Object.values(groups)].some((g) =>
      [
        ...(g.members ?? []),
        ...g.classifiers,
        ...g.categories.flatMap((c) => c.targets),
      ].some((t) => t.groupId === id),
    );
  const category = (
    i: number,
    patch: Partial<SmartIntentConfig["categories"][number]>,
  ) =>
    update({
      categories: cfg.categories.map((c, j) =>
        i === j ? { ...c, ...patch } : c,
      ),
    });
  const rows = (
    list: IntentTarget[],
    change: (next: IntentTarget[]) => void,
    classifier: boolean,
    optional = false,
  ) => (
    <div
      className="intent-member-list"
      data-actions={list.length > 1 ? "reorder" : optional ? "remove" : "none"}
    >
      <ol className="m-0 list-none p-0">
        {list.map((row, i) => {
          const selectedProvider = providers.find(
            (p) => p.id === row.providerId,
          );
          const optionLabel = t(
            classifier
              ? "smartIntent.protocol"
              : "providerForm.reasoningEffort",
          );
          const edit = (patch: Partial<IntentTarget>) =>
            change(list.map((r, j) => (i === j ? { ...r, ...patch } : r)));
          return (
            <li key={i} className="intent-member" data-group={!!row.groupId}>
              <span
                aria-hidden="true"
                className="intent-member-number text-caption text-fg-3"
              >
                {i + 1}
              </span>
              <label className={cn(fieldCaption, "intent-member-provider")}>
                <span>{t("smartIntent.provider")}</span>
                <IntentSelect
                  title={row.groupId ?? selectedProvider?.name}
                  aria-label={t("smartIntent.provider")}
                  value={
                    row.groupId
                      ? "group:" + row.groupId
                      : row.providerId
                        ? "card:" + row.providerId
                        : ""
                  }
                  onChange={(e) => {
                    const v = e.target.value;
                    if (v.startsWith("group:"))
                      change(
                        list.map((r, j) =>
                          j === i ? { ...blank(), groupId: v.slice(6) } : r,
                        ),
                      );
                    else edit({ providerId: v.slice(5), groupId: null });
                  }}
                >
                  <option value="">{t("smartIntent.provider")}</option>
                  {row.providerId && !selectedProvider && (
                    <option value={"card:" + row.providerId}>
                      {t("smartIntent.missing")}
                    </option>
                  )}
                  {providers.map((p) => (
                    <option value={"card:" + p.id} key={p.id}>
                      {p.name}
                    </option>
                  ))}
                  {Object.keys(groups)
                    .filter(
                      (k) =>
                        k !== id && !!groups[k].decisionPool === classifier,
                    )
                    .map((k) => (
                      <option key={"g:" + k} value={"group:" + k}>
                        {t("smartIntent.group")} · {k}
                      </option>
                    ))}
                </IntentSelect>
              </label>
              {!row.groupId && (
                <div className={cn(fieldCaption, "intent-member-model")}>
                  <span aria-hidden="true">{t("smartIntent.model")}</span>
                  <RoutingModelInput
                    key={id}
                    app={appType}
                    provider={selectedProvider}
                    label={t("smartIntent.model")}
                    maxLength={256}
                    disabled={disabled}
                    value={row.model}
                    onChange={(model) => edit({ model: model.trim() })}
                  />
                </div>
              )}
              {!row.groupId && (
                <label className={cn(fieldCaption, "intent-member-option")}>
                  <span>{optionLabel}</span>
                  {classifier ? (
                    <IntentSelect
                      value={row.protocol ?? "chat"}
                      aria-label={t("smartIntent.protocol")}
                      onChange={(e) =>
                        edit({
                          protocol: e.target.value as IntentTarget["protocol"],
                        })
                      }
                    >
                      <option value="chat">{t("smartIntent.chat")}</option>
                      <option value="openaiDecisions">OpenAI Decisions</option>
                      <option value="systemOne">System One</option>
                      <option value="googleDecisions">Google Decisions</option>
                    </IntentSelect>
                  ) : (
                    <IntentSelect
                      aria-label={optionLabel}
                      title={row.effort || t("smartIntent.effort")}
                      value={row.effort ?? ""}
                      onChange={(e) => edit({ effort: e.target.value || null })}
                    >
                      <option value="">{t("smartIntent.effort")}</option>
                      {["low", "medium", "high", "xhigh"].map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </IntentSelect>
                  )}
                </label>
              )}
              {(list.length > 1 || optional) && (
                <div className="intent-member-actions">
                  {i > 0 && (
                    <HoverTip content={t("smartIntent.moveUp")}>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-compact"
                        aria-label={t("smartIntent.moveUp")}
                        title={t("smartIntent.moveUp")}
                        onClick={() => {
                          const a = [...list];
                          [a[i - 1], a[i]] = [a[i], a[i - 1]];
                          change(a);
                        }}
                      >
                        <ArrowUp size={14} />
                      </Button>
                    </HoverTip>
                  )}
                  <HoverTip content={t("smartIntent.remove")}>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-compact"
                      aria-label={t("smartIntent.remove")}
                      onClick={() => change(list.filter((_, j) => j !== i))}
                    >
                      <Trash2 size={14} />
                    </Button>
                  </HoverTip>
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {list.length < (optional ? 16 : classifier ? 3 : 8) && (
        <Button
          type="button"
          variant="neutral"
          size="compact"
          className={list.length ? "mt-1" : undefined}
          onClick={() => change([...list, blank()])}
        >
          <Plus size={14} />
          {t(
            optional && !list.length
              ? "smartIntent.addMember"
              : "smartIntent.addBackup",
          )}
        </Button>
      )}
    </div>
  );
  return (
    <fieldset
      disabled={disabled}
      className="min-w-0 space-y-3 border-t border-border pt-4"
    >
      <label className="flex items-center justify-between gap-2 text-sm font-medium">
        {t("smartIntent.title")}
        <Switch
          checked={root.enabled}
          aria-label={t("smartIntent.title")}
          onCheckedChange={(v) => onChange({ ...root, enabled: v })}
        />
      </label>
      {root.enabled && (
        <>
          <p className="text-caption text-fg-2">{t("smartIntent.consent")}</p>
          {simple ? (
            <SimpleIntentRouting
              value={root}
              onChange={onChange}
              appType={appType}
              providers={providers}
              disabled={disabled}
              routingEnabled={routingEnabled}
            />
          ) : (
            <>
              <div className="intent-group-bar border-y border-border py-3">
                <div className="intent-group-fields">
                  <div className="flex min-w-0 items-end gap-1">
                    <label className={cn(fieldCaption, "flex-1")}>
                      <span>{t("smartIntent.group")}</span>
                      <IntentSelect
                        title={id || t("smartIntent.root")}
                        aria-label={t("smartIntent.group")}
                        value={id}
                        onChange={(e) => select(e.target.value)}
                      >
                        <option value="">{t("smartIntent.root")}</option>
                        {Object.keys(groups).map((k) => (
                          <option key={k}>{k}</option>
                        ))}
                      </IntentSelect>
                    </label>
                    {id && (
                      <HoverTip
                        content={t(
                          inUse
                            ? "smartIntent.groupInUse"
                            : "smartIntent.removeGroup",
                        )}
                      >
                        <Button
                          variant="ghost"
                          size="icon"
                          type="button"
                          disabled={inUse}
                          aria-label={t("smartIntent.removeGroup")}
                          onClick={() => {
                            const next = { ...groups };
                            delete next[id];
                            onChange({ ...root, groups: next });
                            select("");
                          }}
                        >
                          <Trash2 size={14} />
                        </Button>
                      </HoverTip>
                    )}
                  </div>
                  <div className="flex min-w-0 items-end gap-1.5">
                    <Input
                      className="min-w-0 flex-1"
                      value={name}
                      aria-label={t("smartIntent.groupName")}
                      placeholder={t("smartIntent.groupName")}
                      onChange={(e) => setName(e.target.value)}
                    />
                    <Button
                      variant="neutral"
                      size="regular"
                      type="button"
                      disabled={!canAdd}
                      onClick={() => {
                        onChange({
                          ...root,
                          groups: {
                            ...groups,
                            [groupName]: {
                              ...initial,
                              enabled: true,
                              orderedOnly: true,
                              members: [blank()],
                            },
                          },
                        });
                        select(groupName);
                        setName("");
                      }}
                    >
                      <Plus size={14} />
                      {t("smartIntent.addGroup")}
                    </Button>
                  </div>
                </div>
              </div>
              {id && (
                <label className="flex items-center justify-between gap-2 text-caption">
                  {t("smartIntent.decisionPool")}
                  <Switch
                    checked={!!cfg.decisionPool}
                    disabled={
                      inUse ||
                      cfg.members?.some(
                        (t) => !!(t.groupId || t.providerId || t.model),
                      )
                    }
                    onCheckedChange={(decisionPool) =>
                      update({
                        decisionPool,
                        orderedOnly: true,
                        members: cfg.members?.length ? cfg.members : [blank()],
                      })
                    }
                  />
                </label>
              )}
              {!cfg.decisionPool && (
                <label className="flex items-center justify-between gap-2 text-caption">
                  {t("smartIntent.ordered")}
                  <Switch
                    checked={!!cfg.orderedOnly}
                    onCheckedChange={(orderedOnly) =>
                      update({
                        orderedOnly,
                        members:
                          orderedOnly && !cfg.members?.length
                            ? [blank()]
                            : cfg.members,
                      })
                    }
                  />
                </label>
              )}
              {!cfg.orderedOnly && !cfg.decisionPool && (
                <>
                  <label className="flex items-center justify-between gap-2 text-caption">
                    {t("smartIntent.keepWarm")}
                    <Switch
                      checked={!!cfg.keepWarm}
                      onCheckedChange={(keepWarm) => update({ keepWarm })}
                    />
                  </label>
                  <div className="text-caption font-semibold">
                    {t("smartIntent.classifier")}
                  </div>
                  {rows(
                    cfg.classifiers,
                    (classifiers) => update({ classifiers }),
                    true,
                  )}
                  {cfg.classifiers.some(
                    (c) => c.groupId || (c.protocol && c.protocol !== "chat"),
                  ) && (
                    <label className="block text-caption">
                      {t("smartIntent.confidence")}
                      <Input
                        type="number"
                        className="w-28"
                        min={0}
                        max={100}
                        value={cfg.minConfidence ?? 40}
                        onChange={(e) =>
                          update({ minConfidence: Number(e.target.value) })
                        }
                      />
                    </label>
                  )}
                  {cfg.categories.map((c, i) => (
                    <div
                      key={i}
                      className="space-y-2 border-t border-border pt-2"
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-caption">{i + 1}.</span>
                        <Input
                          maxLength={512}
                          aria-label={t("smartIntent.category")}
                          value={c.description}
                          onChange={(e) =>
                            category(i, { description: e.target.value })
                          }
                        />
                        {cfg.categories.length > 2 && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            aria-label={t("smartIntent.remove")}
                            onClick={() =>
                              update({
                                categories: cfg.categories.filter(
                                  (_, j) => j !== i,
                                ),
                              })
                            }
                          >
                            <Trash2 size={14} />
                          </Button>
                        )}
                      </div>
                      {cfg.keepWarm && (
                        <IntentSelect
                          className="w-48 max-w-full"
                          aria-label={t("smartIntent.tier")}
                          value={c.tier ?? ""}
                          onChange={(e) =>
                            category(i, {
                              tier:
                                e.target.value === "hard"
                                  ? "hard"
                                  : e.target.value === "easy"
                                    ? "easy"
                                    : null,
                            })
                          }
                        >
                          <option value="">
                            {t("smartIntent.normalTier")}
                          </option>
                          <option value="easy">
                            {t("smartIntent.easyTier")}
                          </option>
                          <option value="hard">
                            {t("smartIntent.hardTier")}
                          </option>
                        </IntentSelect>
                      )}
                      {rows(
                        c.targets,
                        (targets) => category(i, { targets }),
                        false,
                      )}
                    </div>
                  ))}
                  {cfg.categories.length < 16 && (
                    <Button
                      type="button"
                      variant="neutral"
                      size="sm"
                      onClick={() =>
                        update({
                          categories: [
                            ...cfg.categories,
                            { description: "", targets: [blank()] },
                          ],
                        })
                      }
                    >
                      <Plus size={14} />
                      {t("smartIntent.addCategory")}
                    </Button>
                  )}
                  <label className="block text-caption">
                    {t("smartIntent.prompt")}
                    <Input
                      maxLength={2048}
                      value={cfg.prompt}
                      onChange={(e) => update({ prompt: e.target.value })}
                    />
                  </label>
                </>
              )}
              <div className="text-caption font-semibold">
                {t(
                  cfg.decisionPool
                    ? "smartIntent.poolMembers"
                    : "smartIntent.members",
                )}
              </div>
              {rows(
                cfg.members ?? [],
                (members) => update({ members }),
                !!cfg.decisionPool,
                true,
              )}
              <label className="block text-caption">
                {t("smartIntent.timeout")}
                <Input
                  className="w-28"
                  type="number"
                  min={200}
                  max={8000}
                  value={cfg.timeoutMs}
                  onChange={(e) =>
                    update({ timeoutMs: Number(e.target.value) })
                  }
                />
              </label>
            </>
          )}
          {canSimplify && (
            <Button
              type="button"
              variant="quiet"
              size="compact"
              onClick={() => setFullEditor(!fullEditor)}
            >
              {t(
                simple ? "smartIntent.fullEditor" : "smartIntent.simpleEditor",
              )}
            </Button>
          )}
        </>
      )}
    </fieldset>
  );
}

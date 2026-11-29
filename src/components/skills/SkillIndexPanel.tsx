import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, Loader2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { APP_DISPLAY_NAME } from "@/components/shell/AppGlyph";
import { APP_IDS_WITH } from "@/config/appSpecs";
import type { AppId } from "@/lib/api/types";
import { fieldClass } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { SearchField } from "@/components/ui/search-field";
import { skillsApi } from "@/lib/api/skills";
import { toast } from "@/lib/toast";
import { extractErrorMessage } from "@/utils/errorUtils";

const clients = APP_IDS_WITH.skills;
type IndexApp = AppId;
const indexKey = (app: IndexApp) => ["skills", "index", app] as const;

interface SkillIndexPanelProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  disabled: boolean;
}

export function SkillIndexPanel({
  open,
  onOpenChange,
  disabled,
}: SkillIndexPanelProps) {
  const { t } = useTranslation();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="neutral"
          size="regular"
          disabled={disabled}
        >
          <BookOpen aria-hidden="true" className="h-4 w-4" />
          {t("magpiePorts.globalIndex")}
        </Button>
      </DialogTrigger>
      {open && <SkillIndexEditor onClose={() => onOpenChange(false)} />}
    </Dialog>
  );
}

function SkillIndexEditor({ onClose }: { onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const [app, setApp] = useState<IndexApp>("codex");
  const [search, setSearch] = useState("");
  const [targets, setTargets] = useState<IndexApp[]>([]);
  const [copyErrors, setCopyErrors] = useState<string[]>([]);
  const [drafts, setDrafts] = useState<Partial<Record<IndexApp, Set<string>>>>(
    {},
  );
  const catalog = useQuery({
    queryKey: indexKey(app),
    queryFn: () => skillsApi.index(app),
    retry: false,
    refetchOnWindowFocus: false,
  });
  const save = useMutation({
    mutationFn: async ({
      client,
      ids,
    }: {
      client: IndexApp;
      ids: string[];
    }) => {
      const completed = new Set<IndexApp>(),
        failed: IndexApp[] = [],
        errors: string[] = [];
      const apply = async (id: IndexApp) => {
        if (completed.has(id)) return;
        const result = await skillsApi.index(id, ids);
        for (const affected of [id, ...(result.sharedApps ?? [])]) {
          completed.add(affected);
          if (affected !== id)
            void queryClient.invalidateQueries({
              queryKey: indexKey(affected),
            });
        }
        queryClient.setQueryData(indexKey(id), result);
      };
      await apply(client);
      for (const target of targets) {
        try {
          await apply(target);
        } catch (error) {
          failed.push(target);
          errors.push(
            APP_DISPLAY_NAME[target] +
              " · " +
              (extractErrorMessage(error) || String(error)),
          );
        }
      }
      setDrafts((prev) => {
        const next = { ...prev };
        for (const id of completed) delete next[id];
        return next;
      });
      setTargets(failed);
      setCopyErrors(errors);
      toast.success(
        t("magpiePorts.indexSaved", {
          app: [...completed].map((id) => APP_DISPLAY_NAME[id]).join("、"),
        }),
      );
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({
        queryKey: ["skills", "installed"],
      });
    },
  });

  const choices = catalog.data?.choices ?? [];
  const destinations = clients.filter(
    (id) => id !== app && !catalog.data?.sharedApps?.includes(id),
  );
  const selection = drafts[app] ?? new Set(catalog.data?.ids);
  // A saved index can still refer to an uninstalled skill. Rebuild it from the current library.
  const selectedIds = choices
    .filter((skill) => selection.has(skill.id))
    .map((skill) => skill.id);
  const term = search.trim().toLocaleLowerCase(i18n.language);
  const visible = choices
    .filter(({ name, description }) =>
      [name, description].some((value) =>
        value?.toLocaleLowerCase(i18n.language).includes(term),
      ),
    )
    .sort((a, b) => a.name.localeCompare(b.name, i18n.language));
  const error = catalog.error ?? save.error;
  const removing =
    selectedIds.length === 0 && Boolean(catalog.data?.ids.length);

  return (
    <DialogContent
      zIndex="alert"
      className="w-[calc(100%-2rem)] max-w-xl overflow-hidden"
      onEscapeKeyDown={(event) => {
        if (save.isPending) event.preventDefault();
      }}
    >
      <DialogHeader>
        <DialogTitle>{t("magpiePorts.globalIndex")}</DialogTitle>
        <DialogDescription className="text-body text-fg-2">
          {t("magpiePorts.indexNote", { app: APP_DISPLAY_NAME[app] })}
        </DialogDescription>
      </DialogHeader>
      <div className="flex min-h-0 flex-auto flex-col gap-3 overflow-y-auto px-6 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="flex min-w-0 items-center gap-2 text-caption text-fg-2">
            {t("magpiePorts.client")}
            <select
              className={fieldClass}
              aria-label={t("magpiePorts.client")}
              disabled={save.isPending}
              value={app}
              onChange={(e) => {
                setApp(e.target.value as IndexApp);
                setSearch("");
                setTargets([]);
                setCopyErrors([]);
                save.reset();
              }}
            >
              {clients.map((client) => (
                <option key={client} value={client}>
                  {APP_DISPLAY_NAME[client]}
                </option>
              ))}
            </select>
          </label>
          {catalog.isSuccess && (
            <span className="text-caption tabular-nums text-fg-2" role="status">
              {t("skillsPage.bulk.selected", { count: selectedIds.length })}
            </span>
          )}
        </div>
        {catalog.isPending ? (
          <p className="py-8 text-center text-body text-fg-2" role="status">
            {t("common.loading")}
          </p>
        ) : catalog.isSuccess && choices.length > 0 ? (
          <>
            <SearchField
              aria-label={t("magpiePorts.indexSearch")}
              placeholder={t("magpiePorts.indexSearch")}
              value={search}
              onValueChange={setSearch}
              clearLabel={t("appMatrix.clearSearch")}
            />
            <div className="min-h-0 max-h-[min(40vh,22rem)] overflow-y-auto overscroll-contain rounded-panel border border-border">
              {visible.length ? (
                <ul
                  className="divide-y divide-border"
                  aria-label={t("skillsPage.listLabel")}
                >
                  {visible.map((skill) => (
                    <li key={skill.id}>
                      <label className="flex cursor-pointer items-start gap-3 px-3 py-2.5 hover:bg-subtle focus-within:bg-subtle">
                        <Checkbox
                          aria-label={skill.name}
                          className="mt-0.5 shrink-0"
                          checked={selection.has(skill.id)}
                          disabled={save.isPending || catalog.isFetching}
                          onCheckedChange={(checked) => {
                            const next = new Set(selection);
                            if (checked) next.add(skill.id);
                            else next.delete(skill.id);
                            setDrafts((prev) => ({ ...prev, [app]: next }));
                            save.reset();
                          }}
                        />
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                            <span className="break-all text-body font-medium">
                              {skill.name}
                            </span>
                            {skill.direct && (
                              <span
                                className="rounded-control bg-subtle px-1.5 text-badge font-medium text-fg-2"
                                title={t("magpiePorts.directNote")}
                              >
                                {t("magpiePorts.alsoDirect")}
                              </span>
                            )}
                          </span>
                          {skill.description && (
                            <span
                              className="line-clamp-2 break-words text-caption text-fg-2"
                              title={skill.description}
                            >
                              {skill.description}
                            </span>
                          )}
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              ) : (
                <p
                  className="break-words px-4 py-8 text-center text-body text-fg-2"
                  role="status"
                >
                  {t("skillsPage.noMatch", { query: search.trim() })}
                </p>
              )}
            </div>
          </>
        ) : catalog.isSuccess ? (
          <p className="py-8 text-center text-body text-fg-2">
            {t("skillsPage.emptyBody")}
          </p>
        ) : null}
        {catalog.isSuccess && (
          <>
            {!!catalog.data.sharedApps?.length && (
              <p className="text-caption text-fg-2">
                {t("magpiePorts.sharedIndex", {
                  apps: catalog.data.sharedApps
                    .map((id) => APP_DISPLAY_NAME[id])
                    .join("、"),
                })}
              </p>
            )}
            <details className="shrink-0 rounded-control border border-border px-3 py-2 text-caption">
              <summary className="cursor-pointer font-medium">
                {t("magpiePorts.copyIndex")}
                {targets.length > 0 && " (" + targets.length + ")"}
              </summary>
              <p className="my-2 text-fg-2">{t("magpiePorts.copyIndexHint")}</p>
              <label className="mb-2 flex items-center gap-2">
                <Checkbox
                  disabled={save.isPending || !destinations.length}
                  checked={
                    targets.length && targets.length < destinations.length
                      ? "indeterminate"
                      : targets.length > 0
                  }
                  onCheckedChange={(on) => {
                    setTargets(on ? destinations : []);
                    setCopyErrors([]);
                  }}
                />
                {t("common.all")}
              </label>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                {destinations.map((id) => (
                  <label className="flex min-w-0 items-center gap-2" key={id}>
                    <Checkbox
                      disabled={save.isPending}
                      checked={targets.includes(id)}
                      onCheckedChange={(v) => {
                        setTargets((old) =>
                          v ? [...old, id] : old.filter((x) => x !== id),
                        );
                        setCopyErrors([]);
                      }}
                    />
                    {APP_DISPLAY_NAME[id]}
                  </label>
                ))}
              </div>
            </details>
          </>
        )}
        {copyErrors.length > 0 && (
          <p
            role="alert"
            className="whitespace-pre-line text-caption text-danger-text"
          >
            {copyErrors.join("\n")}
          </p>
        )}
        {error && (
          <div
            role="alert"
            className="flex flex-wrap items-center gap-2 text-body text-danger-text"
          >
            <span className="min-w-0 flex-1 break-words">
              {extractErrorMessage(error) || t("common.error")}
            </span>
            {catalog.isError && (
              <Button
                type="button"
                variant="neutral"
                size="compact"
                onClick={() => void catalog.refetch()}
              >
                {t("common.retry")}
              </Button>
            )}
          </div>
        )}
      </div>
      <DialogFooter className="flex-wrap border-t border-border">
        <Button
          type="button"
          variant="neutral"
          size="regular"
          disabled={save.isPending}
          onClick={onClose}
        >
          {Object.values(drafts).some(Boolean)
            ? t("common.cancel")
            : t("common.close")}
        </Button>
        <Button
          type="button"
          variant="solid"
          size="regular"
          disabled={
            !catalog.isSuccess ||
            catalog.isFetching ||
            save.isPending ||
            (!selectedIds.length && !removing && !targets.length)
          }
          onClick={() => save.mutate({ client: app, ids: selectedIds })}
        >
          {save.isPending && (
            <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
          )}
          {targets.length
            ? t("magpiePorts.saveAndCopy", { count: targets.length })
            : removing
              ? t("magpiePorts.removeIndex")
              : t("magpiePorts.saveIndex", { app: APP_DISPLAY_NAME[app] })}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, Loader2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { APP_DISPLAY_NAME, AppGlyph } from "@/components/shell/AppGlyph";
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
import { SegmentedControl } from "@/components/ui/segmented-control";
import { skillsApi } from "@/lib/api/skills";
import { toast } from "@/lib/toast";
import { extractErrorMessage } from "@/utils/errorUtils";

const clients = ["codex", "claude"] as const;
type IndexApp = (typeof clients)[number];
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
    mutationFn: ({ client, ids }: { client: IndexApp; ids: string[] }) =>
      skillsApi.index(client, ids),
    onSuccess: (result, { client }) => {
      queryClient.setQueryData(indexKey(client), result);
      setDrafts((prev) => ({ ...prev, [client]: undefined }));
      toast.success(
        t("magpiePorts.indexSaved", { app: APP_DISPLAY_NAME[client] }),
      );
    },
  });

  const choices = catalog.data?.choices ?? [];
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
      <div className="flex min-h-0 flex-auto flex-col gap-3 px-6 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <SegmentedControl
            aria-label={t("magpiePorts.client")}
            value={app}
            onValueChange={(client) => {
              setApp(client);
              setSearch("");
              save.reset();
            }}
            items={clients.map((client) => ({
              value: client,
              disabled: save.isPending,
              label: (
                <>
                  <AppGlyph app={client} size={14} />
                  {APP_DISPLAY_NAME[client]}
                </>
              ),
            }))}
          />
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
            (!selectedIds.length && !removing)
          }
          onClick={() => save.mutate({ client: app, ids: selectedIds })}
        >
          {save.isPending && (
            <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
          )}
          {removing
            ? t("magpiePorts.removeIndex")
            : t("magpiePorts.saveIndex", { app: APP_DISPLAY_NAME[app] })}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}

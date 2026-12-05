import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, Loader2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { HoverTip } from "@/components/ui/hover-tip";
import { Input } from "@/components/ui/input";
import { ModelDropdown } from "@/components/providers/forms/shared/ModelDropdown";
import { showFetchModelsError, type FetchedModel } from "@/lib/api/model-fetch";
import { queryClient } from "@/lib/query/queryClient";
import {
  configuredRouteModels,
  fetchRoutingModels,
  CatalogConfigError,
} from "@/lib/routingModelCatalog";
import { toast } from "@/lib/toast";
import type { AppId } from "@/lib/api";
import type { Provider } from "@/types";
import "./intent-routing.css";

interface Props {
  app: AppId;
  provider?: Provider;
  value: string;
  onChange: (id: string) => void;
  label: string;
  disabled: boolean;
  maxLength?: number;
}

// Share catalogs across rows of the same saved card without putting endpoint
// credentials into query keys. A replaced card/account gets a fresh key.
const cardVersions = new WeakMap<Provider, number>();
let nextVersion = 1;
function versionOf(provider?: Provider): number {
  if (!provider) return 0;
  const known = cardVersions.get(provider);
  if (known !== undefined) return known;
  const version = nextVersion++;
  cardVersions.set(provider, version);
  return version;
}

export function RoutingModelInput({
  app,
  provider,
  value,
  onChange,
  label,
  disabled,
  maxLength,
}: Props) {
  const { t } = useTranslation();
  const {
    data: fetched,
    isFetching: loading,
    refetch,
  } = useQuery(
    {
      queryKey: ["routingModelCatalog", app, provider?.id, versionOf(provider)],
      enabled: false,
      retry: false,
      queryFn: () =>
        provider ? fetchRoutingModels(app, provider) : Promise.resolve([]),
    },
    queryClient,
  );
  const [open, setOpen] = useState(false);
  const sequence = useRef(0);
  useLayoutEffect(() => {
    setOpen(false);
    return () => {
      sequence.current++;
    };
  }, [app, provider]);
  const models = useMemo(() => {
    const byId = new Map<string, FetchedModel>();
    for (const m of [
      ...(provider ? configuredRouteModels(app, provider) : []),
      ...(fetched ?? []),
    ]) {
      const id = m.id.trim();
      if (id) byId.set(id, { ...m, id });
    }
    return [...byId.values()];
  }, [app, provider, fetched]);

  async function fetchList() {
    if (!provider || disabled || loading) return;
    const request = ++sequence.current;
    try {
      const { data: rows } = await refetch({
        cancelRefetch: false,
        throwOnError: true,
      });
      if (request !== sequence.current) return;
      if (rows?.some((m) => m.id.trim())) setOpen(true);
      else toast.info(t("providerForm.fetchModelsEmpty"));
    } catch (error) {
      if (request !== sequence.current) return;
      if (error instanceof CatalogConfigError) toast.error(t(error.messageKey));
      else showFetchModelsError(error, t);
    }
  }
  return (
    <div className="intent-model-field">
      <div className="intent-model-controls">
        <div className="flex h-control min-w-0 items-stretch rounded-control border border-border-strong bg-surface focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/20">
          <Input
            className="h-full min-w-0 flex-1 text-ellipsis rounded-control border-0 bg-transparent py-0 font-mono text-caption focus:text-clip focus:ring-0 dark:focus:ring-0"
            aria-label={label}
            title={value || label}
            placeholder={label}
            maxLength={maxLength}
            autoComplete="off"
            value={value}
            disabled={disabled}
            onChange={(e) => onChange(e.target.value)}
          />
          {models.length > 0 && (
            <ModelDropdown
              models={models}
              onSelect={onChange}
              open={open && !disabled}
              onOpenChange={setOpen}
              disabled={disabled}
              triggerClassName="h-full w-control-sm rounded-l-none border-y-0 border-r-0 border-border bg-transparent"
            />
          )}
        </div>
        <HoverTip content={t("providerForm.fetchModels")}>
          <Button
            type="button"
            variant="outline"
            size="regular"
            aria-label={t("providerForm.fetchModels")}
            disabled={disabled || !provider || loading}
            onClick={() => void fetchList()}
            aria-busy={loading}
            className="intent-model-fetch h-control gap-1.5 px-2 text-caption"
          >
            {loading ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Download className="size-3.5" />
            )}
            <span className="intent-model-fetch-label">
              {t("codexConfig.autoReviewModelFetch")}
            </span>
          </Button>
        </HoverTip>
      </div>
    </div>
  );
}

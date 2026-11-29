import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ProviderResourceOverridesConfig } from "@/components/providers/forms/ProviderResourceOverridesConfig";
import { mcpApi } from "@/lib/api/mcp";
import { promptsApi } from "@/lib/api/prompts";
import {
  skillsApi,
  type InstalledSkill,
  type SkillApps,
} from "@/lib/api/skills";
import type { ProviderResourceOverrides } from "@/types";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (_key: string, options?: { defaultValue?: string; count?: number }) => {
      const template = options?.defaultValue ?? _key;
      return options?.count === undefined
        ? template
        : template.replace("{{count}}", String(options.count));
    },
  }),
}));

const createClient = () =>
  new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

const renderPanel = (
  value: ProviderResourceOverrides,
  onChange: (next: ProviderResourceOverrides) => void,
  ui: (children: ReactNode) => ReactNode = (children) => children,
) =>
  render(
    <QueryClientProvider client={createClient()}>
      {ui(
        <ProviderResourceOverridesConfig
          appId="claude"
          value={value}
          onChange={onChange}
        />,
      )}
    </QueryClientProvider>,
  );

const skillApps = (overrides: Partial<SkillApps>): SkillApps => ({
  claude: false,
  codex: false,
  gemini: false,
  opencode: false,
  openclaw: false,
  hermes: false,
  pi: false,
  ...overrides,
});

const skill = (id: string, name: string, apps: SkillApps): InstalledSkill => ({
  id,
  name,
  directory: id,
  apps,
  installedAt: 0,
  updatedAt: 0,
});

const GLOBALLY_ON = skill(
  "owner/repo:on",
  "Globally On Skill",
  skillApps({ claude: true }),
);
const GLOBALLY_OFF = skill(
  "owner/repo:off",
  "Globally Off Skill",
  skillApps({ codex: true }),
);

function skillPolicy(name: string) {
  return screen.getByRole("combobox", { name });
}

describe("ProviderResourceOverridesConfig 供应商级 Skill 启用名单", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(mcpApi, "getAllServers").mockResolvedValue({});
    vi.spyOn(promptsApi, "getPrompts").mockResolvedValue({});
    vi.spyOn(skillsApi, "getInstalled").mockResolvedValue([
      GLOBALLY_ON,
      GLOBALLY_OFF,
    ]);
  });

  it("把 Skills 管理里关掉的条目列进「全局已关闭」分组", async () => {
    renderPanel({ skills: { enabled: true } }, vi.fn());

    await waitFor(() => {
      expect(screen.getByText("Globally Off Skill")).toBeInTheDocument();
    });
    expect(screen.getByText("Globally On Skill")).toBeInTheDocument();
    expect(
      within(skillPolicy("Globally Off Skill").closest("li")!).getByText(
        "providerOverrides.effectiveOff",
      ),
    ).toBeInTheDocument();
    expect(
      within(skillPolicy("Globally On Skill").closest("li")!).getByText(
        "providerOverrides.effectiveOn",
      ),
    ).toBeInTheDocument();
  });

  it("勾选后写入 enabledSkillIds", async () => {
    const onChange = vi.fn();
    renderPanel({ skills: { enabled: true } }, onChange);

    await waitFor(() => {
      expect(screen.getByText("Globally Off Skill")).toBeInTheDocument();
    });
    fireEvent.change(skillPolicy("Globally Off Skill"), {
      target: { value: "on" },
    });

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0][0].skills).toMatchObject({
      enabled: true,
      enabledSkillIds: ["owner/repo:off"],
      disabledSkillIds: [],
    });
  });

  it("勾选启用时把同一个 ID 从禁用名单里摘掉", async () => {
    // 全局状态翻转过的存量配置里，同一个 ID 可能还留在 disabledSkillIds。
    // 若不摘掉，后端「禁用优先」会让这次勾选看起来生效实际不生效。
    const onChange = vi.fn();
    renderPanel(
      {
        skills: {
          enabled: true,
          disabledSkillIds: ["owner/repo:off", "owner/repo:other"],
        },
      },
      onChange,
    );

    await waitFor(() => {
      expect(screen.getByText("Globally Off Skill")).toBeInTheDocument();
    });
    fireEvent.change(skillPolicy("Globally Off Skill"), {
      target: { value: "on" },
    });

    expect(onChange.mock.calls[0][0].skills).toMatchObject({
      enabledSkillIds: ["owner/repo:off"],
      disabledSkillIds: ["owner/repo:other"],
    });
  });

  it("禁用全局启用项时把同一个 ID 从启用名单里摘掉", async () => {
    const onChange = vi.fn();
    renderPanel(
      {
        skills: {
          enabled: true,
          enabledSkillIds: ["owner/repo:on"],
        },
      },
      onChange,
    );

    await waitFor(() => {
      expect(screen.getByText("Globally On Skill")).toBeInTheDocument();
    });
    fireEvent.change(skillPolicy("Globally On Skill"), {
      target: { value: "off" },
    });

    expect(onChange.mock.calls[0][0].skills).toMatchObject({
      disabledSkillIds: ["owner/repo:on"],
      enabledSkillIds: [],
    });
  });

  it("覆盖开关关闭时不渲染任何 Skill 名单", async () => {
    renderPanel({ skills: { enabled: false } }, vi.fn());

    await waitFor(() => {
      expect(skillsApi.getInstalled).toHaveBeenCalled();
    });
    expect(screen.queryByText("Globally Off Skill")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("combobox", { name: "Globally On Skill" }),
    ).not.toBeInTheDocument();
  });
  it("pauses only this client's provider override when the skill is indexed", async () => {
    vi.mocked(skillsApi.getInstalled).mockResolvedValue([
      { ...GLOBALLY_ON, indexedApps: ["claude"] },
      { ...GLOBALLY_OFF, indexedApps: ["gemini"] },
    ]);
    renderPanel(
      { skills: { enabled: true, disabledSkillIds: [GLOBALLY_ON.id] } },
      vi.fn(),
    );
    const selected = await screen.findByRole("combobox", {
      name: GLOBALLY_ON.name,
    });
    expect(selected).toBeDisabled();
    expect(selected).toHaveValue("off");
    expect(
      within(selected.closest("li")!).getByText("magpiePorts.indexManaged"),
    ).toBeVisible();
    expect(skillPolicy(GLOBALLY_OFF.name)).toBeEnabled();
  });
  it("honors a legacy conflict then removes both overrides when inheriting", async () => {
    const onChange = vi.fn();
    renderPanel(
      {
        skills: {
          enabled: true,
          enabledSkillIds: ["owner/repo:on", "other"],
          disabledSkillIds: ["owner/repo:on"],
        },
      },
      onChange,
    );
    const picker = await screen.findByRole("combobox", {
      name: "Globally On Skill",
    });
    expect(picker).toHaveValue("off");
    expect(
      within(picker.closest("li")!).getByText("providerOverrides.effectiveOff"),
    ).toBeInTheDocument();
    fireEvent.change(picker, { target: { value: "inherit" } });
    expect(onChange.mock.calls[0][0].skills).toMatchObject({
      enabledSkillIds: ["other"],
      disabledSkillIds: [],
    });
  });
});

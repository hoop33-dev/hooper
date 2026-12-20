"use client";

import type { Page } from "@/src/lib/pagination";
import { uploadTeamAvatar } from "@/src/services/teamAvatar.client";
import type { TeamRow, TeamSummary } from "@hooper/db";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ListToolbar } from "../../ui/ListToolbar";
import { PortalButton } from "../../ui/PortalButton";
import { PagedListArea, usePagedList } from "../../ui/usePagedList";
import { TeamCreateModal, type TeamCreateFormData } from "./TeamCreateModal";
import { TeamsTable } from "./TeamsTable";

type ActionResult<T = undefined> = { ok: boolean; error?: string; data?: T };

interface TeamsListShellProps {
  page: Page<TeamSummary>;
  /** The committed search the page was fetched with. */
  q: string;
  createAction: (data: {
    name: string;
    description?: string;
  }) => Promise<ActionResult<TeamRow>>;
  updateAvatarAction: (
    id: string,
    data: { avatar_url: string },
  ) => Promise<ActionResult<TeamRow>>;
}

function EmptyState({
  hasSearch,
  onCreateClick,
}: {
  hasSearch: boolean;
  onCreateClick: () => void;
}) {
  if (hasSearch) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-1 py-20 text-center">
        <p className="text-portal-text1 font-semibold">
          No teams match your search
        </p>
        <p className="text-portal-text3 text-sm">Try a different search</p>
      </div>
    );
  }
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 py-20">
      <div className="text-center">
        <p className="text-portal-text1 font-semibold">No teams yet</p>
        <p className="text-portal-text3 mt-1 text-sm">
          Create a team to group athletes and assign programs together
        </p>
      </div>
      <PortalButton variant="primary" onClick={onCreateClick}>
        Create team
      </PortalButton>
    </div>
  );
}

export function TeamsListShell({
  page,
  q,
  createAction,
  updateAvatarAction,
}: TeamsListShellProps) {
  const router = useRouter();
  const [createOpen, setCreateOpen] = useState(false);
  const list = usePagedList({ page: page.page, q });

  async function createTeamWithAvatar(
    data: TeamCreateFormData,
  ): Promise<ActionResult<TeamRow>> {
    const created = await createAction({
      name: data.name,
      description: data.description,
    });
    if (!created.ok || !created.data || !data.avatarFile) return created;

    // The team row already exists at this point, so avatar failures are
    // reported as a warning rather than an overall failure — treating them
    // as `ok: false` would let the user retry and create a duplicate team.
    const uploadResult = await uploadTeamAvatar(
      created.data.id,
      data.avatarFile,
    );
    if (!uploadResult.ok) {
      console.error("Failed to upload team avatar:", uploadResult.error);
      return created;
    }
    const avatarUpdateResult = await updateAvatarAction(created.data.id, {
      avatar_url: uploadResult.data,
    });
    if (!avatarUpdateResult.ok) {
      console.error("Failed to save team avatar:", avatarUpdateResult.error);
      return created;
    }
    return avatarUpdateResult;
  }

  async function handleCreate(data: TeamCreateFormData): Promise<ActionResult> {
    const result = await createTeamWithAvatar(data);
    if (!result.ok || !result.data) {
      return { ok: false, error: result.error };
    }
    router.push(`/teams/${result.data.id}`);
    return { ok: true };
  }

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <ListToolbar
        search={list.search}
        onSearchChange={list.setSearch}
        searchPlaceholder="Search teams…"
        onCreate={() => setCreateOpen(true)}
        busy={list.isPending}
      />

      <PagedListArea list={list} page={page} noun="teams" q={q}>
        {page.rows.length === 0 ? (
          <EmptyState
            hasSearch={!!q}
            onCreateClick={() => setCreateOpen(true)}
          />
        ) : (
          <TeamsTable teams={page.rows} />
        )}
      </PagedListArea>

      {createOpen && (
        <TeamCreateModal
          onClose={() => setCreateOpen(false)}
          onCreate={handleCreate}
        />
      )}
    </div>
  );
}

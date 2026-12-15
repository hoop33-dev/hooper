import { useRouter } from "expo-router";
import { ScrollView, View } from "react-native";

import { Avatar } from "@/src/components/dashboard";
import { LockIcon } from "@/src/components/dashboard/icons";
import {
  Caption,
  IconTile,
  Lead,
  Meta,
  Overline,
  ScreenHeader,
  Skeleton,
  SkeletonGroup,
  SkeletonText,
  Title,
} from "@/src/components/ui";
import { roleConfig } from "@/src/constants/roles";
import { useDashboardUser } from "@/src/hooks/useDashboardUser";

function DetailRow({
  label,
  value,
  className,
}: {
  label: string;
  value: string;
  className?: string;
}) {
  return (
    <View
      className={`border-border-subtle bg-surface-2 rounded-2xl border px-4 py-3 ${className ?? ""}`}>
      <Caption className="text-text-tertiary mb-0.5">{label}</Caption>
      <Lead>{value}</Lead>
    </View>
  );
}

/** DetailRow's shape. */
function DetailRowSkeleton({ className }: { className?: string }) {
  return (
    <View
      className={`border-border-subtle bg-surface-2 rounded-2xl border px-4 py-3 ${className ?? ""}`}>
      <SkeletonText variant="caption" width="40%" onCard className="mb-0.5" />
      <SkeletonText variant="lead" width="60%" onCard />
    </View>
  );
}

/** The read-only profile before the user is known, matching its greyed
 * layout: avatar and name, then the details grid. */
function ProfileDetailsSkeleton() {
  return (
    <SkeletonGroup>
      <View className="items-center px-5 py-7">
        <Skeleton width={92} height={92} radius={46} />
        <SkeletonText variant="title" width={150} className="mt-3.5 mb-0.5" />
        <SkeletonText variant="meta" width={90} />
      </View>
      <View className="px-5">
        <SkeletonText variant="overline" width={60} className="mb-3.5" />
        <View className="gap-2">
          <View className="flex-row gap-2">
            <DetailRowSkeleton className="flex-1" />
            <DetailRowSkeleton className="flex-1" />
          </View>
          <DetailRowSkeleton />
          <DetailRowSkeleton />
        </View>
      </View>
    </SkeletonGroup>
  );
}

/**
 * Read-only view of the signed-in user's profile. Profile details are managed
 * in the billing portal, so nothing here is editable.
 */
export default function ProfileSettingsScreen() {
  const router = useRouter();
  const user = useDashboardUser();
  const r = roleConfig(user?.role ?? "player");

  return (
    <View className="bg-surface flex-1">
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 32 }}
        className="flex-1">
        <ScreenHeader
          title="Profile settings"
          backLabel="Profile"
          onBack={() => router.back()}
        />

        {/* Can't-edit notice */}
        <View className="border-border-subtle bg-surface-2 mx-5 mt-2 flex-row items-center gap-3.5 rounded-2xl border p-4">
          <IconTile color={r.accent} size={40} bgAlpha="22" borderAlpha="40">
            <LockIcon size={18} color={r.accent} />
          </IconTile>
          <View className="min-w-0 flex-1">
            <Lead>You can&apos;t change this here</Lead>
            <Caption className="text-text-secondary mt-0.5">
              Your profile details are managed elsewhere.
            </Caption>
          </View>
        </View>

        {user ? (
          // Greyed out: everything below is read-only (managed in the portal).
          <View style={{ opacity: 0.5 }} pointerEvents="none">
            <View className="items-center px-5 py-7">
              <Avatar
                role={user.role}
                size={92}
                initials={user.initials}
                imageUrl={user.avatarUrl}
              />
              <Title className="mt-3.5 mb-0.5">{user.fullName}</Title>
              {user.username ? (
                <Meta style={{ color: r.accent }}>@{user.username}</Meta>
              ) : null}
            </View>

            <View className="px-5">
              <Overline className="mb-3.5">Details</Overline>
              <View className="gap-2">
                <View className="flex-row gap-2">
                  <DetailRow
                    label="First name"
                    value={user.firstName || "—"}
                    className="flex-1"
                  />
                  <DetailRow
                    label="Last name"
                    value={user.lastName || "—"}
                    className="flex-1"
                  />
                </View>
                <DetailRow
                  label="Username"
                  value={user.username ? `@${user.username}` : "—"}
                />
                <DetailRow label="Region" value={user.regionName ?? "—"} />
                {user.bio ? <DetailRow label="Bio" value={user.bio} /> : null}
              </View>
            </View>
          </View>
        ) : (
          <ProfileDetailsSkeleton />
        )}
      </ScrollView>
    </View>
  );
}

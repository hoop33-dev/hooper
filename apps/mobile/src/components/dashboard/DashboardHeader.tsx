import { View } from "react-native";

import { Skeleton, SkeletonText } from "@/src/components/ui/Skeleton";
import { Caption, Title } from "@/src/components/ui/Typography";
import { type RoleId } from "@/src/constants/roles";
import { colors } from "@/src/constants/theme";

import { Avatar } from "./Avatar";
import { BellIcon } from "./icons";

type DashboardHeaderProps = {
  role: RoleId;
  firstName: string;
  initials: string;
  imageUrl?: string | null;
};

function greeting(): string {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

export function DashboardHeader({
  role,
  firstName,
  initials,
  imageUrl,
}: DashboardHeaderProps) {
  return (
    <View className="flex-row items-center gap-3 px-5 pt-1.5 pb-[22px]">
      <Avatar role={role} size={42} initials={initials} imageUrl={imageUrl} />
      <View className="min-w-0 flex-1">
        <Caption className="mb-0.5">{greeting()},</Caption>
        <Title numberOfLines={1}>{firstName}</Title>
      </View>
      {/* Notifications aren't built yet — shown dimmed and inert (same 55%
       * as the "coming soon" menu rows), with no unread dot. */}
      <View
        accessible
        accessibilityLabel="Notifications, coming soon"
        accessibilityState={{ disabled: true }}
        className="border-border-subtle bg-surface-2 h-10 w-10 items-center justify-center rounded-full border"
        style={{ opacity: 0.55 }}>
        <BellIcon size={18} color={colors.textTertiary} />
      </View>
    </View>
  );
}

/** DashboardHeader's shape before the user's name is known. */
export function DashboardHeaderSkeleton() {
  return (
    <View className="flex-row items-center gap-3 px-5 pt-1.5 pb-[22px]">
      <Skeleton width={42} height={42} radius={21} />
      <View className="min-w-0 flex-1">
        <SkeletonText variant="caption" width={90} className="mb-0.5" />
        <SkeletonText variant="title" width={120} />
      </View>
      <Skeleton width={40} height={40} radius={20} />
    </View>
  );
}

import { OrganizationNotificationSettingsSection } from '../../notifications/components/OrganizationNotificationSettingsSection';

export function OrganizationSettings({
  organizationId,
  canManage,
}: {
  organizationId?: string;
  canManage?: boolean;
}) {
  if (!organizationId || !canManage) return null;
  return (
    <OrganizationNotificationSettingsSection
      organizationId={organizationId}
      canManage={canManage}
    />
  );
}

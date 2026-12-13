import { PlaceholderPage } from "../components/ui";

export function StoragePage() {
  return (
    <PlaceholderPage
      title="Storage"
      description="Persistent disks and host capacity for virtual phone volumes."
      bullets={[
        "Disk size is set per phone in the create wizard (persistent userdata image).",
        "Host free space is visible under Monitoring — ensure enough headroom before provisioning.",
        "Volume browse/resize controls will appear here once the storage backend is exposed.",
      ]}
      primary={{ to: "/monitoring", label: "Check host capacity" }}
      secondary={{ to: "/phones/create", label: "Create phone" }}
    />
  );
}

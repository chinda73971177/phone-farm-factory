import { PlaceholderPage } from "../components/ui";

export function BackupsPage() {
  return (
    <PlaceholderPage
      title="Backups"
      description="Scheduled and on-demand backups of phone userdata and configs."
      bullets={[
        "Backup jobs will enqueue as tasks and report status on the Tasks page.",
        "Export critical configs and image paths from the host before major upgrades.",
        "Do not store credentials or .env contents in backup payloads.",
      ]}
      primary={{ to: "/tasks", label: "View tasks" }}
      secondary={{ to: "/settings", label: "Operator notes" }}
    />
  );
}

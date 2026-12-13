import { PlaceholderPage } from "../components/ui";

export function AppsPage() {
  return (
    <PlaceholderPage
      title="Apps"
      description="APK catalog and install workflows for running virtual phones."
      bullets={[
        "Install packages to a running phone through the device-management API once the instance is up.",
        "Use ADB serial from the phone console sidebar for direct package operations on the host.",
        "A managed APK library UI will land here; until then, prefer CLI/ADB for installs.",
      ]}
      primary={{ to: "/phones", label: "Open virtual phones" }}
      secondary={{ to: "/phones/create", label: "Create a phone first" }}
    />
  );
}

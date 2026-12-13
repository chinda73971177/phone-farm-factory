import { PlaceholderPage } from "../components/ui";

export function SnapshotsPage() {
  return (
    <PlaceholderPage
      title="Snapshots"
      description="Point-in-time capture of phone disk state for rollback and cloning."
      bullets={[
        "Snapshot create/restore will attach to stopped phones via the engine API.",
        "Until that lands, keep known-good images registered under Android Images.",
        "Prefer recreating phones from a golden image rather than ad-hoc disk copies.",
      ]}
      primary={{ to: "/images", label: "Manage images" }}
      secondary={{ to: "/phones", label: "Virtual phones" }}
    />
  );
}

# Phase 1 — Host installation

Target: Hyper-V VM `kvm-phone-farm` / Ubuntu 24.04.5 at `192.168.1.200`.

## Nested virtualization (Phase 0)

The Ubuntu guest is not a physical KVM host. On the Windows Hyper-V parent:

```powershell
pwsh -File scripts/windows/enable-nested-virt.ps1
```

This powers the VM off, sets `ExposeVirtualizationExtensions $true`, and starts it again.

Verify inside the guest:

```bash
grep -E 'vmx|svm' /proc/cpuinfo
ls -l /dev/kvm
kvm-ok
```

## Packages

Installed by `scripts/host/01-install-virt.sh`:

| Component | Ubuntu packages |
|---|---|
| KVM/QEMU | `qemu-kvm` `qemu-system-x86` `qemu-utils` `cpu-checker` |
| libvirt | `libvirt-daemon-system` `libvirt-clients` `virtinst` `libvirt-daemon-driver-qemu` |
| Open vSwitch | `openvswitch-switch` `openvswitch-common` |
| ADB | `android-sdk-platform-tools-common` `adb` `fastboot` |
| Docker | `docker.io` `docker-compose-v2` |
| Cuttlefish | cloned from `https://github.com/google/android-cuttlefish` and built into `.deb` packages |
| Tooling | `python3` `git` `build-essential` `iptables` `jq` |

## Host layout

- `/opt/phonefarm/{bin,etc,images,phones,snapshots,backups,logs,src}`
- `/var/lib/phonefarm/{phones,images,tasks}`
- OVS bridge `br-phonefarm` with gateway `10.88.0.1/24`
- NAT via `eth0` (`192.168.1.200/24` is not moved onto OVS)
- systemd unit `phonefarm-net.service`

## Run on the guest as root

```bash
cd /opt/phonefarm/src/phone-farm-factory
sudo bash scripts/host/install-all.sh
```

The operator user `zidane` is added to `kvm`, `libvirt`, `docker`, and Cuttlefish groups when those groups exist. Re-login for group membership to apply.

## Resource policy

Recommend **8+ GiB** RAM for the Ubuntu guest (this lab host was raised to 8 GiB). Default virtual phones should stay on the `compact` profile (2 vCPU / 1536 MiB) until you add more RAM.

## Cuttlefish packaging notes

Google no longer publishes `.deb` assets on GitHub Releases. Host packages are built from source:

```bash
sudo bash scripts/host/01-install-virt.sh
# if main fails on rules_rust / cargo-bazel:
sudo CUTTLEFISH_TAG=v1.14.0 bash scripts/host/build-cuttlefish-tag.sh
```

The control plane (API/UI/DB/engine CLI) can be installed and used before Cuttlefish packages finish building. Phone boot requires a successful Cuttlefish install plus a registered Android image.

## Application stack

```bash
sudo bash scripts/host/04-install-app-stack.sh
```

- UI: `http://<host>:3000`
- API: `http://<host>:8000/api/health`
- Admin credentials are generated into `.env` on first install (never commit that file)

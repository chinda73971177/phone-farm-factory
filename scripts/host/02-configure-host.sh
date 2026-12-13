#!/usr/bin/env bash
set -euo pipefail

APP_USER="${PHONEFARM_USER:-zidane}"
HOSTNAME_EXPECTED="${PHONEFARM_HOSTNAME:-kvm}"
OVS_BR="${PHONEFARM_OVS_BR:-br-phonefarm}"
PHONE_NET="${PHONEFARM_NET:-10.88.0.0/24}"
PHONE_GW="${PHONEFARM_GW:-10.88.0.1}"
MGMT_IFACE="${PHONEFARM_MGMT_IFACE:-eth0}"

echo "=== Configuring host for Phone Farm Factory ==="

# Hostname resolution (sudo previously failed with: unable to resolve host kvm)
if ! grep -qE "[[:space:]]${HOSTNAME_EXPECTED}([[:space:]]|$)" /etc/hosts; then
  echo "127.0.1.1 ${HOSTNAME_EXPECTED}" >> /etc/hosts
fi
if [[ "$(hostname)" != "$HOSTNAME_EXPECTED" ]]; then
  hostnamectl set-hostname "$HOSTNAME_EXPECTED" || true
fi

# Directories
install -d -m 0755 \
  /opt/phonefarm/{bin,etc,images,phones,snapshots,backups,logs,src} \
  /var/lib/phonefarm/{phones,images,tasks}

# Groups and permissions
getent group kvm >/dev/null || groupadd kvm
getent group libvirt >/dev/null || groupadd libvirt
getent group docker >/dev/null || groupadd docker
usermod -aG sudo,kvm,libvirt,docker "$APP_USER" || true
if getent group cvdnetwork >/dev/null; then
  usermod -aG cvdnetwork "$APP_USER" || true
fi
if getent group render >/dev/null; then
  usermod -aG render "$APP_USER" || true
fi

chown -R "${APP_USER}:${APP_USER}" /opt/phonefarm /var/lib/phonefarm
chmod 0750 /opt/phonefarm /var/lib/phonefarm

if [[ -e /dev/kvm ]]; then
  chown root:kvm /dev/kvm || true
  chmod 0660 /dev/kvm || true
fi

cat >/etc/udev/rules.d/99-phonefarm-kvm.rules <<'EOF'
KERNEL=="kvm", GROUP="kvm", MODE="0660"
EOF
udevadm control --reload-rules || true
udevadm trigger --name-match=kvm || true

cat >/etc/sysctl.d/99-phonefarm.conf <<'EOF'
net.ipv4.ip_forward=1
net.ipv6.conf.all.forwarding=1
fs.inotify.max_user_instances=1024
fs.inotify.max_user_watches=524288
net.bridge.bridge-nf-call-iptables=0
net.bridge.bridge-nf-call-ip6tables=0
EOF
sysctl --system >/dev/null

# Independent OVS bridge. Do not steal the management NIC.
if command -v ovs-vsctl >/dev/null 2>&1; then
  ovs-vsctl --may-exist add-br "$OVS_BR"
  ip link set "$OVS_BR" up || true
  if ! ip -4 addr show dev "$OVS_BR" | grep -q " ${PHONE_GW}/"; then
    ip addr add "${PHONE_GW}/24" dev "$OVS_BR" || true
  fi
fi

cat >/opt/phonefarm/bin/network-up.sh <<EOF
#!/usr/bin/env bash
set -euo pipefail
OVS_BR="${OVS_BR}"
PHONE_GW="${PHONE_GW}"
MGMT_IFACE="${MGMT_IFACE}"
PHONE_NET="${PHONE_NET}"

ovs-vsctl --may-exist add-br "\$OVS_BR"
ip link set "\$OVS_BR" up
if ! ip -4 addr show dev "\$OVS_BR" | grep -q " \${PHONE_GW}/"; then
  ip addr add "\${PHONE_GW}/24" dev "\$OVS_BR" || true
fi

iptables -C FORWARD -i "\$OVS_BR" -o "\$MGMT_IFACE" -j ACCEPT 2>/dev/null || \
  iptables -A FORWARD -i "\$OVS_BR" -o "\$MGMT_IFACE" -j ACCEPT
iptables -C FORWARD -i "\$MGMT_IFACE" -o "\$OVS_BR" -m state --state RELATED,ESTABLISHED -j ACCEPT 2>/dev/null || \
  iptables -A FORWARD -i "\$MGMT_IFACE" -o "\$OVS_BR" -m state --state RELATED,ESTABLISHED -j ACCEPT
iptables -t nat -C POSTROUTING -s "\$PHONE_NET" -o "\$MGMT_IFACE" -j MASQUERADE 2>/dev/null || \
  iptables -t nat -A POSTROUTING -s "\$PHONE_NET" -o "\$MGMT_IFACE" -j MASQUERADE
EOF
chmod 0755 /opt/phonefarm/bin/network-up.sh
/opt/phonefarm/bin/network-up.sh

cat >/etc/systemd/system/phonefarm-net.service <<'EOF'
[Unit]
Description=Phone Farm Factory OVS NAT uplink
After=network-online.target openvswitch-switch.service
Wants=network-online.target
Requires=openvswitch-switch.service

[Service]
Type=oneshot
ExecStart=/opt/phonefarm/bin/network-up.sh
RemainAfterExit=yes

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable --now phonefarm-net.service

# Keep libvirt default network available as a fallback, but do not autostart if it collides later.
if command -v virsh >/dev/null 2>&1; then
  virsh net-autostart default >/dev/null 2>&1 || true
fi

cat >/opt/phonefarm/etc/host.env <<EOF
PHONEFARM_USER=${APP_USER}
PHONEFARM_HOSTNAME=${HOSTNAME_EXPECTED}
PHONEFARM_OVS_BR=${OVS_BR}
PHONEFARM_NET=${PHONE_NET}
PHONEFARM_GW=${PHONE_GW}
PHONEFARM_MGMT_IFACE=${MGMT_IFACE}
PHONEFARM_ROOT=/opt/phonefarm
PHONEFARM_VAR=/var/lib/phonefarm
EOF
chmod 0644 /opt/phonefarm/etc/host.env

echo "=== 02-configure-host done ==="
ip -br a
ovs-vsctl show || true
echo "User ${APP_USER} groups: $(id "$APP_USER")"

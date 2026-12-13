# Host engine service notes

The virtualization engine must run on the Ubuntu KVM host (not inside an unprivileged container).

Suggested unit after `pip install -e engine/`:

```ini
[Unit]
Description=Phone Farm Factory engine helper
After=network-online.target libvirtd.service openvswitch-switch.service

[Service]
Type=oneshot
RemainAfterExit=yes
ExecStart=/usr/local/bin/phonefarm-engine host-facts
User=zidane
Group=kvm

[Install]
WantedBy=multi-user.target
```

Phone create/start/stop are invoked by the API via the `phonefarm-engine` CLI.
